"""Makes the phone's pictures ready for the README: smaller, with round corners and a thin edge.

    python3 docs/pictures/frame.py pictures     from pictures/raw/light/today.png to pictures/today.png

Needs Pillow: pip install pillow
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

folder = Path(sys.argv[1])
edges = {'light': '#D3D7D9', 'dark': '#3F454A'}

# What's used of the virtual Pixel 7's screen: the app without the phone's own lines above and below it,
# and in rest-card.png only the card. Then how wide it gets, how round the corners are, and how much
# empty room it has on both sides, so that pictures next to each other don't touch.
page = ((0, 138, 1080, 2337), 540, 40, 12)
card = ((42, 619, 1038, 944), 720, 54, 0)

for mode, edge in edges.items():
    for picture in sorted((folder / 'raw' / mode).glob('*.png')):
        box, width, corner, side = card if picture.stem == 'rest-card' else page
        image = Image.open(picture).convert('RGB').crop(box)
        image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        # Drawn four times as big first, or the corners would have steps in them.
        big = (image.width * 4, image.height * 4)
        cut = Image.new('L', big, 0)
        ImageDraw.Draw(cut).rounded_rectangle((0, 0, big[0] - 1, big[1] - 1), corner * 4, fill=255)
        rim = Image.new('L', big, 0)
        ImageDraw.Draw(rim).rounded_rectangle((0, 0, big[0] - 1, big[1] - 1), corner * 4, outline=255, width=8)
        image.paste(edge, (0, 0), rim.resize(image.size, Image.LANCZOS))
        image.putalpha(cut.resize(image.size, Image.LANCZOS))
        framed = Image.new('RGBA', (image.width + 2 * side, image.height), (0, 0, 0, 0))
        framed.paste(image, (side, 0))
        name = picture.stem + ('-dark' if mode == 'dark' else '') + '.png'
        framed.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(folder / name, optimize=True)
        print(name, framed.size, (folder / name).stat().st_size)
