"""Quality gate for sprites under public/assets/: halos, leftover glow, opaque corners, contact sheet.

    uv run --with pillow --with numpy --with scipy python -I tools/art/check_assets.py <dir-or-file> ... [--sheet out.png]

For each image it prints size, bytes and:
- glow: semi-transparent pixels (alpha 10..200) more than 3 px from any solid pixel. A soft halo the generator
  painted around an item shows up here; a clean anti-aliased edge stays near 0.
- corners: alpha of the four corner pixels (all 0 for a transparent sprite).
--sheet writes every image on dark walnut and light cream for a visual check.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import artlib  # noqa: E402


def check(path: Path) -> str:
    with Image.open(path) as im:
        rgba = np.asarray(im.convert("RGBA"))
    a = rgba[..., 3]
    solid = a >= 200
    far = ndimage.distance_transform_edt(~solid) > 3
    glow = int(((a > 10) & (a < 200) & far).sum())
    corners = [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])]
    return f"{path.as_posix():60s} {a.shape[1]}x{a.shape[0]:<5} {path.stat().st_size:>8} B  glow={glow:<5} corners={corners}"


def main(argv: list[str]) -> None:
    sheet = None
    if "--sheet" in argv:
        i = argv.index("--sheet")
        sheet = Path(argv[i + 1])
        argv = argv[:i] + argv[i + 2:]
    files: list[Path] = []
    for arg in argv:
        p = Path(arg)
        files += sorted(q for q in p.rglob("*") if q.suffix in (".png", ".webp")) if p.is_dir() else [p]
    for f in files:
        print(check(f))
    if sheet:
        artlib.checker_preview(files, sheet)
        print(f"contact sheet -> {sheet}")


if __name__ == "__main__":
    main(sys.argv[1:])
