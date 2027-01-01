"""
Turns the drawings of Workout Guide, and some of Everkinetic's own, into the ones the app shows, for `npm run foods`:

    python3 scripts/drawings.py path/to/workout-guide path/to/everkinetic-data [name ...]

With names, only those are made again. They're by Everkinetic and Bryl Lim, under CC BY-SA 4.0, and so is what comes
out: data/drawings.json. What this changes: in many drawings of Workout Guide every line is two thin ones, so those
become one again. All lines get the same width, the drawings of an exercise get the same size and place, and the result
is a small path instead of a big one. In a few, data/drawings-used.json closes an outline or leaves out small lines.
Afterwards, scripts/fill-drawings.py colors them in.
Needs numpy, scipy, scikit-image, pillow and potracer, and rsvg-convert.
"""

import io
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import potrace
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage as nd
from skimage.morphology import skeletonize

SIZE = 512
SCALE = 2  # it works at twice the size, for lines that shift by half a pixel
LINE = 4.0  # how wide every line gets
GRID = 1000  # the paths are in whole numbers from 0 to this
ROOM = 0.25  # around a drawing, for moving it: this much of its width on every side

distance = nd.distance_transform_edt


def load(file: Path) -> np.ndarray:
    alpha = Image.open(file).convert('RGBA').getchannel('A').resize((SIZE * SCALE,) * 2, Image.BICUBIC)
    v = np.asarray(alpha).astype(np.float32) / 255
    return np.clip(v / max(float(np.percentile(v[v > 0.05], 90)), 0.01), 0, 1)


def smooth(mask: np.ndarray, by: float) -> np.ndarray:
    return nd.gaussian_filter(mask.astype(np.float32), by * SCALE) > 0.5


def closed(mask: np.ndarray, r: float) -> np.ndarray:
    p = int(r) + 2
    m = np.pad(mask, p)
    return ((distance(distance(~m) <= r) > r) | m)[p:-p, p:-p]


def without_slits(mask: np.ndarray) -> np.ndarray:
    """Fills the slit inside every line that was drawn as two: a gap that's nowhere wider than such a line."""
    lab, n = nd.label(~mask)
    if n == 0:
        return mask
    d = distance(~mask)
    most = nd.maximum(d, lab, np.arange(n + 1))
    area = np.bincount(lab.ravel(), minlength=n + 1)
    slim = np.flatnonzero((most <= 2.3 * SCALE) & (area > 12 * SCALE * SCALE) & (np.arange(n + 1) > 0))
    if len(slim) == 0:
        return mask
    # By length, since the slits are by far the longest: other small gaps, such as those in a hand, stay open.
    order = slim[np.argsort(most[slim])]
    length = np.cumsum(area[order] / most[order])
    middle = order[np.searchsorted(length, length[-1] / 2)]
    fill = most <= min(2.1 * SCALE, most[middle] + 0.8 * SCALE)
    fill[0] = False
    return mask | fill[lab]


def width(mask: np.ndarray, bones: np.ndarray) -> float:
    return 2 * float(np.median(distance(mask)[bones])) / SCALE if bones.any() else LINE


def opened(mask: np.ndarray, r: float) -> np.ndarray:
    return (distance(~(distance(mask) > r)) <= r + 0.5) & mask


def without_halos(mask: np.ndarray) -> np.ndarray:
    """Leaves out the thin line that runs along both sides of a thicker one, for the drawings that have those."""
    bones = skeletonize(mask)
    thick = float(np.percentile(distance(mask)[bones], 80))
    core = opened(mask, 0.6 * thick)
    lab, n = nd.label(mask & ~core)
    if n == 0:
        return mask
    far = distance(~core)
    ids = np.arange(n + 1)
    area = np.bincount(lab.ravel(), minlength=n + 1)
    beside = nd.maximum(far, lab, ids) <= 5.5 * SCALE
    halo = beside & ((area >= 25 * SCALE * SCALE) | (nd.minimum(far, lab, ids) > 0.8 * SCALE))
    halo[0] = False
    # Without halos, what's this close to a line is a detail, and there's little of it.
    return mask & ~halo[lab] if area[halo].sum() > 0.1 * mask.sum() else mask


def even(mask: np.ndarray, target: float) -> np.ndarray:
    """Gives the lines one width, in pixels of the original."""
    for _ in range(2):
        bones = skeletonize(mask)
        depth = distance(mask) - distance(~mask)
        lines = depth > (width(mask, bones) - target) * SCALE / 2
        # What was thinner than the rest would be gone now, so its middle stays.
        kept = (distance(~bones) <= target * SCALE * 0.33) & (depth > -0.5)
        mask = smooth(lines | kept, 0.5)
    return mask


def shaved(mask: np.ndarray, most: float) -> tuple[np.ndarray, float]:
    """
    Without the hairs that stick out of a line, which are side branches shorter than `most`, in pixels of the original.
    Also says how many it had, for every thousand pixels of line.
    """
    bones = skeletonize(mask)
    around = np.ones((3, 3), np.uint8)
    beside = nd.convolve(bones.astype(np.uint8), around, mode='constant') - 1
    forks = nd.binary_dilation(bones & (beside >= 3), around)
    lab, n = nd.label(bones & ~forks, around)
    ids = np.arange(n + 1)
    from_fork = nd.maximum(nd.binary_dilation(forks, around), lab, ids) > 0
    to_end = nd.maximum(bones & (beside == 1), lab, ids) > 0
    hair = from_fork & to_end & (np.bincount(lab.ravel(), minlength=n + 1) < most * SCALE)
    hair[0] = False
    nearest = distance(~bones, return_distances=False, return_indices=True)
    return mask & ~hair[lab][tuple(nearest)], 1000 * hair.sum() / max(1, bones.sum())


def finished(mask: np.ndarray) -> np.ndarray:
    """A few of the drawings are rough all over, and get more smoothing than would do the others good."""
    if shaved(mask, 4)[1] < 4:
        return shaved(mask, 3.5)[0]
    lab, n = nd.label(~mask)
    holes = np.bincount(lab.ravel(), minlength=n + 1) < 12 * SCALE * SCALE
    holes[0] = False
    mask = smooth(shaved(mask | holes[lab], 7)[0], 1.2)
    return smooth(even(shaved(even(mask, LINE), 6)[0], LINE), 0.8)


def clean(v: np.ndarray) -> np.ndarray:
    """The same drawing with single lines that are all about as wide."""
    mask = v > 0.55
    length = skeletonize(smooth(mask, 0.7)).sum()
    # Some lines are bold, with a middle that's just a little brighter than the rest.
    for shade in (0.75, 0.87, 0.945):
        if 4 * distance(mask)[mask].mean() < 4.6 * SCALE:
            break
        brighter = v > shade
        if skeletonize(smooth(brighter, 0.7)).sum() < 0.72 * length:
            break  # it falls apart, so the middle isn't the brightest part
        mask = brighter
    full = without_slits(closed(v > 0.35, 1.0 * SCALE))
    if full.sum() > 1.35 * (v > 0.35).sum():
        mask = smooth(full, 1.1)  # every line is two thin ones, with nothing in the middle
    else:
        one = without_halos(mask)
        if one is mask and 4 * distance(mask)[mask].mean() < 4.8 * SCALE:
            # Clean already, but the thin end of a line would be gone after this, so all of them get thick enough.
            one = v > 0.3
            one = one | (distance(~skeletonize(one)) <= 1.2 * SCALE)
        mask = smooth(one, 0.6)
    return without_specks(even(mask, LINE))


def without_specks(mask: np.ndarray) -> np.ndarray:
    lab, n = nd.label(mask, np.ones((3, 3)))
    big = np.bincount(lab.ravel(), minlength=n + 1) >= 30 * SCALE * SCALE
    big[0] = False
    return big[lab]


def originals(files: list[Path], without: dict[str, list[list[float]]]) -> list[np.ndarray]:
    """
    Everkinetic's own drawings of an exercise, which are black on white and have single lines. All are made smaller
    by as much, and `without` are the corners around small lines that would run together at this size.
    """
    n = SIZE * SCALE
    inks = []
    for file in files:
        if file.suffix == '.svg':
            png = subprocess.run(['rsvg-convert', '-b', 'white', '-h', str(2 * n), file], capture_output=True, check=True)
            inks.append(Image.open(io.BytesIO(png.stdout)))
        else:
            inks.append(Image.open(file))
    by = n / max(side for ink in inks for side in ink.size)
    masks = []
    for i, ink in zip('123', inks):
        sheet = Image.new('L', (n, n))
        ink = ImageOps.invert(ink.convert('L')).resize([round(side * by) for side in ink.size], Image.LANCZOS)
        sheet.paste(ink, ((n - ink.width) // 2, (n - ink.height) // 2))
        for corners in without.get(i, []):
            ImageDraw.Draw(sheet).polygon([side * n for side in corners], fill=0)
        masks.append(shaved(without_specks(even(np.asarray(sheet) > 127, LINE)), 3.5)[0])
    return masks


def like_first(mask: np.ndarray, first: np.ndarray) -> np.ndarray:
    """
    Takes from the first drawing what ran together in a later one, such as a stack of weights. Only what's in the same
    place in both: a barbell that moves has nothing in the first one to go by.
    """
    r = LINE * 0.8 * SCALE
    solid = distance(~(distance(mask) > r)) <= r + 1
    lab, n = nd.label(solid)
    out = mask.copy()
    near = distance(~first) <= 5 * SCALE
    for i, box in enumerate(nd.find_objects(lab), 1):
        part = lab[box] == i
        lines = part & first[box]
        if near[box][part].mean() > 0.8 and 0.15 < lines.sum() / part.sum() < 0.8:
            y, x = (slice(max(0, side.start - 5 * SCALE), side.stop + 5 * SCALE) for side in box)
            around = distance(lab[y, x] != i) <= 4 * SCALE
            out[y, x] = np.where(around, first[y, x], out[y, x])
    return smooth(out, 0.4)


def small(mask: np.ndarray, blur: float = 2.0) -> np.ndarray:
    """For comparing two drawings, with lines that are soft enough to touch when they're nearly in the same place."""
    im = Image.fromarray((mask * 255).astype('uint8')).resize((SIZE // 2,) * 2, Image.BOX)
    return nd.gaussian_filter(np.asarray(im).astype(np.float32) / 255, blur)


def moved(mask: np.ndarray, scale: float, dx: float, dy: float) -> np.ndarray:
    """Around the middle, with the shift in parts of the original's width."""
    n = SIZE * SCALE
    c = (mask.shape[0] - 1) / 2
    m = np.array([[1 / scale, 0], [0, 1 / scale]])
    offset = np.array([c - (c + dy * n) / scale, c - (c + dx * n) / scale])
    return nd.affine_transform(mask.astype(np.float32), m, offset=offset, order=1) > 0.5


def inside(part: list[float], n: int) -> tuple[slice, slice]:
    """A part of the original, given as its left, top, right and bottom, in a drawing with room around it."""
    x0, y0, x1, y1 = (round((side + ROOM) / (1 + 2 * ROOM) * n) for side in part)
    return slice(y0, y1), slice(x0, x1)


def added(lines: list[list[float]], n: int) -> np.ndarray:
    """Lines that a drawing misses, such as the end of a bar at its edge: from where to where, like a part of it."""
    image = Image.new('L', (n, n))
    for line in lines:
        at = [(side + ROOM) / (1 + 2 * ROOM) * n for side in line]
        ImageDraw.Draw(image).line(at, fill=255, width=round(LINE * SCALE))
    return np.asarray(image) > 0


def settle(mask: np.ndarray, onto: np.ndarray, part: list[float]) -> np.ndarray:
    """Shifts a drawing so that a part of it, such as the feet, is in the same place as in another one."""
    n = SIZE // 2
    a, b = small(mask, 1.2), small(onto, 1.2)
    window = np.zeros_like(b)
    window[inside(part, n)] = 1
    match = lambda p, q: np.fft.irfft2(np.fft.rfft2(p, (2 * n, 2 * n)) * np.conj(np.fft.rfft2(q, (2 * n, 2 * n))))
    score = match(window * b, a) / np.sqrt(np.maximum(match(window, a**2), 1e-3 * (a**2).sum()))
    reach = n // 5
    near = np.concatenate([np.arange(0, reach), np.arange(2 * n - reach, 2 * n)])
    y, x = np.unravel_index(np.argmax(score[np.ix_(near, near)]), (len(near), len(near)))
    shift = [(int(near[at]) + n) % (2 * n) - n for at in (y, x)]
    return moved(mask, 1, shift[1] / n * (1 + 2 * ROOM), shift[0] / n * (1 + 2 * ROOM))


def path(mask: np.ndarray, box: tuple[float, float, float]) -> str:
    """The outlines as an SVG path in whole numbers. The box is what's shown: its left, its top and its size."""
    left, top, size = box
    k = GRID / size
    at = lambda p: (round((p.x - left) * k), round((p.y - top) * k))
    out = []
    for curve in potrace.Bitmap(~mask).trace(turdsize=20, alphamax=1.0, opttolerance=0.5):
        x, y = at(curve.start_point)
        out.append(f'M{x} {y}')
        for part in curve.segments:
            points = [part.c, part.end_point] if part.is_corner else [part.c1, part.c2, part.end_point]
            nums = []
            for p in map(at, points):
                nums += [p[0] - x, p[1] - y]
                if part.is_corner:
                    x, y = p
            x, y = at(part.end_point)
            out.append(('l' if part.is_corner else 'c') + ' '.join(map(str, nums)))
        out.append('z')
    return ''.join(out).replace(' -', '-')


def box_of(masks: list[np.ndarray]) -> tuple[float, float, float]:
    """The square around all drawings of an exercise."""
    y, x = np.nonzero(np.any(masks, axis=0))
    size = 1.04 * max(x.max() - x.min(), y.max() - y.min())
    return (x.min() + x.max() - size) / 2, (y.min() + y.max() - size) / 2, size


def given(root: Path, name: str) -> list[np.ndarray]:
    """The drawings of an exercise in Workout Guide."""
    manifest = json.loads((root / 'manifest.json').read_text())
    # Everkinetic's own drawings have a margin that the other two of the same exercise don't.
    margin = any(one['slug'] == name and 'source' in one['attribution'] for one in manifest)
    files = [root / 'assets' / name / f'frame-{i}.png' for i in (1, 2, 3)]
    first, *later = [finished(clean(load(file))) for file in files]
    if margin:
        later = [moved(mask, 464 / 512, 0, 0) for mask in later]
    else:
        later = [like_first(mask, first) for mask in later]
    return [first, *later]


def draw(job: tuple[str, str, dict]) -> dict:
    guide, everkinetic, use = job
    name = use['name']
    if 'files' in use:
        found = originals([Path(everkinetic) / file for file in use['files']], use.get('without', {}))
    else:
        found = given(Path(guide), name)
    masks = {i: np.pad(mask, round(ROOM * SIZE * SCALE)) for i, mask in zip('123', found)}
    for i, lines in use.get('lines', {}).items():
        masks[i] |= added(lines, masks[i].shape[0])
    for i, scale in use.get('scale', {}).items():
        masks[i] = moved(masks[i], scale, 0, 0)
    order = use.get('order', '123'[: len(found)])
    if 'still' in use:
        main = masks[use.get('to', order[0])]
        masks = {i: masks[i] if masks[i] is main else settle(masks[i], main, use['still']) for i in order}
    for i, (dx, dy) in use.get('shift', {}).items():
        masks[i] = moved(masks[i], 1, dx, dy)
    for i, (other, part) in use.get('copy', {}).items():
        masks[i][inside(part, masks[i].shape[0])] = masks[other][inside(part, masks[i].shape[0])]
    left, top, size = box_of([masks[i] for i in order])
    # Only what's in the box from here on, which is a lot less to go through.
    y, x = max(0, int(top)), max(0, int(left))
    shown = [masks[i][y : int(top + size) + 1, x : int(left + size) + 1] for i in order]
    box = (left - x, top - y, size)
    line = LINE * size / (SIZE * SCALE)
    return {'name': use.get('as', name), 'for': use['for'], 'paths': [path(smooth(even(m, line), 0.8), box) for m in shown]}


def whole(drawings: list[dict]) -> str:
    about = (
        'Original exercise artwork by Everkinetic (https://github.com/everkinetic/data), expanded by Bryl Lim '
        '(https://github.com/bryllim/workout-guide), licensed under CC BY-SA 4.0 '
        '(https://creativecommons.org/licenses/by-sa/4.0/). Changed for OpenFitness by scripts/drawings.py: every '
        'line is a single one of the same width, and the drawings are lined up, cropped and traced as smaller paths. '
        'In a few, an outline was closed or small lines were left out. Then scripts/fill-drawings.py colored them in. '
        'This file has the same license.'
    )
    lines = ',\n'.join(json.dumps(one, ensure_ascii=False, separators=(',', ':')) for one in drawings)
    return f'{{"about":{json.dumps(about)},"drawings":[\n{lines}\n]}}\n'


if __name__ == '__main__':
    guide, everkinetic, *names = sys.argv[1:]
    data = Path(__file__).resolve().parent.parent / 'data'
    uses = {use.get('as', use['name']): use for use in json.loads((data / 'drawings-used.json').read_text())}
    drawings = {one['name']: one for one in json.loads((data / 'drawings.json').read_text())['drawings']} if names else {}
    jobs = [(str(Path(guide) / 'packages/workout-guide'), everkinetic, uses[name]) for name in names or uses]
    with ProcessPoolExecutor() as pool:
        for one in pool.map(draw, jobs):
            drawings[one['name']] = one
    (data / 'drawings.json').write_text(whole([drawings[name] for name in uses]))
    print(f'{len(jobs)} drawings made, {len(uses)} for {sum(len(use["for"]) for use in uses.values())} exercises in all.')
