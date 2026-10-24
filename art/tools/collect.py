"""Move a browser download of a ChatGPT image into chatgpt/.

The browser saves blob downloads to ~/Downloads, sometimes under a random *.tmp name, so the file is
matched by its exact byte size (read from the blob in the page) and its image signature is checked.

    uv run --with pillow python -I tools/collect.py <byte_size> <name>   # e.g. 2345678 icons-a
"""
from __future__ import annotations

import shutil
import sys
import time
from pathlib import Path

from PIL import Image

DOWNLOADS = Path.home() / "Downloads"
DEST = Path(__file__).resolve().parents[1] / "chatgpt"
SIGS = {b"\x89PNG\r\n\x1a\n": ".png", b"\xff\xd8\xff": ".jpg", b"RIFF": ".webp"}


def sniff(path: Path) -> str | None:
    head = path.read_bytes()[:12]
    for sig, ext in SIGS.items():
        if head.startswith(sig):
            if ext == ".webp" and head[8:12] != b"WEBP":
                continue
            return ext
    return None


def main() -> int:
    size, name = int(sys.argv[1]), sys.argv[2]
    deadline = time.time() + 30
    while True:
        hits = [p for p in DOWNLOADS.iterdir()
                if p.is_file() and p.stat().st_size == size and time.time() - p.stat().st_mtime < 3600]
        if hits or time.time() > deadline:
            break
        time.sleep(1)
    if not hits:
        print(f"no file of {size} bytes in {DOWNLOADS}")
        return 1
    src = max(hits, key=lambda p: p.stat().st_mtime)
    ext = sniff(src)
    if ext is None:
        print(f"{src.name}: not an image (bad signature)")
        return 1
    DEST.mkdir(parents=True, exist_ok=True)
    dst = DEST / f"{name}{ext}"
    shutil.move(str(src), dst)
    with Image.open(dst) as im:
        print(f"{src.name} -> {dst.relative_to(DEST.parent)}  {im.size} {im.mode}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
