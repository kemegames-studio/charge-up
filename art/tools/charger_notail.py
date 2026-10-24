"""Remove the plug tail from the charger art (chargers connect on all four sides) and rebuild the lit state.

Run once on art with tails (it already ran on 2026-10-24; art/assets/board now holds the tail-less result):
    python art/tools/charger_notail.py <dir with charger-*.png> <output dir>
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

SRC = Path(sys.argv[1]); DST = Path(sys.argv[2]); DST.mkdir(exist_ok=True)
COLORS = ["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]

def cut_tail(im):
    a = np.array(im)
    solid = a[..., 3] > 200
    w = solid.sum(1)
    top = int(np.argmax(w > 0)); wmax = w.max()
    widest = int(np.argmax(w)) + int(np.sum(w == wmax)) // 2
    cut = next(y for y in range(widest, len(w)) if w[y] < 0.45 * wmax)
    xs = np.nonzero(solid[cut + 3])[0]                 # the plug's columns, just below the body
    xl, xr = int(xs[0]) - 9, int(xs[-1]) + 9
    f = a.astype(np.float32)
    for y in range(cut - 18, cut):                     # the plug overlaps the bottom rim: blend the rim across it
        for x in range(xl + 1, xr):
            k = (x - xl) / (xr - xl)
            f[y, x] = f[y, xl] * (1 - k) + f[y, xr] * k
    a = f.round().clip(0, 255).astype(np.uint8)
    a[cut:, :, 3] = 0
    print("cut", cut, "plug", xs[0], xs[-1])
    out = Image.fromarray(a, "RGBA")
    box = out.getbbox()
    body = out.crop(box)
    canvas = Image.new("RGBA", im.size, (0, 0, 0, 0))
    canvas.alpha_composite(body, ((im.width - body.width) // 2, (im.height - body.height) // 2))
    return canvas

def lit(off, color_hex):
    body = ImageEnhance.Brightness(off).enhance(1.10)
    body = ImageEnhance.Color(body).enhance(1.12)
    alpha = off.getchannel("A")
    halo = alpha.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(9))
    rgb = tuple(int(color_hex[i:i + 2], 16) for i in (1, 3, 5))
    glow = Image.new("RGBA", off.size, rgb + (0,))
    glow.putalpha(halo.point(lambda v: int(v * 0.95)))
    ring = alpha.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
    white = Image.new("RGBA", off.size, (255, 255, 255, 0)); white.putalpha(ring.point(lambda v: int(v * 0.75)))
    out = Image.new("RGBA", off.size, (0, 0, 0, 0))
    out.alpha_composite(glow); out.alpha_composite(glow); out.alpha_composite(white); out.alpha_composite(body)
    return out

HEX = {"red": "#FF4757", "blue": "#2E9BFF", "green": "#2ED573", "yellow": "#FFC312", "purple": "#A55EEA",
       "orange": "#FF7F27", "pink": "#FF6FB5", "cyan": "#22D3EE"}
for c in COLORS:
    off = cut_tail(Image.open(SRC / f"charger-{c}.png").convert("RGBA"))
    off.save(DST / f"charger-{c}.png")
    lit(off, HEX[c]).save(DST / f"charger-{c}-on.png")
print("done")
