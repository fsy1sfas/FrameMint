#!/usr/bin/env python3
"""FrameMint CLI — align sliced sprite frames so their content anchor matches.

Same algorithm as the web app (index.html + app.js), usable in build pipelines.

Example:
    python framemint.py raw_frames/ --mode bottom --padding 4 --out aligned/

The alignment logic is deliberately tiny and dependency-light (PIL + numpy):
  1. Find the content bounding box of each frame (alpha > threshold, or
     non-white pixels for opaque images).
  2. Pick an anchor point on that box (bottom-center by default).
  3. Choose a shared output canvas and one target anchor (median of frames).
  4. Shift each frame so its anchor lands on the target.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ANCHOR_MODES = ("bottom", "center", "top", "manual")


def content_bbox(im: Image.Image, threshold: int) -> tuple[int, int, int, int]:
    """Return (min_x, min_y, max_x, max_y) of visible content, max exclusive."""
    rgba = np.asarray(im.convert("RGBA"))
    alpha = rgba[..., 3]
    if (alpha < 250).any():
        solid = alpha > threshold
    else:
        rgb = rgba[..., :3].astype(np.float32)
        lum = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
        solid = lum < 235
    ys, xs = np.nonzero(solid)
    if xs.size == 0:
        return (0, 0, im.width, im.height)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def pick_anchor(bbox, mode: str, manual: tuple[float, float]):
    x0, y0, x1, y1 = bbox
    w, h = x1 - x0, y1 - y0
    if mode == "top":
        return (x0 + w / 2, float(y0))
    if mode == "center":
        return (x0 + w / 2, y0 + h / 2)
    if mode == "manual":
        return (x0 + w * manual[0], y0 + h * manual[1])
    return (x0 + w / 2, float(y1))


def align_frames(
    paths: list[Path],
    mode: str = "bottom",
    threshold: int = 8,
    padding: int = 4,
    manual: tuple[float, float] = (0.5, 1.0),
):
    frames = []
    for p in paths:
        im = Image.open(p).convert("RGBA")
        bbox = content_bbox(im, threshold)
        anchor = pick_anchor(bbox, mode, manual)
        frames.append({"path": p, "image": im, "bbox": bbox, "anchor": anchor})

    max_w = max(f["image"].width for f in frames)
    max_h = max(f["image"].height for f in frames)
    cw, ch = max_w + padding * 2, max_h + padding * 2
    if mode == "top":
        target = (cw / 2, float(padding))
    elif mode == "bottom":
        target = (cw / 2, float(ch - padding))
    elif mode == "manual":
        target = (padding + max_w * manual[0], padding + max_h * manual[1])
    else:
        target = (cw / 2, ch / 2)

    results = []
    for f in frames:
        dx = round(target[0] - f["anchor"][0])
        dy = round(target[1] - f["anchor"][1])
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        canvas.paste(f["image"], (dx, dy), f["image"])
        results.append({
            "name": f["path"].name,
            "bbox": f["bbox"],
            "anchor": f["anchor"],
            "shift": (dx, dy),
            "canvas": canvas,
        })
    return results, (cw, ch)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Align sliced sprite frames by content anchor.")
    ap.add_argument("input", help="folder of sliced frames (PNG), or a single PNG")
    ap.add_argument("--out", "-o", default="aligned", help="output folder (default: aligned)")
    ap.add_argument("--mode", "-m", choices=ANCHOR_MODES, default="bottom")
    ap.add_argument("--threshold", "-t", type=int, default=8, help="alpha threshold (0-255)")
    ap.add_argument("--padding", "-p", type=int, default=4, help="transparent padding (px)")
    ap.add_argument("--manual", nargs=2, type=float, metavar=("RX", "RY"),
                    help="manual anchor as fractions of the content box, e.g. 0.5 1.0")
    args = ap.parse_args(argv)

    src = Path(args.input)
    if src.is_dir():
        paths = sorted([p for p in src.iterdir()
                        if p.suffix.lower() in (".png", ".webp")],
                       key=lambda p: p.name)
    else:
        paths = [src]
    if not paths:
        print("No PNG/webp frames found.", file=sys.stderr)
        return 2

    results, canvas_size = align_frames(
        paths, args.mode, args.threshold, args.padding,
        tuple(args.manual) if args.manual else (0.5, 1.0),
    )
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for r in results:
        stem = Path(r["name"]).stem
        dest = out / f"{stem}_aligned.png"
        r["canvas"].save(dest)

    print(f"Aligned {len(results)} frames -> {out}  (canvas {canvas_size[0]}x{canvas_size[1]})")
    for r in results:
        print(f"  {r['name']}: bbox={r['bbox']} anchor=({r['anchor'][0]:.1f},{r['anchor'][1]:.1f}) shift={r['shift']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
