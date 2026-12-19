from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", headless=True)
        ctx = b.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto((ROOT / "packer.html").resolve().as_uri())
        pg.wait_for_function("document.querySelector('#meta').textContent.includes('8 frames')", timeout=20000)
        meta = pg.inner_text("#meta")
        assert "512×256" in meta, meta
        pg.fill("#cols", "2")
        pg.dispatch_event("#cols", "change")
        pg.wait_for_function("document.querySelector('#meta').textContent.includes('256×512')", timeout=5000)
        pg.fill("#cols", "4")
        pg.dispatch_event("#cols", "change")
        pg.wait_for_function("document.querySelector('#meta').textContent.includes('512×256')", timeout=5000)
        with pg.expect_download(timeout=20000) as dl:
            pg.click("#exportBtn")
        d = dl.value
        out = ROOT / "tests" / "pack-out"
        out.mkdir(exist_ok=True)
        z = out / d.suggested_filename
        d.save_as(z)
        im = Image.open(z)
        assert im.size == (512, 256), im.size
        print("PASS test_packer:", d.suggested_filename, im.size, z.stat().st_size)
        assert not errors, errors
        b.close()

if __name__ == "__main__":
    main()
