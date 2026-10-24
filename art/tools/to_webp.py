"""Convert every PNG under assets/ to WebP (quality 90, alpha kept) and delete the PNG.

Run after build_assets.py / extract_kit.py, which write PNGs:
    uv run --with pillow python -I tools/to_webp.py
src/core/assets.ts references the .webp names. WebP is 4-10x smaller than the PNGs, so the
WebView decodes the splash, logo and Rocco quickly on mid phones.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'assets'


def main() -> None:
    before = after = 0
    for png in sorted(ROOT.rglob('*.png')):
        out = png.with_suffix('.webp')
        with Image.open(png) as im:
            im = im.convert('RGBA') if im.mode in ('P', 'LA', 'RGBA') or 'transparency' in im.info else im.convert('RGB')
            im.save(out, 'WEBP', quality=90, alpha_quality=100, method=6)
        before += png.stat().st_size
        after += out.stat().st_size
        png.unlink()
    print(f'png {before / 1e6:.1f} MB -> webp {after / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
