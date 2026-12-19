#!/usr/bin/env python3
"""Build demo GIF/PNG from the synthetic frames (Pillow only)."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / "tests"
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)

sys.path.insert(0, str(ROOT))
import framemint  # noqa: E402

FRAMES = sorted((TESTS / "frames").glob("frame_*.png"))
BG = (14, 17, 22, 255)
LABEL_H = 22


def tile(frame_img, title):
    tile_img = Image.new("RGBA", (frame_img.width, frame_img.height + LABEL_H), BG)
    tile_img.alpha_composite(frame_img, (0, LABEL_H))
    d = ImageDraw.Draw(tile_img)
    d.text((6, 5), title, fill=(240, 180, 41, 255))
    return tile_img


def build_side_by_side():
    results, (cw, ch) = framemint.align_frames(FRAMES, "bottom", 8, 4)
    before = []
    for p in FRAMES:
        im = Image.open(p).convert("RGBA")
        before.append(im)
    aligned = [r["canvas"] for r in results]

    frames = []
    for i in range(len(FRAMES)):
        left = tile(before[i], "RAW  frame %d" % (i + 1))
        right = tile(aligned[i], "FrameMint frame %d" % (i + 1))
        combo = Image.new("RGBA", (left.width + right.width + 8, max(left.height, right.height)), BG)
        combo.alpha_composite(left, (0, 0))
        combo.alpha_composite(right, (left.width + 8, 0))
        frames.append(combo.convert("P", palette=Image.ADAPTIVE, colors=64))

    out = ASSETS / "demo-before-after.gif"
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=140, loop=0, optimize=False)
    print("wrote", out, out.stat().st_size)


def build_before_after_png():
    cols, rows = 4, 2
    results, (cw, ch) = framemint.align_frames(FRAMES, "bottom", 8, 4)
    before_sheet = Image.new("RGBA", (128 * cols, 128 * rows), BG)
    after_sheet = Image.new("RGBA", (cw * cols, ch * rows), BG)
    for i, p in enumerate(FRAMES):
        before_sheet.alpha_composite(Image.open(p).convert("RGBA"), ((i % cols) * 128, (i // cols) * 128))
        after_sheet.alpha_composite(results[i]["canvas"], ((i % cols) * cw, (i // cols) * ch))
    before_sheet.save(ASSETS / "before.png")
    after_sheet.save(ASSETS / "after.png")
    print("wrote", ASSETS / "before.png", ASSETS / "after.png")


if __name__ == "__main__":
    build_side_by_side()
    build_before_after_png()
