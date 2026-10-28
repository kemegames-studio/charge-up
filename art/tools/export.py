"""Copy the best available art into the game as WebP: www/img/<name>.webp.

Each game image lists candidate sources in order; the first one that exists wins, so real sprite-sheet art
replaces the temporary mockup cut-outs (assets/mock/) as soon as it is generated. Re-run after every new sheet.

    uv run --with pillow python -I tools/export.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

ART = Path(__file__).resolve().parents[1]
ASSETS = ART / "assets"
WWW = ART.parent / "www" / "img"

# game image -> (candidate sources under art/assets, longest side in px)
MAP: dict[str, tuple[list[str], int]] = {
    "ui/logo": (["ui/logo", "mock/logo"], 900),
    "sparky/wave": (["sparky/wave", "mock/sparky"], 640),
    "sparky/cheer": (["sparky/cheer", "mock/sparky"], 640),
    "sparky/sad": (["sparky/sad", "board/phone-low"], 640),
    "sparky/sleep": (["sparky/sleep", "board/phone-low"], 640),
    "sparky/point": (["sparky/point", "mock/sparky"], 640),
    "sparky/thumbs": (["sparky/thumbs", "mock/sparky"], 640),
    "icons/heart": (["icons/heart", "mock/heart"], 160),
    "icons/coin": (["icons/coin", "mock/coin"], 160),
    "icons/star": (["icons/star", "mock/star"], 160),
    "icons/lock": (["icons/lock", "powerups/lock"], 160),
    "icons/gift": (["icons/gift"], 160),
    "icons/trophy": (["icons/trophy", "mock/nav-trophy"], 160),
    "nav/shop": (["ui/nav-shop", "icons/bag", "mock/nav-bag"], 160),
    "nav/home": (["ui/nav-home", "icons/home", "mock/nav-home"], 160),
    "nav/ranks": (["ui/nav-ranks", "icons/trophy", "mock/nav-trophy"], 160),
    "pu/hint": (["powerups/hint", "mock/pu-hint"], 200),
    "pu/reset": (["powerups/reset", "mock/pu-reset"], 200),
    "pu/powerbank": (["powerups/powerbank", "mock/pu-powerbank"], 200),
    "pu/freeze": (["powerups/freeze", "mock/pu-freeze"], 200),
    "pu/bomb": (["powerups/bomb", "mock/pu-bomb"], 200),
    **{f"meta/{n}": ([f"meta/{n}"], 220) for n in ["missions", "daily", "offer", "noads", "token", "stopwatch"]},
    **{f"avatars/a{i}": ([f"avatars/a{i}"], 200) for i in range(1, 9)},
    # Sparky faces as extra avatars (cut from the sparky poses by hand: wave, cheer, point, thumbs)
    **{f"avatars/s{i}": ([f"mock/avatar-{n}"], 200) for i, n in enumerate([1, 2, 5, 6], 1)},
    **{f"shop/coins-{i}": ([f"shop/coins-{i}"], 240) for i in range(1, 7)},
    **{f"board/{n}": ([f"board/{n}"], 192) for n in [
        "charger-red", "charger-blue", "charger-green", "charger-yellow", "charger-purple", "charger-orange", "charger-pink", "charger-cyan", "charger-white",
        "charger-red-on", "charger-blue-on", "charger-green-on", "charger-yellow-on", "charger-purple-on", "charger-orange-on",
        "charger-pink-on", "charger-cyan-on", "charger-white-on",
        # extra colours from level 101 (art/tools/more_colors.py)
        *[f"charger-{c}{s}" for c in ["lime", "magenta", "brown", "navy", "black"] for s in ["", "-on"]],
        "phone-low", "phone-mid", "phone-full", "blocker"]},
    # a phone in each charger colour (art/tools/phone_colors.py)
    **{f"board/phone-{c}-{f}": ([f"board/phone-{c}-{f}"], 192)
       for c in ["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan", "white",
                 "lime", "magenta", "brown", "navy", "black"] for f in ["low", "mid", "full"]},
}


def main() -> None:
    made, missing = 0, []
    for name, (cands, side) in MAP.items():
        src = next((ASSETS / f"{c}.png" for c in cands if (ASSETS / f"{c}.png").exists()), None)
        if src is None:
            missing.append(name)
            continue
        im = Image.open(src).convert("RGBA")
        im.thumbnail((side, side), Image.LANCZOS)
        out = WWW / f"{name}.webp"
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, "WEBP", quality=90, method=6)
        made += 1
    for src in sorted((ASSETS / "worlds").glob("world-*.jpg")):   # level-map backgrounds
        im = Image.open(src).convert("RGB")
        im.thumbnail((720, 1280), Image.LANCZOS)
        out = WWW / "worlds" / f"{src.stem}.webp"
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, "WEBP", quality=80, method=6)
        made += 1
    print(f"exported {made} images to {WWW}")
    if missing:
        print("no art yet:", ", ".join(missing))


if __name__ == "__main__":
    main()
