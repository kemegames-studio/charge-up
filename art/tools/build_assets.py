"""Build Charge Up art from the ChatGPT source images in art/chatgpt/ into art/assets/.

    uv run --with pillow --with numpy --with scipy python -I tools/build_assets.py [job ...]

With no arguments every job whose source image exists is (re)built. Each sprite job writes its outputs plus a
contact sheet (sprites on dark wood and light cream) to preview/<job>.png. Sheets that came back without
transparency are keyed (flat or fake-checkerboard background removed with a soft edge), see artlib.py.
Job names and prompts are documented in docs/prompts.md; the look in docs/art-bible.md.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import artlib  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "chatgpt"
OUT = ROOT / "assets"
SCREENS = ROOT / "screens"
PREVIEW = ROOT / "preview"

# kind: sheet -> slice items in reading order; sprite -> single item; bg -> 1080x1920 jpg;
# screen -> mockup copied to screens/ (layout blueprint, not cut); ref -> reference copied to preview/
JOBS: dict[str, dict] = {
    # screen mockups: layout blueprints the game must match (not cut)
    **{f"screen-{s}": dict(kind="screen", out=f"{s}.jpg")
       for s in ["home", "gameplay", "win", "lose", "shop", "ranks", "settings", "levels", "splash"]},
    "logo": dict(kind="sprite", out="ui/logo.png", max_h=700, max_w=1200),
    "app-icon": dict(kind="icon", out="icon/app-icon-1024.png"),
    "sparky": dict(kind="sheet", dir="sparky", size=None, max_h=800, grid=(3, 2), grow=0.004, cut_glow=(70, 200),
                   names=["wave", "cheer", "sad", "sleep", "point", "thumbs"]),
    # account 1 (chat 6adc980e-f53c-83ed-99a1-ed45503ba5ce): chargers off/on, Sparky phone piece, blocker
    "board-sheet": dict(kind="sheet", dir="board", size=256, grid=(4, 3), shared_scale=True, force_grid=True,
                        names=["charger-red", "charger-blue", "charger-green", "charger-yellow",
                               "charger-red-on", "charger-blue-on", "charger-green-on", "charger-yellow-on",
                               "phone-low", "phone-mid", "phone-full", "blocker"]),
    "powerups": dict(kind="sheet", dir="powerups", size=256, grid=(3, 2),
                     names=["hint", "reset", "powerbank", "freeze", "bomb", "lock"]),
    "icons-a": dict(kind="sheet", dir="icons", size=192, grid=(3, 3),
                    names=["coin", "heart", "star", "gift", "trophy", "bag", "home", "levels", "lock"]),
    "icons-settings": dict(kind="sheet", dir="icons", size=192, grid=(3, 3),
                           names=["music", "sound", "vibration", "language", "privacy", "support",
                                  "music-off", "sound-off", "noads"]),
    "buttons": dict(kind="sheet", dir="buttons", size=None, max_h=360, grid=(4, 3), grow=0.004,
                    names=["pill-green", "pill-blue", "pill-yellow", "pill-red", "pill-grey",
                           "round-settings", "round-back", "round-close", "round-plus", "round-replay",
                           "round-home", "round-pause"]),
    "popup-parts": dict(kind="sheet", dir="ui", size=None, max_h=1000, grid=(3, 3), grow=0.004,
                        names=["popup-panel", "ribbon-yellow", "ribbon-red", "star", "star-empty", "badge"]),
    "hud-parts": dict(kind="sheet", dir="hud", size=None, max_h=600, grid=(3, 3), grow=0.004,
                      names=["counter-pill", "level-plaque", "avatar-ring", "battery-frame", "battery-fill",
                             "tray", "slot", "count-badge"]),
    "nav-parts": dict(kind="sheet", dir="ui", size=None, max_h=500, grid=(3, 2), grow=0.004,
                      names=["nav-bar", "nav-selected", "nav-shop", "nav-home", "nav-ranks"]),
    "shop-packs": dict(kind="sheet", dir="shop", size=320, grid=(3, 2), assign=True, shared_scale=True,
                       names=["coins-1", "coins-2", "coins-3", "coins-4", "coins-5", "coins-6"]),
    "ranks-parts": dict(kind="sheet", dir="ranks", size=None, max_h=700, grid=(3, 2), grow=0.004,
                        names=["podium", "medal-1", "medal-2", "medal-3", "row", "row-you"]),
    "avatars": dict(kind="sheet", dir="avatars", size=256, grid=(4, 2), shared_scale=True,
                    names=["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"]),
    # Home meta features (floating buttons) and the Charge Rush event token
    "meta-icons": dict(kind="sheet", dir="meta", size=256, grid=(3, 2), grow=0.004,
                       names=["missions", "daily", "offer", "noads", "token", "stopwatch"]),
    # level map world backgrounds (one per world, 1080x1920)
    **{f"world-{i}": dict(kind="bg", out=f"worlds/world-{i}.jpg") for i in range(1, 6)},
    "level-tiles": dict(kind="sheet", dir="levels", size=None, max_h=400, grid=(4, 1), grow=0.004,
                        names=["tile-done", "tile-current", "tile-open", "tile-locked"]),
    "fx": dict(kind="sheet", dir="fx", size=256, grid=(3, 3), cut_glow=(100, 220), grow=0.004,
               names=["sparkle", "bolt", "burst", "ring", "confetti-a", "confetti-b", "glow", "electric", "coin-glint"]),
}


def source(name: str) -> Path | None:
    for ext in (".png", ".webp", ".jpg"):
        p = SRC / f"{name}{ext}"
        if p.exists():
            return p
    return None


def save_png(im: Image.Image, rel: str) -> Path:
    path = OUT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, optimize=True)
    return path


def run(name: str, job: dict) -> list[Path]:
    src = source(name)
    if src is None:
        print(f"[skip] {name}: no source in {SRC.name}/")
        return []
    im = Image.open(src)
    kind = job["kind"]
    if kind == "icon":  # full-bleed square app icon: 1024 master + 512 Play store icon, opaque RGB
        sq = im.convert("RGB")
        side = min(sq.size)
        sq = sq.crop(((sq.width - side) // 2, (sq.height - side) // 2, (sq.width + side) // 2, (sq.height + side) // 2))
        outs = []
        for px, rel in ((1024, job["out"]), (512, job["out"].replace("1024", "512"))):
            path = OUT / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            sq.resize((px, px), Image.LANCZOS).save(path, optimize=True)
            outs.append(path)
        print(f"[icon] {name} {im.size} -> {', '.join(str(p.relative_to(ROOT)) for p in outs)}")
        return outs
    if kind in ("bg", "screen", "ref"):
        base = {"bg": OUT, "screen": SCREENS, "ref": PREVIEW}[kind]
        path = base / job["out"]
        path.parent.mkdir(parents=True, exist_ok=True)
        if kind == "ref":
            im.convert("RGB").save(path, quality=90)
        else:
            artlib.cover(im).save(path, quality=88, optimize=True, progressive=True)
        print(f"[{kind}] {name} {im.size} -> {path.relative_to(ROOT)}")
        return [path]

    rgba, how = artlib.ensure_alpha(im, job.get("key", "auto"))
    if job.get("cut_glow"):
        rgba = artlib.cut_glow(rgba, *job["cut_glow"])
    rgba = artlib.clean_alpha(rgba)
    outs: list[Path] = []
    if kind == "sprite":
        sprite = artlib.fit_max(rgba, job.get("max_h", 900), job.get("max_w", 1400))
        outs.append(save_png(sprite, job["out"]))
        print(f"[sprite] {name} ({how}) -> {job['out']} {sprite.size}")
    else:
        names = job["names"]
        if job.get("crops"):  # items that touch on the sheet: fixed source boxes (x0, y0, x1, y1) in name order
            pieces = [rgba.crop(b) for b in job["crops"]]
            method = "fixed crops"
        elif job.get("assign"):
            cols, rows = job["grid"]
            pieces = artlib.grid_items(rgba, cols, rows)[:len(names)]
            method = f"components assigned to a {cols}x{rows} grid"
        elif job.get("force_grid"):  # glows run between items, so cut equal cells
            cols, rows = job["grid"]
            pieces = [rgba.crop(b) for b in artlib.grid_boxes(rgba, cols, rows)]
            method = f"grid {cols}x{rows}"
        else:
            boxes = artlib.find_items(rgba, len(names), grow=job.get("grow", 0.012))
            method = "alpha blobs"
            if len(boxes) != len(names):
                cols, rows = job["grid"]
                boxes = artlib.grid_boxes(rgba, cols, rows)
                method = f"grid {cols}x{rows} (found {len(artlib.find_items(rgba, 99))} blobs)"
            pieces = [rgba.crop(box) for box in boxes]
        shared = None
        if job.get("shared_scale"):  # damage stages: one scale for the whole sheet keeps their relative sizes
            pieces = [artlib.trim(p) for p in pieces]
            biggest = max(max(p.size) for n, p in zip(names, pieces) if n)
            shared = round(job["size"] * (1 - 2 * 0.04)) / biggest
        for n, piece in zip(names, pieces):
            if n is None:
                continue
            size = job.get("sizes", {}).get(n, job.get("size"))
            if shared:
                nw, nh = max(1, round(piece.width * shared)), max(1, round(piece.height * shared))
                scaled = artlib.premultiplied_resize(piece, (nw, nh))
                piece = Image.new("RGBA", (size, size), (0, 0, 0, 0))
                piece.alpha_composite(scaled, ((size - nw) // 2, (size - nh) // 2))
            elif size:
                piece = artlib.fit_square(piece, size)
            elif n in job.get("square", []):
                t = artlib.trim(piece)
                piece = artlib.fit_square(t, max(t.size), margin=0.0)
            else:
                piece = artlib.fit_max(piece, job.get("max_h", 900), job.get("max_w", 1400))
            outs.append(save_png(piece, f"{job['dir']}/{n}.png"))
        print(f"[sheet] {name} ({how}, {method}) -> {job['dir']}/{{{','.join(n for n in names if n)}}}")
    PREVIEW.mkdir(parents=True, exist_ok=True)
    artlib.checker_preview(outs, PREVIEW / f"{name}.png")
    return outs


def main(argv: list[str]) -> None:
    for name in argv or list(JOBS):
        run(name, JOBS[name])


if __name__ == "__main__":
    main(sys.argv[1:])
