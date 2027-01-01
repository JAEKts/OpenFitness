"""
Fills in the line drawings of the exercises, after scripts/drawings.py made them:

    python3 scripts/fill-drawings.py [name ...]

With names, only those are filled in again. A drawing has only lines. This finds the areas between them, also where an
outline has a gap, and data/drawings-parts.json says by a point in it what an area is: cloth, a weight, steel, a pad or
the background. Everything else is the body. Some outlines are too open for that, so there are shapes for those too.
What doesn't move between the positions of an exercise gets the same color in all of them, so a mark in one counts for
the others.
What comes out goes into data/drawings.json, next to the lines: a path for every color, and one for the dark side of it
all. Two go on top of the lines: the lines with nothing beside them, such as a cable, which need another color on a dark
background, and bars that were drawn as one thick line, by where they start and end.
The drawings are under CC BY-SA 4.0, and so are both files. Needs numpy, scipy, scikit-image, pillow and potracer, and
rsvg-convert.
"""

import io
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import potrace
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.segmentation import watershed

GRID = 1000  # the paths are in whole numbers from 0 to this
ROOM = 24  # around a drawing, so whatever's outside it is one area
UNDER = 5  # how far a color goes on below the lines around it
DARK = 28  # how wide the dark side is, with the line next to it
AWAY, BODY = 0, 1
KINDS = {'away': AWAY, 'body': BODY, 'cloth': 2, 'weight': 3, 'steel': 4, 'pad': 5}
LINE = -1

distance = nd.distance_transform_edt


def drawn(path: str) -> np.ndarray:
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {GRID} {GRID}"><path d="{path}" fill-rule="evenodd"/></svg>'
    png = subprocess.run(['rsvg-convert', '-w', str(GRID)], input=svg.encode(), capture_output=True, check=True).stdout
    return np.asarray(Image.open(io.BytesIO(png)).getchannel('A')) > 127


def areas(lines: np.ndarray, gap: float = 0.5, limb: float = 19) -> np.ndarray:
    """
    A number for every area between the lines, 0 around the drawing and -1 on the lines. Where two wide places meet in
    a narrow one, as in a gap in an outline, that's where one area ends and the next one starts.
    """
    on = np.pad(lines, ROOM)
    d = distance(~on)
    smooth = nd.gaussian_filter(d, 1.5)
    seeds, _ = nd.label((smooth == nd.maximum_filter(smooth, 9)) & ~on & (d > 1.2), np.ones((3, 3)))
    lab = watershed(-d, seeds, mask=~on)
    n = int(lab.max())
    peak = np.zeros(n + 1)
    np.maximum.at(peak, lab.ravel(), d.ravel())

    # How wide the opening is between each two that touch.
    openings: dict[int, float] = {}
    for a, b, da, db in (
        (lab[:, :-1], lab[:, 1:], d[:, :-1], d[:, 1:]),
        (lab[:-1], lab[1:], d[:-1], d[1:]),
    ):
        k = (a != b) & (a > 0) & (b > 0)
        if not k.any():
            continue
        key = np.minimum(a[k], b[k]).astype(np.int64) * (n + 1) + np.maximum(a[k], b[k])
        v = np.minimum(da[k], db[k])
        order = np.argsort(key)
        key, v = key[order], v[order]
        start = np.flatnonzero(np.r_[True, key[1:] != key[:-1]])
        for q, t in zip(key[start], np.maximum.reduceat(v, start)):
            openings[int(q)] = max(openings.get(int(q), 0), float(t))

    root = np.arange(n + 1)

    def find(i: int) -> int:
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return int(i)

    out = find(lab[0, 0])
    peak[out] = 1e9
    for i in np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]):  # whatever gets to the edge is around it
        if i > 0:
            root[find(int(i))] = out
    for q, t in sorted(openings.items(), key=lambda x: -x[1]):
        a, b = find(q // (n + 1)), find(q % (n + 1))
        if a == b:
            continue
        if t >= gap * min(peak[a], peak[b]) or (out in (a, b) and t >= limb):  # as wide as a limb is no gap
            if b == out:
                a, b = b, a
            root[b] = a
            peak[a] = max(peak[a], peak[b])
    roots = np.array([find(i) for i in range(n + 1)])
    lab = np.where(lab > 0, roots[lab], LINE)
    lab[lab == find(out)] = 0
    lab = lab[ROOM:-ROOM, ROOM:-ROOM]
    _, number = np.unique(lab, return_inverse=True)  # the lines come first, then what's around it
    return number.reshape(lines.shape) - 1


def kinds(lab: np.ndarray, parts: dict) -> tuple[np.ndarray, np.ndarray]:
    """What every pixel is, with -1 on the lines, and whether the parts say so."""
    kind = np.full(int(lab.max()) + 1, BODY)
    kind[0] = AWAY
    said = np.zeros(len(kind), bool)
    for name, points in parts.get('points', {}).items():
        for x, y in points:
            if lab[y, x] > 0:
                kind[lab[y, x]] = KINDS[name]
                said[lab[y, x]] = True
    out = np.where(lab >= 0, kind[np.maximum(lab, 0)], LINE)
    sure = said[np.maximum(lab, 0)] & (lab >= 0)
    for shape in parts.get('shapes', []):
        image = Image.new('L', (GRID, GRID))
        pen = ImageDraw.Draw(image)
        if 'oval' in shape:
            x, y, rx, ry = shape['oval']
            pen.ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)
        else:
            pen.polygon([tuple(p) for p in shape['points']], fill=255)
        over = shape.get('over', 'away')
        here = (np.asarray(image) > 0) & (out >= 0 if over == 'all' else out == KINDS[over])
        out[here] = KINDS[shape['is']]
        sure[here] = True
    return out, sure


def settled(frames: list[tuple[np.ndarray, ...]]) -> list[np.ndarray]:
    """
    The kinds of all positions of an exercise, each with its lines, areas, kinds and whether those are sure. What has the
    same lines around it in two of them didn't move, so it's the same thing in both, or it would flash as the drawing
    moves. What the parts say counts for all of them then, and an outline with a gap gets what the others have there.
    """
    out = [kind.copy() for _, _, kind, _ in frames]
    pieces, sizes = [], []
    for _, lab, kind, _ in frames:
        # A shape from the parts can be anywhere in an area, so it's a piece of its own. 0 is what's around the drawing.
        _, number = np.unique(np.where(lab >= 0, lab * 8 + kind, 0), return_inverse=True)
        pieces.append(number.reshape(lab.shape))
        sizes.append(np.bincount(number.ravel()))

    for i, (line, _, _, _) in enumerate(frames):
        for piece, where in enumerate(nd.find_objects(pieces[i]), 1):
            if where is None or sizes[i][piece] < 60:
                continue
            around = tuple(slice(max(0, side.start - 14), side.stop + 14) for side in where)
            inside = pieces[i][around] == piece
            ring = nd.binary_dilation(inside, iterations=10) & ~inside
            here = line[around] & ring
            wide = nd.binary_dilation(line[around], iterations=2)

            still = []
            for j, (other, _, kind, sure) in enumerate(frames):
                there = other[around]
                lines = here.sum() + (there & ring).sum()
                if lines == 0 or (there & inside).sum() > 0.08 * sizes[i][piece]:
                    continue
                same = (wide & there & ring).sum() + (nd.binary_dilation(there, iterations=2) & here).sum()
                if same < 0.85 * lines:
                    continue
                # Only pieces that are in this one, or the other way round: a leg in front of a post is still a leg. And
                # never what the parts call body, which they only do where this would get it wrong.
                numbers = pieces[j][around]
                shared = np.bincount(numbers[inside], minlength=len(sizes[j]))
                within = (shared > 0.8 * sizes[j]) | (shared > 0.8 * sizes[i][piece])
                within[0] = True
                at = inside & (kind[around] >= 0) & within[numbers] & ~(sure[around] & (kind[around] == BODY))
                if at.sum() > 0.5 * sizes[i][piece]:
                    still.append((j, at, np.where(at, kind[around] + 1 + 8 * sure[around], 0)))
            if len(still) < 2:
                continue
            # What's one piece here can be two in another position, so they vote for every spot by itself. Slivers along
            # a line are left out of that, because the lines aren't in the very same place.
            codes = sum(code * 16**k for k, (_, _, code) in enumerate(still)) * inside
            found = [(codes == code) for code in np.unique(codes) if code > 0]
            spots = [spot for spot in found if nd.binary_opening(spot, iterations=3).any()]
            for spot in spots:
                votes = [int(np.bincount(code[spot]).argmax()) for _, _, code in still]
                best = [vote - 9 for vote in votes if vote > 8] or [vote - 1 for vote in votes if vote > 0]
                for j, at, _ in still:
                    out[j][around][spot & at] = max(best, key=best.count)  # the first one, when there are as many of each
    return out


def bars(line: np.ndarray, parts: dict) -> np.ndarray:
    """The inside of every bar that's one thick line, so an outline is left around it."""
    out = np.zeros_like(line)
    for x1, y1, x2, y2 in parts.get('bars', []):
        image = Image.new('L', (GRID, GRID))
        ImageDraw.Draw(image).line((x1, y1, x2, y2), fill=255, width=40)
        bar = nd.binary_fill_holes(line & (np.asarray(image) > 0))
        out |= distance(bar) > 4
    return out


def trace(mask: np.ndarray, least: int = 60, bumps: float = 1.5) -> str:
    """One path around it, in whole numbers, each from the one before. Leaves out what's smaller than `least`."""
    if not mask.any():
        return ''
    found = potrace.Bitmap(~mask).trace(turdsize=least, alphamax=1.1, opttolerance=bumps)
    out = []
    for curve in found:
        at = (round(curve.start_point.x), round(curve.start_point.y))
        out.append(f'M{at[0]} {at[1]}')
        for part in curve.segments:
            points = (part.c, part.end_point) if part.is_corner else (part.c1, part.c2, part.end_point)
            steps = [(round(p.x) - at[0], round(p.y) - at[1]) for p in points]
            if part.is_corner:
                (ax, ay), (bx, by) = steps
                steps = [(ax, ay), (bx - ax, by - ay)]
            at = (round(part.end_point.x), round(part.end_point.y))
            numbers = ' '.join(f'{x} {y}' for x, y in steps).replace(' -', '-')
            out.append(('l' if part.is_corner else 'c') + numbers)
        out.append('z')
    return ''.join(out)


def filled(job: tuple[list[str], dict]) -> list[dict[str, str]]:
    """The colors of an exercise's drawings, from all of its positions and what's in the parts for each."""
    paths, parts = job
    frames = []
    for i, path in enumerate(paths):
        line = drawn(path)
        lab = areas(line)
        frames.append((line, lab, *kinds(lab, parts.get(str(i), {}))))
    return [colors(frames[i][0], kind, parts.get(str(i), {})) for i, kind in enumerate(settled(frames))]


def colors(line: np.ndarray, kind: np.ndarray, parts: dict) -> dict[str, str]:
    on = kind > 0

    def below(mask: np.ndarray) -> np.ndarray:
        """The same, and some way on below the lines around it."""
        return mask | (line & (distance(~mask) <= UNDER)) if mask.any() else mask

    masks = {name: below(kind == k) for name, k in KINDS.items() if k not in (AWAY, BODY)}
    # The body goes below all of it, so there's never a gap between two colors. What's only a line, such as a cable,
    # isn't a part of it.
    whole = distance(~(distance(on | line) > 7)) <= 7.5
    masks['body'] = (distance(whole & (on | line)) > 3) | on
    fills = {name: trace(mask) for name, mask in masks.items()}
    # The light comes from the left: what sticks out on the right when it's moved there is the dark side.
    moved = np.zeros_like(on)
    moved[:, :-DARK] = masks['body'][:, DARK:]
    fills['dark'] = trace(distance(~(distance(masks['body'] & ~moved) > 3)) <= 3.5, 250, 3)
    inside = bars(line, parts)
    fills['bar'] = trace(inside)
    loose = line & (distance(~masks['body']) > 5) & (distance(~inside) > 7 if inside.any() else True)
    fills['wire'] = trace(distance(~(distance(loose) > 2)) <= 2.5, 120)
    return {name: path for name, path in fills.items() if path}


if __name__ == '__main__':
    data = Path(__file__).resolve().parent.parent / 'data'
    file = data / 'drawings.json'
    everything = json.loads(file.read_text())
    parts = json.loads((data / 'drawings-parts.json').read_text())['parts']
    todo = [drawing for drawing in everything['drawings'] if len(sys.argv) == 1 or drawing['name'] in sys.argv[1:]]
    jobs = [(drawing['paths'], parts.get(drawing['name'], {})) for drawing in todo]
    with ProcessPoolExecutor() as pool:
        for drawing, fills in zip(todo, pool.map(filled, jobs, chunksize=2)):
            drawing['fills'] = fills
    lines = ',\n'.join(json.dumps(one, ensure_ascii=False, separators=(',', ':')) for one in everything['drawings'])
    file.write_text(f'{{"about":{json.dumps(everything["about"])},"drawings":[\n{lines}\n]}}\n')
    print(f'{sum(len(paths) for paths, _ in jobs)} drawings filled, {file.stat().st_size / 1e6:.1f} MB')
