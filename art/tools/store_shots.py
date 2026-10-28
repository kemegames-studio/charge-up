"""Google Play phone screenshots (1080x1920) of the real game, driven through its own JS in headless Chrome.

Needs the dev server on http://localhost:5650 (launch.json "charge-up"). Cloud and ads are off there.

    uv run --with playwright python art/tools/store_shots.py      -> art/assets/store/screenshots/*.png
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / "assets" / "store" / "screenshots"
URL = "http://localhost:5650/"
SEEN = "{intro:true,tutorial:true,l2:true,phones:true,tall:true,'pu-hint':true,'pu-powerbank':true,'pu-bomb':true,'pu-freeze':true}"


def boot(page, fresh=False):
    page.goto(URL)
    page.evaluate("localStorage.clear()")
    page.reload()
    page.wait_for_timeout(5600)            # the 4 s splash plus sprite loading
    if not fresh:
        page.evaluate(f"""() => {{
            while (UI.popup) UI.close();
            Object.assign(G.seen, {SEEN});
            G.profile.name = 'Waleed'; G.coins = 1250; G.xp = 3400; G.lives = 5;
            for (let i = 0; i < 23; i++) G.stars[i] = i % 4 === 3 ? 2 : 3;
            save();
        }}""")


def shot(page, name):
    page.wait_for_timeout(700)
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("saved", name)


def drag(page, level, ids):
    """Draw the stored solution of the given charger ids with real pointer events."""
    page.evaluate("""([level, ids]) => {
        const L = LEVELS[level], cv = Play.canvas;
        const fire = (t, x, y) => { const r = cv.getBoundingClientRect();
            cv.dispatchEvent(new PointerEvent(t, { pointerId: 1, bubbles: true,
                clientX: r.left + (x + 0.5) * r.width / Play.w, clientY: r.top + (y + 0.5) * r.height / Play.h })); };
        for (const id of ids) {
            const cells = [...L.sol[id], L.to[id]];
            fire('pointerdown', ...cells[0]);
            for (let k = 1; k < cells.length; k++) {
                const [a, b] = cells[k - 1], [c, d] = cells[k];
                for (let s = 1; s <= 6; s++) fire('pointermove', a + (c - a) * s / 6, b + (d - b) * s / 6);
            }
            fire('pointerup', ...cells[cells.length - 1]);
        }
    }""", [level, ids])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        ctx = browser.new_context(viewport={"width": 432, "height": 768}, device_scale_factor=2.5,
                                  is_mobile=True, has_touch=True, locale="en-US")
        page = ctx.new_page()

        # 1. first launch: the welcome card
        boot(page, fresh=True)
        shot(page, "01-welcome")

        # 2. the guided first level with the finger demo
        page.evaluate("() => { document.getElementById('btnIntroSkip').click(); }")
        page.wait_for_timeout(1600)
        shot(page, "02-guided-level")

        # 3. a big colour-matched board, half solved
        boot(page)
        page.evaluate("() => { startLevel(47); }")
        page.wait_for_timeout(900)
        page.evaluate("() => { while (UI.popup) UI.close(); }")
        n = page.evaluate("() => LEVELS[47].outlets.length")
        drag(page, 47, list(range(0, n, 2)))
        shot(page, "03-gameplay")

        # 4. the win popup on a solved board
        page.evaluate("() => { startLevel(29); }")
        page.wait_for_timeout(900)
        page.evaluate("() => { while (UI.popup) UI.close(); }")
        n = page.evaluate("() => LEVELS[29].outlets.length")
        drag(page, 29, list(range(n)))
        page.wait_for_timeout(2200)
        shot(page, "04-charged")

        # 5. the world map (forget the staged win above so the map shows a real progression)
        page.evaluate("() => { UI.close(); delete G.stars[29]; save(); UI.show('levels'); }")
        page.wait_for_timeout(900)
        shot(page, "05-level-map")

        # 6. home with the Charge Rush event bar
        page.evaluate("() => { UI.show('home'); }")
        page.wait_for_timeout(2500)
        page.evaluate("() => { while (UI.popup) UI.close(); }")
        shot(page, "06-home")

        browser.close()


if __name__ == "__main__":
    main()
