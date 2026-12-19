#!/usr/bin/env python3
"""Generate synthetic jittered sprite frames + previews for tests and demos."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
FRAMES = HERE / "frames"
PREVIEW = HERE / "preview"
FRAMES.mkdir(parents=True, exist_ok=True)
PREVIEW.mkdir(parents=True, exist_ok=True)

W, H = 128, 128
# Each frame intentionally drifts vertically (and a bit horizontally) — the bug FrameMint fixes.
SHIFTS = [(0, 0), (6, 5), (-4, 10), (3, -6), (-6, 2), (5, 8), (-2, -3), (0, 6)]


def draw_knight(d: ImageDraw.ImageDraw, cx: int, cy: int, phase: int) -> None:
    # A simple stick figure: head, torso, arms, legs. phase changes the pose slightly.
    head_r = 9
    d.ellipse((cx - head_r, cy - 44 - head_r, cx + head_r, cy - 44 + head_r), fill=(240, 220, 200, 255))
    d.rectangle((cx - 10, cy - 34, cx + 10, cy - 4), fill=(90, 130, 200, 255))  # torso
    arm_swing = 6 if phase % 2 == 0 else -6
    d.line((cx - 8, cy - 28, cx - 22, cy - 18 + arm_swing), fill=(200, 90, 90, 255), width=4)
    d.line((cx + 8, cy - 28, cx + 22, cy - 18 - arm_swing), fill=(200, 90, 90, 255), width=4)
    d.line((cx - 5, cy - 4, cx - 12 + arm_swing, cy + 28), fill=(60, 90, 150, 255), width=5)
    d.line((cx + 5, cy - 4, cx + 12 - arm_swing, cy + 28), fill=(60, 90, 150, 255), width=5)


def make_frames():
    for i, (dx, dy) in enumerate(SHIFTS):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        draw_knight(d, W // 2 + dx, H // 2 - 30 + dy + 30, i)
        im.save(FRAMES / f"frame_{i:02d}.png")
        print("wrote", FRAMES / f"frame_{i:02d}.png", "shift", dx, dy)


def make_preview():
    # Before: raw frames tiled — feet clearly at different heights.
    cols, rows = 4, 2
    sheet = Image.new("RGBA", (W * cols, H * rows), (20, 24, 30, 255))
    for i in range(len(SHIFTS)):
        f = Image.open(FRAMES / f"frame_{i:02d}.png")
        x, y = (i % cols) * W, (i // cols) * H
        sheet.alpha_composite(f, (x, y))
    sheet.save(PREVIEW / "before.png")

    # After: run the alignment and tile again.
    sys.path.insert(0, str(HERE.parent))
    import framemint
    results, (cw, ch) = framemint.align_frames(
        sorted(FRAMES.glob("frame_*.png")), "bottom", 8, 4)
    aligned = Image.new("RGBA", (cw * cols, ch * rows), (20, 24, 30, 255))
    for i, r in enumerate(results):
        x, y = (i % cols) * cw, (i // cols) * ch
        aligned.alpha_composite(r["canvas"], (x, y))
    aligned.save(PREVIEW / "after.png")
    print("preview", PREVIEW / "before.png", PREVIEW / "after.png")


if __name__ == "__main__":
    make_frames()
    make_preview()
