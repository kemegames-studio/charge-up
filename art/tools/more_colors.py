"""Chargers and phones in the extra colours used from level 101 (lime, magenta, brown, navy, black).

Recolours the blue charger (off and lit) and the blue phone: blue pixels take the new hue, saturation and brightness,
so dark colours (navy, brown, black) come out dark; the white bolt and the phone's screen are left alone.

    python art/tools/more_colors.py   -> art/assets/board/charger-<colour>[-on].png, phone-<colour>-<low|mid|full>.png
"""
from pathlib import Path

import numpy as np
from PIL import Image

BOARD = Path(__file__).resolve().parents[1] / "assets" / "board"
BASE = "#2E9BFF"   # the blue the source art was drawn in
HEX = {"lime": "#8BD82B", "magenta": "#D61FC4", "brown": "#9A5B2E", "navy": "#2F3FB0", "black": "#30343F"}


def hsv_of(color: str) -> np.ndarray:
    return np.array(Image.new("RGB", (1, 1), color).convert("HSV")).reshape(3).astype(np.float32)


def screen_mask(rgba: np.ndarray) -> np.ndarray:
    """The phone's screen: the big dark block in the middle (same test as phone_colors.py)."""
    v = np.array(Image.fromarray(rgba[..., :3]).convert("HSV"))[..., 2] / 255
    dark = (v < 0.42) & (rgba[..., 3] > 200)
    ys, xs = np.nonzero(dark)
    y0, y1 = np.percentile(ys, [3, 97]).astype(int)
    x0, x1 = np.percentile(xs, [3, 97]).astype(int)
    m = np.zeros(v.shape, bool)
    m[y0:y1, x0:x1] = True
    return m


def recolour(im: Image.Image, color: str, keep: np.ndarray | None = None) -> Image.Image:
    rgba = np.array(im.convert("RGBA"))
    hsv = np.array(Image.fromarray(rgba[..., :3]).convert("HSV")).astype(np.float32)
    base, th = hsv_of(BASE), hsv_of(color)
    # blue pixels: hue within ~35 degrees of the base blue and clearly coloured
    dh = np.abs(((hsv[..., 0] - base[0] + 128) % 256) - 128)
    mask = (dh < 25) & (hsv[..., 1] > 70) & (rgba[..., 3] > 0)
    if keep is not None:
        mask &= ~keep
    hsv[..., 0] = np.where(mask, th[0], hsv[..., 0])
    hsv[..., 1] = np.where(mask, np.clip(hsv[..., 1] * th[1] / base[1], 0, 255), hsv[..., 1])
    hsv[..., 2] = np.where(mask, np.clip(hsv[..., 2] * th[2] / base[2], 0, 255), hsv[..., 2])
    rgb = np.array(Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB"))
    return Image.fromarray(np.dstack([rgb, rgba[..., 3]]), "RGBA")


def main() -> None:
    n = 0
    for name, color in HEX.items():
        for suffix in ["", "-on"]:
            recolour(Image.open(BOARD / f"charger-blue{suffix}.png"), color).save(BOARD / f"charger-{name}{suffix}.png")
            n += 1
        for face in ["low", "mid", "full"]:
            src = Image.open(BOARD / f"phone-blue-{face}.png")
            recolour(src, color, screen_mask(np.array(src.convert("RGBA")))).save(BOARD / f"phone-{name}-{face}.png")
            n += 1
    print(f"wrote {n} images to {BOARD}")


if __name__ == "__main__":
    main()
