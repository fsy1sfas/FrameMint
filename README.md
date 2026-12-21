# FrameMint

**Fix foot-drift and jitter in sliced sprite frames — offline, in your browser.**

**[Open FrameMint](https://fsy1sfas.github.io/FrameMint/)** · [中文使用说明](README.zh-CN.md) · [Offline ZIP](https://github.com/fsy1sfas/FrameMint/releases/latest)

[Slice a sheet](https://fsy1sfas.github.io/FrameMint/slicer.html) → [Align the frames](https://fsy1sfas.github.io/FrameMint/) → [Pack a new sheet](https://fsy1sfas.github.io/FrameMint/packer.html) · [Extract a GIF](https://fsy1sfas.github.io/FrameMint/gif2frames.html)

When a walk cycle bounces, check the baseline. FrameMint lines up the bottom of each sprite on a shared canvas and exports the corrected PNGs. Your files stay on your device.

[![Before and after aligning a walk cycle](assets/demo-before-after.gif)](https://fsy1sfas.github.io/FrameMint/)

## Try it

1. Open **https://fsy1sfas.github.io/FrameMint/** (GitHub Pages) — or download this repo and open `index.html` in any modern browser.
2. Pick the PNG frames you already sliced (2+).
3. Choose an anchor: **Bottom** (feet on the ground line), **Center** (airborne animations), or **Manual** (any point in the content box).
4. Nudge individual frames with the X/Y offset sliders if needed.
5. **PNG frames (ZIP)** → aligned PNGs. **Animated preview (HTML)** → a self-contained looping preview.

Everything runs locally in the page. No network requests, no tracking, no build step.

## CLI (for build pipelines)

```bash
pip install pillow numpy
python framemint.py raw_frames/ --mode bottom --padding 4 --out aligned/
```

Options: `--mode bottom|center|top|manual`, `--threshold 0-255` (alpha cut-off), `--padding px`, `--manual RX RY` (anchor as fractions of the content box).

The CLI uses exactly the same algorithm as the web app:

1. Find the content bounding box of each frame (alpha > threshold; or non-white pixels for opaque images).
2. Pick an anchor on that box (bottom-center = (center x, bottom y + 1)).
3. Target = shared anchor position on the output canvas (center-x, bottom-padding for `bottom`).
4. Shift each frame so its anchor lands on the target; export on one canvas.

## Files

| File | Purpose |
|------|---------|
| `index.html`, `app.js` | The offline web app (single page, no dependencies). |
| `slicer.html`, `slicer.js` | Companion **Sprite Sheet Slicer**: cut a sprite sheet into a grid of PNG frames and download a ZIP — also 100% offline. |
| `gif2frames.html`, `gif2frames.js` | Companion **GIF Frame Extractor**: decode an animated GIF and download every frame as PNG (Chromium WebCodecs) — 100% local. |
| `packer.html`, `packer.js` | Companion **Sprite Sheet Packer**: pack PNG frames into one sprite sheet (columns / padding) and download PNG — 100% local. |
| `framemint.py` | Command-line aligner with the same logic. |
| `tests/make_demo.py` | Generates 8 synthetic jittered frames + before/after sheets. |
| `tests/test_web.py` | End-to-end browser test (Playwright + Edge): load, align, ZIP export, preview export. |
| `assets/` | Demo GIF and before/after PNGs used in this README. |

## How it works (details)

- **Content box** — for RGBA frames, pixels with `alpha > threshold` (default 8) count as content, so soft shadows and anti-aliasing halos can be excluded by raising the threshold. For opaque frames (white background), luminance < 235 is treated as content.
- **Anchor modes** — `bottom` puts the feet on a common ground line; `center` keeps the content center fixed (useful for jump / fly loops); `top` aligns the top edge; `manual` lets you place the anchor anywhere in the content box.
- **Shared canvas** — the output canvas is `max(frame width) + 2×padding` by `max(frame height) + 2×padding`, so no frame is clipped after shifting.
- **Per-frame offsets** — pixels, applied after auto-alignment; allows fixing a single odd frame without re-running anything.

## Limitations / honest notes

- FrameMint aligns **content boxes**, not semantic skeletons. If a frame includes a tall prop (a sword pointing up, a cape flaring), the anchor follows the bounding box — use **Manual** anchor or per-frame offsets, or raise the threshold to drop faint pixels.
- Transparent frames with very faint pixels (alpha 1–8) are ignored by default; raise/lower the threshold if your art has soft glows.
- The web app never uploads your images; the tip QR is just a static image.

## Support (optional)

Built by fsy1sfas. Free to use — no login, no account, no feature is locked. If FrameMint saves you time, a voluntary tip (any amount) is welcome and entirely optional:

| WeChat 赞赏码 | Alipay 收款码 |
|:---:|:---:|
| <img src="support/wechat-tip-crop.jpg" width="240" alt="WeChat tip QR"> | <img src="support/alipay-tip.png" width="240" alt="Alipay tip QR"> |

Or open [pay.html](pay.html) on your phone and scan from the screen. Tips are personal transfers, not a purchase — all features stay free either way.

MIT License.
