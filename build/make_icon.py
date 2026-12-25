"""Build-time helper: generate a multi-resolution Windows .ico from the Gintoki emblem.

Run from the project root:  python build/make_icon.py
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "web", "img", "logo-mark.png")
OUT = os.path.join(ROOT, "build", "GintokiTweaks.ico")


def main():
    im = Image.open(SRC).convert("RGBA")
    # trim transparent border
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    # pad to a square with a small margin so Windows icon masks don't clip it
    side = max(im.size)
    pad = int(side * 0.08)
    canvas = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
    canvas.paste(im, ((canvas.width - im.width) // 2, (canvas.height - im.height) // 2), im)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    canvas.save(OUT, format="ICO", sizes=sizes)
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
