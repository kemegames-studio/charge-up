"""Write the Android launcher icons and splash screens from the generated art.

Launcher: legacy square + round icons, and the adaptive-icon foreground (art scaled to 86% of the 108dp canvas so
the launcher's mask never clips Sparky; the background colour matches the art's blue edge).
Splash: the blue home gradient with the logo centred, at every size the project already has.

    uv run --with pillow python -I tools/android_art.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ART = Path(__file__).resolve().parents[1]
RES = ART.parent / "android" / "app" / "src" / "main" / "res"
ICON = ART / "assets" / "icon" / "app-icon-1024.png"
LOGO = ART / "assets" / "ui" / "logo.png"
DENSITY = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def masked(im: Image.Image, size: int, round_: bool) -> Image.Image:
    big = size * 4   # draw the mask large, then downsample for a smooth edge
    mask = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(mask)
    if round_:
        d.ellipse((0, 0, big - 1, big - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * 0.2), fill=255)
    out = im.resize((size, size), Image.LANCZOS).convert("RGBA")
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def gradient(w: int, h: int) -> Image.Image:
    top, bottom = (0x4A, 0xA3, 0xFF), (0x2F, 0x6B, 0xFF)
    col = Image.new("RGB", (1, h))
    for y in range(h):
        k = y / max(1, h - 1)
        col.putpixel((0, y), tuple(round(a + (b - a) * k) for a, b in zip(top, bottom)))
    return col.resize((w, h))


def main() -> None:
    icon = Image.open(ICON).convert("RGB")
    edge = icon.resize((1, 1), Image.LANCZOS, box=(0, 0, icon.width, 40)).getpixel((0, 0))
    for name, k in DENSITY.items():
        folder = RES / f"mipmap-{name}"
        masked(icon, round(48 * k), False).save(folder / "ic_launcher.png", optimize=True)
        masked(icon, round(48 * k), True).save(folder / "ic_launcher_round.png", optimize=True)
        canvas = round(108 * k)
        inner = round(canvas * 0.86)
        fg = Image.new("RGBA", (canvas, canvas), edge + (255,))
        fg.paste(icon.resize((inner, inner), Image.LANCZOS), ((canvas - inner) // 2, (canvas - inner) // 2))
        fg.save(folder / "ic_launcher_foreground.png", optimize=True)
    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        f'    <color name="ic_launcher_background">#{edge[0]:02X}{edge[1]:02X}{edge[2]:02X}</color>\n</resources>\n',
        encoding="utf-8")

    logo = Image.open(LOGO).convert("RGBA")
    for path in sorted(RES.glob("drawable*/splash.png")):
        w, h = Image.open(path).size
        bg = gradient(w, h)
        lw = round(min(w * (0.72 if h > w else 0.42), h * 0.5 * logo.width / logo.height))
        lg = logo.resize((lw, round(lw * logo.height / logo.width)), Image.LANCZOS)
        bg.paste(lg, ((w - lg.width) // 2, (h - lg.height) // 2), lg)
        bg.save(path, optimize=True)
    print(f"launcher icons for {len(DENSITY)} densities, background #{edge[0]:02X}{edge[1]:02X}{edge[2]:02X}; "
          f"{len(list(RES.glob('drawable*/splash.png')))} splash screens")


if __name__ == "__main__":
    main()
