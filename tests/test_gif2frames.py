from playwright.sync_api import sync_playwright
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent.parent

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", headless=True)
        ctx = b.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto((ROOT / "gif2frames.html").resolve().as_uri())
        pg.wait_for_function("document.querySelector('#loadStatus').textContent.includes('8 frame')", timeout=30000)
        assert pg.inner_text("#frameLabel") == "Frame 1 / 8"
        pg.click("#nextBtn"); pg.wait_for_timeout(300)
        assert pg.inner_text("#frameLabel") == "Frame 2 / 8"
        with pg.expect_download(timeout=20000) as dl:
            pg.click("#exportBtn")
        d = dl.value
        out = ROOT / "tests" / "gif-out"
        out.mkdir(exist_ok=True)
        z = out / d.suggested_filename
        d.save_as(z)
        with zipfile.ZipFile(z) as zf:
            names = zf.namelist()
            assert len(names) == 8, names
            assert zf.testzip() is None, "bad zip crc"
        assert not errors, errors
        print("PASS test_gif2frames:", len(names), "frames")
        b.close()

if __name__ == "__main__":
    main()
