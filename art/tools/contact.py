"""Write review sheets: gallery/all-screens.jpg (every mockup) and gallery/all-assets.png (every cut asset,
grouped by folder, on cream so the wood and cream parts read like they will in the game).

    uv run --with pillow python -I tools/contact.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "gallery"
CREAM, INK, LINE = (247, 236, 215), (90, 36, 16), (224, 135, 58)


def font(size: int):
    for name in ("arialbd.ttf", "seguisb.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def screens() -> None:
    files = sorted((ROOT / "screens").glob("*.jpg"))
    w, h, gap, label = 300, 533, 24, 34
    cols = 5
    rows = -(-len(files) // cols)
    sheet = Image.new("RGB", (cols * (w + gap) + gap, rows * (h + label + gap) + gap), CREAM)
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        x = gap + (i % cols) * (w + gap)
        y = gap + (i // cols) * (h + label + gap)
        sheet.paste(Image.open(f).convert("RGB").resize((w, h), Image.LANCZOS), (x, y + label))
        d.text((x, y + 4), f.stem, fill=INK, font=font(22))
    sheet.save(OUT / "all-screens.jpg", quality=88)
    print("all-screens.jpg", sheet.size, len(files), "screens")


def assets() -> None:
    groups = {}
    for f in sorted((ROOT / "assets").rglob("*.png")):
        groups.setdefault(f.parent.relative_to(ROOT / "assets").as_posix(), []).append(f)
    cell, gap, label, cols = 150, 14, 22, 12
    blocks = []
    for name, files in groups.items():
        rows = -(-len(files) // cols)
        blocks.append((name, files, rows))
    height = gap + sum(40 + r * (cell + label + gap) for _, _, r in blocks)
    sheet = Image.new("RGB", (gap + cols * (cell + gap), height), CREAM)
    d = ImageDraw.Draw(sheet)
    y = gap
    for name, files, rows in blocks:
        d.text((gap, y + 6), f"{name}/  ({len(files)})", fill=INK, font=font(24))
        d.line((gap, y + 36, sheet.width - gap, y + 36), fill=LINE, width=2)
        y += 40
        for i, f in enumerate(files):
            x = gap + (i % cols) * (cell + gap)
            yy = y + (i // cols) * (cell + label + gap)
            im = Image.open(f).convert("RGBA")
            im.thumbnail((cell, cell), Image.LANCZOS)
            sheet.paste(im, (x + (cell - im.width) // 2, yy + (cell - im.height) // 2), im)
            d.text((x, yy + cell + 2), f.stem[:22], fill=INK, font=font(14))
        y += rows * (cell + label + gap)
    sheet.save(OUT / "all-assets.png", optimize=True)
    print("all-assets.png", sheet.size, sum(len(f) for _, f, _ in blocks), "assets")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    screens()
    assets()
