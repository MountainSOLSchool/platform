"""Prints the topic photos in two inks on cream paper: dots of the area's
color, and dots of navy. See README.md.

    python3 tools/slingshot-topics/print.py <folder with the originals> [ids]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

HERE = Path(__file__).parent
OUT = HERE.parents[1] / 'libs/angular/slingshot/src/assets/ideas'
WIDTH, HEIGHT, DOTS, SHARPER = 900, 600, 80, 3
NAVY = np.array([16, 42, 58.0])
PAPER = np.array([255, 248, 230.0])
# The same as in content/topics.ts
AREAS = {
    'nature': (154, 211, 106),
    'ocean': (111, 183, 220),
    'waste': (238, 154, 107),
    'climate': (242, 169, 184),
    'air': (189, 189, 230),
}


def crop(photo, x, y, share):
    """A 3:2 piece around x, y (0 to 1), `share` of the photo's width."""
    w = photo.width * share
    h = w * 2 / 3
    if h > photo.height:
        h = photo.height
        w = h * 1.5
    left = min(max(0, x * photo.width - w / 2), photo.width - w)
    top = min(max(0, y * photo.height - h / 2), photo.height - h)
    return photo.crop(tuple(int(v) for v in (left, top, left + w, top + h)))


def screen(w, h, cell, degrees):
    """Where dots start: round spots that grow as the ink gets darker."""
    angle = np.deg2rad(degrees)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    turn = 2 * np.pi / cell
    a = np.cos((x * np.cos(angle) + y * np.sin(angle)) * turn)
    b = np.cos((y * np.cos(angle) - x * np.sin(angle)) * turn)
    return 0.5 + 0.25 * (a + b)


def light(photo):
    """How light each spot is, 0 to 1, evened out between photos."""
    gray = ImageOps.grayscale(photo.resize((WIDTH, HEIGHT), Image.BICUBIC))
    a = np.asarray(ImageOps.autocontrast(gray, (1.5, 1.5)), np.float32) / 255
    middle = float(np.clip(np.median(a), 0.05, 0.95))
    a = a ** np.clip(np.log(0.52) / np.log(middle), 0.6, 1.5)
    even = Image.fromarray((a * 255).astype('uint8'))
    even = even.filter(ImageFilter.UnsharpMask(WIDTH / 300, 130, 0))
    size = (WIDTH * SHARPER, HEIGHT * SHARPER)
    return np.asarray(even.resize(size, Image.BICUBIC), np.float32) / 255


def ink(amount, degrees):
    h, w = amount.shape
    dots = (amount > screen(w, h, w / DOTS, degrees)).astype('uint8') * 255
    small = Image.fromarray(dots).resize((WIDTH, HEIGHT), Image.BOX)
    return np.asarray(small, np.float32)[..., None] / 255


def printed(photo, color):
    a = light(photo)
    colored = ink(np.clip((1 - a) * 1.75 - 0.08, 0, 1), 75)
    navy = ink(np.clip((0.60 - a) / 0.52, 0, 1), 45)
    page = PAPER * (1 - colored) + np.array(color) * colored
    page = page * (1 - navy) + NAVY * navy
    return Image.fromarray(np.clip(page, 0, 255).astype('uint8'))


if __name__ == '__main__':
    folder, only = Path(sys.argv[1]), sys.argv[2:]
    for topic in json.loads((HERE / 'sources.json').read_text()):
        if only and topic['id'] not in only:
            continue
        photo = Image.open(folder / topic['file']).convert('RGB')
        photo = photo.rotate(topic.get('turn', 0), expand=True)
        color = topic.get('ink') or AREAS[topic['area']]
        page = printed(crop(photo, *topic['crop']), color)
        # Few colors, so without loss it is smaller and the dots stay sharp.
        page.quantize(12, dither=Image.Dither.NONE).convert('RGB').save(
            OUT / f"{topic['id']}.webp", lossless=True, method=6
        )
