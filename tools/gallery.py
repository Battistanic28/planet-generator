"""Render a contact sheet of planets per type using headless Chrome.

Usage: python3 tools/gallery.py [url] [outdir]
Needs the server running and Python Playwright installed.
"""
import sys, os
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080/?scale=3"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/gallery"
TYPES = os.environ.get("TYPES", "terran,forest,ocean,desert,ice,lava,barren,gas,icegiant,star,blackhole,asteroid,galaxy").split(",")
SEEDS = os.environ.get("SEEDS", "a1,b2,c3").split(",")
os.makedirs(OUT, exist_ok=True)

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome",
                                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 800, "height": 480})
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_function("window.planetDebug && window.planetDebug.recipe")
    shots = []
    for t in TYPES:
        for s in SEEDS:
            info = page.evaluate("""async ([t, s]) => {
                const { makeRecipe } = await import('/shared/recipe.js');
                const r = makeRecipe('gallery-' + t + '-' + s, { forceType: t });
                window.planetDebug.show(r);
                window.planetDebug.frameAt(1000);
                return { name: r.planetName, layers: r.layers.map(l => l.shader).join('+') };
            }""", [t, s])
            path = f"{OUT}/{t}-{s}.png"
            page.screenshot(path=path)
            shots.append((t, s, path, info))
    err = page.locator("#error").inner_text()
    if err:
        errors.append(err)
    browser.close()

# Contact sheet: 3 columns, half size.
cols, tw, th = 3, 400, 240
sheet = Image.new("RGB", (cols * tw, ((len(shots) + cols - 1) // cols) * (th + 16)), "#000")
d = ImageDraw.Draw(sheet)
for i, (t, s, path, info) in enumerate(shots):
    im = Image.open(path).resize((tw, th), Image.NEAREST)
    x, y = (i % cols) * tw, (i // cols) * (th + 16)
    sheet.paste(im, (x, y))
    d.text((x + 4, y + th + 2), f"{t}: {info['layers']}", fill="#aaa")
sheet.save(f"{OUT}/sheet.png")
print("errors:", errors[:10])
print(f"{OUT}/sheet.png")
