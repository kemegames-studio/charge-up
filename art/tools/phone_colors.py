"""Phones in every charger colour: tint the phone's frame (outside the screen) so each charger has a matching phone.
The white phone is the untinted phone (phone-white-* are copies of phone-*); the white charger has a dark bolt.

    python art/tools/phone_colors.py            -> art/assets/board/phone-<colour>-<low|mid|full>.png
"""
from pathlib import Path

import numpy as np
from PIL import Image

BOARD = Path(__file__).resolve().parents[1] / "assets" / "board"
HEX = {"red": "#FF4757", "blue": "#2E9BFF", "green": "#2ED573", "yellow": "#FFC312", "purple": "#A55EEA",
       "orange": "#FF7F27", "pink": "#FF6FB5", "cyan": "#22D3EE"}


def tint(im: Image.Image, color: str) -> Image.Image:
    rgba = np.array(im.convert("RGBA"))
    hsv = np.array(Image.fromarray(rgba[..., :3]).convert("HSV")).astype(np.float32)
    v = hsv[..., 2] / 255
    dark = (v < 0.42) & (rgba[..., 3] > 200)
    ys, xs = np.nonzero(dark)
    y0, y1 = np.percentile(ys, [3, 97]).astype(int)   # the screen: the big dark block in the middle
    x0, x1 = np.percentile(xs, [3, 97]).astype(int)
    frame = np.ones(v.shape, bool)
    frame[y0:y1, x0:x1] = False
    frame &= (rgba[..., 3] > 0) & ~dark
    th = np.array(Image.new("RGB", (1, 1), color).convert("HSV")).reshape(3).astype(np.float32)
    hsv[..., 0] = np.where(frame, th[0], hsv[..., 0])
    hsv[..., 1] = np.where(frame, np.clip(np.maximum(hsv[..., 1], th[1] * 0.95), 0, 255), hsv[..., 1])
    hsv[..., 2] = np.where(frame, hsv[..., 2] * (0.78 + 0.2 * th[2] / 255), hsv[..., 2])
    rgb = np.array(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB"))
    return Image.fromarray(np.dstack([rgb, rgba[..., 3]]), "RGBA")


def main() -> None:
    for face in ["low", "mid", "full"]:
        src = Image.open(BOARD / f"phone-{face}.png")
        for name, color in HEX.items():
            tint(src, color).save(BOARD / f"phone-{name}-{face}.png")
    print(f"wrote {3 * len(HEX)} phones to {BOARD}")


if __name__ == "__main__":
    main()
