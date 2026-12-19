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
        pg.goto((ROOT / "slicer.html").resolve().as_uri())
        pg.wait_for_function("document.querySelector('#meta').textContent.includes('512')", timeout=15000)
        with pg.expect_download(timeout=20000) as dl:
            pg.click("#sliceBtn")
        d = dl.value
        out = ROOT / "tests" / "slicer-out"
        out.mkdir(exist_ok=True)
        z = out / d.suggested_filename
        d.save_as(z)
        with zipfile.ZipFile(z) as zf:
            names = zf.namelist()
            assert len(names) == 8, names
            assert zf.testzip() is None, "bad zip crc"
        assert not errors, errors
        print("PASS test_slicer:", len(names), "frames")
        b.close()

if __name__ == "__main__":
    main()
