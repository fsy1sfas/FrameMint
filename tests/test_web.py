#!/usr/bin/env python3
"""End-to-end browser test for FrameMint. Serves the folder, drives Edge, and checks exports.

Requires: playwright, with Microsoft Edge installed (channel='msedge').
"""
import http.server
import socketserver
import threading
import sys
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FRAMES = ROOT / "tests" / "frames"
OUT = ROOT / "tests" / "zip-out"
OUT.mkdir(exist_ok=True)

PORT = 8931

class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)
    def log_message(self, *a):
        pass

def main():
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), Quiet)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()

    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="msedge", headless=True)
            ctx = browser.new_context(accept_downloads=True)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error",) else None)
            page.goto(f"http://127.0.0.1:{PORT}/index.html")
            page.set_input_files("#fileInput", [str(p) for p in sorted(FRAMES.glob("frame_*.png"))])
            page.wait_for_function("document.querySelector('#loadStatus').textContent.includes('frames loaded')", timeout=15000)
            print("load:", page.inner_text("#loadStatus"))
            print("label:", page.inner_text("#frameLabel"))
            print("stats:", page.inner_text("#stats").replace("\n", " | "))

            # Capture before/after of the canvas (aligned view should have identical foot lines)
            page.screenshot(path=str(ROOT / "tests" / "ui.png"), full_page=True)

            with page.expect_download() as dl:
                page.click("#exportPngs")
            download = dl.value
            zip_path = OUT / download.suggested_filename
            download.save_as(zip_path)
            print("zip saved:", zip_path, zip_path.stat().st_size)

            # HTML preview export
            with page.expect_download(timeout=15000) as dl2:
                page.click("#exportPreview")
            gif = dl2.value
            gif_path = OUT / gif.suggested_filename
            gif.save_as(gif_path)
            print("preview saved:", gif_path, gif_path.stat().st_size)

            print("errors:", errors)
            browser.close()
    finally:
        httpd.shutdown()

if __name__ == "__main__":
    main()
