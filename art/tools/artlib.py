"""Shared helpers for turning ChatGPT image generations into Key Rings game assets.

Run every script through uv so Pillow/numpy/scipy are available without a local venv:
    uv run --with pillow --with numpy --with scipy python -I tools/art/<script>.py ...
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

PNG_SIG = b"\x89PNG\r\n\x1a\n"


# --------------------------------------------------------------------------- alpha / keying

def has_real_alpha(im: Image.Image) -> bool:
    """True when the image carries a meaningful alpha channel (some pixels clearly transparent)."""
    if im.mode not in ("RGBA", "LA", "PA"):
        return False
    a = np.asarray(im.getchannel("A"))
    return (a < 16).mean() > 0.05


def _border_pixels(rgb: np.ndarray, width: int = 6) -> np.ndarray:
    top = rgb[:width].reshape(-1, 3)
    bot = rgb[-width:].reshape(-1, 3)
    lef = rgb[:, :width].reshape(-1, 3)
    rig = rgb[:, -width:].reshape(-1, 3)
    return np.concatenate([top, bot, lef, rig]).astype(np.float32)


def _bg_palette(rgb: np.ndarray) -> np.ndarray:
    """One or two dominant border colours (two when the generator painted a fake checkerboard)."""
    px = _border_pixels(rgb)
    lum = px.mean(axis=1)
    lo, hi = np.percentile(lum, 20), np.percentile(lum, 80)
    if hi - lo > 18:  # two distinct tones on the border -> checkerboard
        c1 = np.median(px[lum <= (lo + hi) / 2], axis=0)
        c2 = np.median(px[lum > (lo + hi) / 2], axis=0)
        return np.stack([c1, c2])
    return np.median(px, axis=0)[None, :]


def _segment_distance(rgb: np.ndarray, pal: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Distance from every pixel to the background: a single colour, or for a checkerboard the colour
    segment between its two tones (so the anti-aliased lines between squares also count as background).
    Returns (distance, nearest background colour per pixel)."""
    if len(pal) == 1:
        nb = np.broadcast_to(pal[0], rgb.shape)
        return np.linalg.norm(rgb - pal[0], axis=2), nb
    c1, c2 = pal
    seg = c2 - c1
    t = np.clip(np.sum((rgb - c1) * seg, axis=2) / max(float(np.dot(seg, seg)), 1.0), 0, 1)
    nb = c1 + t[..., None] * seg
    return np.linalg.norm(rgb - nb, axis=2), nb


def key_out_background(im: Image.Image, t0: float = 10.0, t1: float = 34.0) -> Image.Image:
    """Remove a flat (or fake checkerboard) background.

    Background = pixels close to the background colour(s) that are connected to the border, plus
    enclosed checkerboard holes (regions showing both checker tones, e.g. inside a key ring), so
    interior pixels that merely resemble the background survive. Edge pixels get the colour of the
    nearest opaque pixel and an alpha from projecting onto the background->foreground line, which
    leaves no light fringe on dark backdrops.
    """
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    pal = _bg_palette(rgb)
    d, nb = _segment_distance(rgb, pal)
    lab, _ = ndimage.label(d < t1)
    border_labels = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    region = np.isin(lab, border_labels[border_labels > 0])
    if len(pal) == 2:  # enclosed checkerboard holes
        n1 = np.linalg.norm(rgb - pal[0], axis=2) < 10
        n2 = np.linalg.norm(rgb - pal[1], axis=2) < 10
        hl, hn = ndimage.label((d < t0) & ~region)
        for i, sl in enumerate(ndimage.find_objects(hl), start=1):
            m = hl[sl] == i
            area = int(m.sum())
            if area < 150:
                continue
            f1, f2 = n1[sl][m].mean(), n2[sl][m].mean()
            if f1 > 0.15 and f2 > 0.15:
                region |= np.isin(lab, np.unique(lab[sl][m]))
    dist, (iy, ix) = ndimage.distance_transform_edt(region, return_indices=True)
    F = rgb[iy, ix]
    diff = F - nb
    proj = np.sum((rgb - nb) * diff, axis=2) / np.maximum(np.sum(diff * diff, axis=2), 1.0)
    alpha = np.ones(d.shape, np.float32)
    colour = rgb.copy()
    alpha[region] = 0.0
    edge = region & (d >= t0) & (dist <= 4)
    alpha[edge] = np.clip(proj[edge], 0, 1)
    colour[edge] = F[edge]
    out = np.dstack([np.clip(colour, 0, 255), alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def key_checker_strict(im: Image.Image, tol: float = 6.0) -> Image.Image:
    """Fake-checkerboard removal for sheets whose items have light, near-neutral parts (white glaze, cream).

    Only pixels within `tol` of one of the two exact checker tones count as background; the thin
    anti-aliased lines between squares are absorbed by a small closing. Colours *between* the tones
    (e.g. a white ceramic pot at ~244) are therefore kept, unlike `key_out_background`.
    """
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    pal = _bg_palette(rgb)
    dt = np.min(np.stack([np.linalg.norm(rgb - c, axis=2) for c in pal]), axis=0)
    core = dt < tol
    closed = ndimage.binary_closing(core, structure=np.ones((5, 5), bool)) | core
    lab, _ = ndimage.label(closed)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    region = np.isin(lab, border[border > 0])
    if len(pal) == 2:  # enclosed checkerboard holes
        n1 = np.linalg.norm(rgb - pal[0], axis=2) < tol
        n2 = np.linalg.norm(rgb - pal[1], axis=2) < tol
        for i, sl in enumerate(ndimage.find_objects(lab), start=1):
            if sl is None or region[sl][lab[sl] == i].any():
                continue
            m = lab[sl] == i
            if m.sum() >= 150 and n1[sl][m].mean() > 0.15 and n2[sl][m].mean() > 0.15:
                region[sl] |= m
    # off-tone checker squares leave small opaque specks: absorb islands far smaller than any item, and
    # light near-neutral checker fragments stuck to an item's edge (within 4 px of the background)
    lum = rgb.mean(axis=2)
    sat = (rgb.max(axis=2) - rgb.min(axis=2)) / np.maximum(rgb.max(axis=2), 1)
    for _ in range(2):
        near = ndimage.distance_transform_edt(~region) <= 4
        region |= near & (lum > 222) & (sat < 0.05)
        il, _ = ndimage.label(~region)
        sizes = np.bincount(il.ravel())
        small = sizes < 600
        small[0] = False
        region |= small[il]
    nb = pal[np.argmin(np.stack([np.linalg.norm(rgb - c, axis=2) for c in pal]), axis=0)]
    # the 2 px rim of the item next to the keyed region is a blend with the checker: give it the colour of
    # the nearest pixel further inside and an alpha from projecting onto the background->colour line
    rim = ~region & ndimage.binary_dilation(region, iterations=2)
    inner = ~region & ~rim
    _, (iy, ix) = ndimage.distance_transform_edt(~inner, return_indices=True)
    F = rgb[iy, ix]
    diff = F - nb
    proj = np.sum((rgb - nb) * diff, axis=2) / np.maximum(np.sum(diff * diff, axis=2), 1.0)
    alpha = np.ones(dt.shape, np.float32)
    colour = rgb.copy()
    alpha[region] = 0.0
    alpha[rim] = np.clip(proj[rim], 0, 1)
    colour[rim] = F[rim]
    out = np.dstack([np.clip(colour, 0, 255), alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def ensure_alpha(im: Image.Image, mode: str = "auto") -> tuple[Image.Image, str]:
    if has_real_alpha(im):
        return im.convert("RGBA"), "native alpha"
    if mode == "strict":
        return key_checker_strict(im), "checkerboard keyed out (strict tones)"
    return key_out_background(im), "background keyed out"


def cut_glow(im: Image.Image, lo: int = 140, hi: int = 235) -> Image.Image:
    """Drop a soft semi-transparent glow the generator painted around opaque items: alpha below `lo` -> 0,
    above `hi` -> 255, linear in between (keeps a 1-2 px anti-aliased edge)."""
    arr = np.asarray(im.convert("RGBA")).copy()
    a = arr[..., 3].astype(np.float32)
    arr[..., 3] = np.clip((a - lo) / (hi - lo) * 255, 0, 255).round().astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def shift_hue(im: Image.Image, lo: float, hi: float, delta: float, feather: float = 20.0) -> Image.Image:
    """Rotate hues inside [lo, hi] degrees by `delta` (fading out over `feather` degrees on both sides), e.g. to
    pull royal-blue gems back to the game's cyan gem. Saturation, value and alpha are untouched."""
    rgba = im.convert("RGBA")
    hsv = np.asarray(rgba.convert("RGB").convert("HSV")).astype(np.float32)
    h = hsv[..., 0] * 360.0 / 255.0
    w = np.clip(np.minimum(h - (lo - feather), (hi + feather) - h) / feather, 0, 1)
    hsv[..., 0] = ((h + delta * w) % 360.0) * 255.0 / 360.0
    rgb = Image.fromarray(hsv.round().astype(np.uint8), "HSV").convert("RGB")
    out = rgb.convert("RGBA")
    out.putalpha(rgba.getchannel("A"))
    return out


def clean_alpha(im: Image.Image, floor: int = 6) -> Image.Image:
    """Zero out near-invisible alpha noise so trimming is tight, and make near-opaque pixels fully opaque
    (ChatGPT's native alpha tops out at ~253)."""
    arr = np.asarray(im.convert("RGBA")).copy()
    arr[..., 3][arr[..., 3] < floor] = 0
    arr[..., 3][arr[..., 3] >= 248] = 255
    arr[arr[..., 3] == 0, :3] = 0
    return Image.fromarray(arr, "RGBA")


# --------------------------------------------------------------------------- slicing

def find_items(im: Image.Image, expected: int, min_frac: float = 0.002, grow: float = 0.012):
    """Return bounding boxes (x0, y0, x1, y1) of the `expected` largest alpha blobs in reading order.

    Nearby fragments (sparkles, separate key blades) are merged by dilating the mask by
    `grow` * image size before labelling; boxes are then measured on the undilated mask.
    """
    a = np.asarray(im.getchannel("A")) > 24
    h, w = a.shape
    r = max(2, int(grow * max(w, h)))
    grown = ndimage.binary_dilation(a, structure=np.ones((3, 3), bool), iterations=r)
    lab, n = ndimage.label(grown)
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        sub = (lab[sl] == i) & a[sl]
        area = int(sub.sum())
        if area < min_frac * w * h:
            continue
        ys, xs = np.nonzero(sub)
        boxes.append((sl[1].start + xs.min(), sl[0].start + ys.min(),
                      sl[1].start + xs.max() + 1, sl[0].start + ys.max() + 1, area))
    boxes.sort(key=lambda b: -b[4])
    boxes = [b[:4] for b in boxes[:expected]]
    return reading_order(boxes)


def reading_order(boxes):
    if not boxes:
        return boxes
    boxes = sorted(boxes, key=lambda b: (b[1] + b[3]) / 2)
    rows, cur = [], [boxes[0]]
    for b in boxes[1:]:
        cy = (b[1] + b[3]) / 2
        prev = cur[-1]
        ph = prev[3] - prev[1]
        if abs(cy - (prev[1] + prev[3]) / 2) < 0.45 * max(ph, b[3] - b[1]):
            cur.append(b)
        else:
            rows.append(cur)
            cur = [b]
    rows.append(cur)
    out = []
    for row in rows:
        out.extend(sorted(row, key=lambda b: b[0]))
    return out


def grid_items(im: Image.Image, cols: int, rows: int, min_area: int = 40):
    """Items laid out on a grid whose pieces sit too close for `find_items`: every connected alpha component
    goes to the grid cell holding its centroid, so a gem spilling over a cell border stays with its item.
    Returns one RGBA image per cell (reading order), each holding only that cell's components."""
    a = np.asarray(im.getchannel("A")) > 24
    lab, n = ndimage.label(a, structure=np.ones((3, 3), bool))
    w, h = im.size
    idx = np.arange(1, n + 1)
    areas = ndimage.sum(a, lab, idx)
    cents = ndimage.center_of_mass(a, lab, idx)
    owner = np.zeros(n + 1, np.int32) - 1
    for i, (area, (cy, cx)) in enumerate(zip(areas, cents), start=1):
        if area >= min_area:
            owner[i] = min(rows - 1, int(cy * rows / h)) * cols + min(cols - 1, int(cx * cols / w))
    arr = np.asarray(im.convert("RGBA"))
    cell_of = owner[lab]
    # soft edge pixels (alpha <= 24) belong to the nearest labelled pixel
    _, (iy, ix) = ndimage.distance_transform_edt(lab == 0, return_indices=True)
    cell_of = np.where(lab == 0, owner[lab[iy, ix]], cell_of)
    out = []
    for k in range(cols * rows):
        piece = arr.copy()
        piece[cell_of != k] = 0
        out.append(Image.fromarray(piece, "RGBA"))
    return out


def grid_boxes(im: Image.Image, cols: int, rows: int):
    w, h = im.size
    return [(c * w // cols, r * h // rows, (c + 1) * w // cols, (r + 1) * h // rows)
            for r in range(rows) for c in range(cols)]


def trim(im: Image.Image, pad: int = 0) -> Image.Image:
    bb = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if bb is None:
        return im
    x0, y0, x1, y1 = bb
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(im.width, x1 + pad), min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1))


def fit_square(im: Image.Image, size: int, margin: float = 0.04) -> Image.Image:
    """Trimmed sprite -> centred on a transparent square canvas of `size` px."""
    im = trim(im)
    inner = int(round(size * (1 - 2 * margin)))
    scale = inner / max(im.width, im.height)
    nw, nh = max(1, round(im.width * scale)), max(1, round(im.height * scale))
    im = premultiplied_resize(im, (nw, nh))
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(im, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def fit_circle(im: Image.Image, size: int, margin: float = 0.02) -> Image.Image:
    """Round portrait -> square canvas with the backdrop circle exactly centred (ears or tufts that poke out
    of the circle are kept, so the canvas grows symmetrically around the circle to fit them)."""
    im = trim(im)
    a = np.asarray(im.getchannel("A")) > 128
    ys, xs2 = np.nonzero(a)
    # least-squares circle through the left/right edges of the lower 55% (ears and tufts live at the top)
    pts = []
    for y in range(int(ys.min() + 0.45 * (ys.max() - ys.min())), ys.max() + 1):
        row = np.nonzero(a[y])[0]
        if len(row):
            pts += [(row.min(), y), (row.max() + 1, y)]
    P = np.asarray(pts, np.float64)
    A = np.column_stack([2 * P[:, 0], 2 * P[:, 1], np.ones(len(P))])
    (cx, cy, c), *_ = np.linalg.lstsq(A, (P ** 2).sum(axis=1), rcond=None)
    r = float(np.sqrt(c + cx * cx + cy * cy))
    half = max(r, cy - ys.min(), ys.max() + 1 - cy, cx - xs2.min(), xs2.max() + 1 - cx)
    side = int(np.ceil(2 * half))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(im, (int(round(side / 2 - cx)), int(round(side / 2 - cy))))
    inner = int(round(size * (1 - 2 * margin)))
    canvas = premultiplied_resize(canvas, (inner, inner))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(canvas, ((size - inner) // 2, (size - inner) // 2))
    return out


def fit_max(im: Image.Image, max_h: int = 900, max_w: int = 1400) -> Image.Image:
    """Trim and downscale (never upscale) so the sprite fits max_w x max_h."""
    im = trim(im, pad=2)
    scale = min(1.0, max_h / im.height, max_w / im.width)
    if scale < 1.0:
        im = premultiplied_resize(im, (round(im.width * scale), round(im.height * scale)))
    return im


def hole_and_tip(im: Image.Image) -> tuple[float, float, float, float]:
    """Hanging key: centre (x, y) of its topmost see-through hole and the (x, y) of its lowest opaque pixel."""
    solid = np.asarray(im.getchannel("A")) > 128
    holes = ndimage.binary_fill_holes(solid) & ~solid
    lab, n = ndimage.label(holes)
    best = None
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if len(ys) > 30 and (best is None or ys.mean() < best[1]):
            best = (float(xs.mean()), float(ys.mean()))
    if best is None:
        raise ValueError("no see-through hole found")
    ys, xs = np.nonzero(solid)
    ty = int(ys.max())
    return best[0], best[1], float(xs[ys == ty].mean()), float(ty)


def align_hole_tip(pieces: list[Image.Image], height: int, pad: int = 2):
    """Make hanging keys interchangeable: scale each so its hole-to-tip distance is the set's mean, put every
    hole centre on the same point of one shared canvas, then scale the whole set to `height` px.
    Returns (images, anchors) where anchors = dict(hole=(x, y), tip=(x, y), size=(w, h)) in output pixels."""
    pieces = [trim(p) for p in pieces]
    geo = [hole_and_tip(p) for p in pieces]
    span = float(np.mean([ty - hy for _, hy, _, ty in geo]))
    scaled, dx = [], []
    for p, (hx, hy, tx, ty) in zip(pieces, geo):
        k = span / (ty - hy)
        q = premultiplied_resize(p, (round(p.width * k), round(p.height * k)))
        scaled.append((q, hx * q.width / p.width, hy * q.height / p.height))
        dx.append((tx - hx) * k)
    left = max(hx for _, hx, _ in scaled) + pad
    right = max(q.width - hx for q, hx, _ in scaled) + pad
    top = max(hy for _, _, hy in scaled) + pad
    bottom = max(q.height - hy for q, _, hy in scaled) + pad
    W, H = int(np.ceil(left + right)), int(np.ceil(top + bottom))
    s = height / H
    out_w = round(W * s)
    imgs = []
    for q, hx, hy in scaled:
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        canvas.alpha_composite(q, (int(round(left - hx)), int(round(top - hy))))
        imgs.append(premultiplied_resize(canvas, (out_w, height)))
    anchors = dict(size=(out_w, height), hole=(round(left * s, 1), round(top * s, 1)),
                   tip=(round((left + float(np.mean(dx))) * s, 1), round((top + span) * s, 1)))
    return imgs, anchors


def remove_columns(im: Image.Image, x0: int, width: int, feather: int = 8) -> Image.Image:
    """Shorten a horizontally uniform stretch (a tag's key shaft and stitching) by dropping columns
    [x0, x0 + width) of the trimmed sprite, cross-fading `feather` px either side of the seam. Pick `width` as a
    multiple of any repeating pattern (stitch dashes) so the pattern stays continuous across the seam."""
    im = trim(im)
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    left, right = a[:, :x0], a[:, x0 + width:]
    out = np.concatenate([left, right], axis=1)
    f = min(feather, x0, right.shape[1])
    for i in range(-f, f):  # column x0 + i of the output mixes the original x0 + i and x0 + i + width
        j = x0 + i
        t = (i + f + 0.5) / (2 * f)
        out[:, j] = (1 - t) * a[:, j] + t * a[:, j + width]
    return Image.fromarray(out.round().clip(0, 255).astype(np.uint8), "RGBA")


def premultiplied_resize(im: Image.Image, size) -> Image.Image:
    """LANCZOS resize without dark/bright halos on transparent edges."""
    arr = np.asarray(im.convert("RGBA")).astype(np.float32) / 255.0
    rgb, a = arr[..., :3] * arr[..., 3:4], arr[..., 3:4]
    pm = Image.fromarray((np.dstack([rgb, a]) * 255).round().astype(np.uint8), "RGBA")
    pm = pm.resize(size, Image.LANCZOS)
    out = np.asarray(pm).astype(np.float32) / 255.0
    a2 = out[..., 3:4]
    with np.errstate(divide="ignore", invalid="ignore"):
        c = np.where(a2 > 1e-3, out[..., :3] / np.maximum(a2, 1e-3), 0)
    res = np.dstack([np.clip(c, 0, 1), a2])
    return Image.fromarray((res * 255).round().astype(np.uint8), "RGBA")


# --------------------------------------------------------------------------- backgrounds

def cover(im: Image.Image, size=(1080, 1920)) -> Image.Image:
    """Centre-crop to the target aspect ratio, then resize to `size` (LANCZOS, light sharpen if upscaled)."""
    im = im.convert("RGB")
    tw, th = size
    target = tw / th
    w, h = im.size
    if w / h > target:
        nw = round(h * target)
        x0 = (w - nw) // 2
        im = im.crop((x0, 0, x0 + nw, h))
    elif w / h < target:
        nh = round(w / target)
        y0 = (h - nh) // 2
        im = im.crop((0, y0, w, y0 + nh))
    upscale = tw > im.width
    im = im.resize(size, Image.LANCZOS)
    if upscale:
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    return im


# --------------------------------------------------------------------------- previews

def checker_preview(paths, out_path, cell=200):
    """Contact sheet: each sprite composited on dark walnut and on light cream, for eyeballing edges."""
    ims = [Image.open(p).convert("RGBA") for p in paths]
    cols = min(6, len(ims))
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell * 2, rows * cell), (40, 40, 40))
    for i, im in enumerate(ims):
        r, c = divmod(i, cols)
        for j, bg in enumerate([(52, 33, 22), (246, 236, 214)]):
            tile = Image.new("RGBA", (cell, cell), bg + (255,))
            s = im.copy()
            s.thumbnail((cell - 12, cell - 12), Image.LANCZOS)
            tile.alpha_composite(s, ((cell - s.width) // 2, (cell - s.height) // 2))
            sheet.paste(tile.convert("RGB"), (c * cell * 2 + j * cell, r * cell))
    sheet.save(out_path)
