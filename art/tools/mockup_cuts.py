"""Temporary cut-outs from the screen mockups (placeholders until the matching sprite sheets exist).

Each cut is pulled off its known background with a difference matte: the background behind the object is
estimated per row from the crop's left and right margins (the mockup gradient is smooth), then
alpha = how far each pixel is from that background. Glows over the gradient survive as soft alpha.

    uv run --with pillow --with numpy python -I tools/mockup_cuts.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "chatgpt"
OUT = ROOT / "assets" / "mock"

# name: (source, (x0, y0, x1, y1), background mode, t0, t1)
#   rows  = per-row interpolation between the crop's left and right margin colours
#   white = flat white (counter pills)
#   ring  = flat colour sampled around the crop border
CUTS = {
    "logo": ("screen-home", (95, 180, 845, 550), "rows", 10, 70),
    "sparky": ("screen-home", (215, 570, 715, 1080), "rows", 8, 60),
    "heart": ("screen-home", (186, 62, 247, 119), "white", 10, 50),
    "coin": ("screen-home", (363, 60, 424, 121), "white", 10, 50),
    "star": ("screen-home", (613, 59, 676, 120), "white", 10, 50),
    "plus": ("screen-home", (521, 65, 571, 115), "white", 10, 50),
    "avatar": ("screen-home", (26, 26, 156, 156), "rows", 10, 60),
    "btn-settings": ("screen-home", (800, 32, 920, 150), "rows", 10, 60),
    "btn-back": ("screen-gameplay", (24, 30, 168, 170), "rows", 10, 60),
    "nav-bag": ("screen-home", (140, 1490, 240, 1585), "ring", 14, 60),
    "nav-home": ("screen-home", (415, 1488, 525, 1585), "ring", 14, 60),
    "nav-trophy": ("screen-home", (695, 1490, 800, 1585), "ring", 14, 60),
    "pu-hint": ("screen-gameplay", (92, 1418, 200, 1536), "ring", 14, 60),
    "pu-reset": ("screen-gameplay", (254, 1428, 362, 1536), "ring", 14, 60),
    "pu-powerbank": ("screen-gameplay", (418, 1424, 524, 1536), "ring", 14, 60),
    "pu-freeze": ("screen-gameplay", (580, 1428, 688, 1536), "ring", 14, 60),
    "pu-bomb": ("screen-gameplay", (742, 1420, 852, 1536), "ring", 14, 60),
}


def matte(rgb: np.ndarray, mode: str, t0: float, t1: float) -> np.ndarray:
    h, w, _ = rgb.shape
    if mode == "white":
        bg = np.full_like(rgb, 255.0)
    elif mode == "ring":
        border = np.concatenate([rgb[:3].reshape(-1, 3), rgb[-3:].reshape(-1, 3),
                                 rgb[:, :3].reshape(-1, 3), rgb[:, -3:].reshape(-1, 3)])
        bg = np.broadcast_to(np.median(border, axis=0), rgb.shape).copy()
    else:
        left = np.median(rgb[:, :6], axis=1)
        right = np.median(rgb[:, -6:], axis=1)
        t = np.linspace(0, 1, w)[None, :, None]
        bg = left[:, None, :] * (1 - t) + right[:, None, :] * t
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    a = np.clip((dist - t0) / (t1 - t0), 0, 1)
    safe = np.maximum(a, 1e-3)[..., None]
    fg = np.clip((rgb - (1 - a[..., None]) * bg) / safe, 0, 255)
    return np.dstack([fg, a * 255]).astype(np.uint8)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    cache: dict[str, np.ndarray] = {}
    for name, (src, box, mode, t0, t1) in CUTS.items():
        if src not in cache:
            cache[src] = np.asarray(Image.open(SRC / f"{src}.png").convert("RGB"), dtype=np.float64)
        x0, y0, x1, y1 = box
        rgba = matte(cache[src][y0:y1, x0:x1], mode, t0, t1)
        im = Image.fromarray(rgba, "RGBA")
        bbox = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            im = im.crop(bbox)
        im.save(OUT / f"{name}.png", optimize=True)
        print(f"{name}: {im.size}")


if __name__ == "__main__":
    main()
