"""Crop, grade and compress the public-domain Appalachian photos into WebP files.
Sources are downloaded from Wikimedia Commons (see public/photos/CREDITS.md).
Usage: python3 scripts/build-photos.py /path/to/sources
One cohesive mild grade (v5): slightly calmer color, a touch of contrast and warmth, no grain.
"""
import base64, io, json, sys
import numpy as np
from PIL import Image, ImageEnhance

SRC = sys.argv[1] if len(sys.argv) > 1 else "/tmp/photos"
OUT = "public/photos"

# name -> (source, [(variant, (w,h), (cx,cy) crop center as fraction, zoom>=1, max KB)], object-position)
JOBS = {
  "hero-sunrise": ("src-hero-sunrise.jpg", [("wide", (2048, 768), (0.5, 0.30), 1.0, 200), ("tall", (800, 640), (0.68, 0.32), 1.0, 90)]),
  "card-cabin":   ("src-card-cabin.jpg",   [("card", (960, 480), (0.40, 0.50), 1.0, 100)]),
  "card-autumn":  ("src-card-autumn.jpg",  [("card", (960, 480), (0.50, 0.50), 1.0, 100)]),
  "card-meadow":  ("src-card-meadow.jpg",  [("card", (960, 480), (0.50, 0.55), 1.0, 100)]),
  "card-creek":   ("src-card-creek.jpg",   [("card", (960, 480), (0.50, 0.60), 1.0, 100)]),
  "banner-fence": ("src-banner-fence.jpg", [("wide", (2048, 512), (0.5, 0.52), 1.0, 100), ("tall", (800, 400), (0.5, 0.50), 1.0, 70)]),
  "banner-azalea":("src-banner-azalea.jpg",[("wide", (2048, 512), (0.5, 0.45), 1.0, 100), ("tall", (800, 400), (0.60, 0.45), 1.0, 70)]),
  # Coming up banner. Ken Thomas, "Rainy Blue Ridge", Deep Gap Overlook, Blue Ridge Parkway, public domain.
  # https://commons.wikimedia.org/wiki/File:Rainy_Blue_Ridge-27527.jpg
  "banner-ridges":("src-banner-ridges.jpg",[("wide", (2048, 512), (0.50, 0.45), 1.0, 100), ("tall", (800, 400), (0.50, 0.48), 1.0, 70)]),
  # Household card option. Pexels License: Mark Stebnicki, "Farm Buildings in Rural Countryside", NC, https://www.pexels.com/photo/farm-buildings-in-rural-countryside-2708223/
  "card-barn":    ("src-card-barn.jpg",    [("card", (960, 480), (0.48, 0.52), 1.0, 100)]),
  # Household card option. Public domain: Yinan Chen via goodfreephotos.com, "Pennsylvania elk scenic trail, fields and hills".
  # https://commons.wikimedia.org/wiki/File:Gfp-pennsylvania-elk-scenic-trail-fields-and-hills.jpg
  "card-elk":     ("src-card-elk.jpg",     [("card", (960, 480), (0.50, 0.62), 1.0, 100)]),
  "hero-elk":     ("src-card-elk.jpg",     [("wide", (2048, 768), (0.50, 0.62), 1.0, 200), ("tall", (800, 640), (0.62, 0.62), 1.0, 90)]),
  "hero-barn":    ("src-card-barn.jpg",    [("wide", (2048, 768), (0.50, 0.58), 1.0, 200), ("tall", (800, 640), (0.42, 0.58), 1.05, 90)]),
}

SHADOW = np.array([38, 38, 32], dtype=np.float32)      # charcoal-olive
MID = np.array([168, 112, 74], dtype=np.float32)       # warm rust-taupe
HIGH = np.array([244, 235, 212], dtype=np.float32)     # cream

def grade(im):
    """v5: mild, even grade. Slightly calmer color, a touch of contrast and warmth. No grain."""
    im = ImageEnhance.Color(im).enhance(0.9)
    im = ImageEnhance.Contrast(im).enhance(1.04)
    a = np.asarray(im, dtype=np.float32) * np.array([1.02, 1.0, 0.97], dtype=np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def crop(im, size, center, zoom):
    W, H = im.size
    tw, th = size
    ratio = tw / th
    cw = W / zoom
    ch = cw / ratio
    if ch > H:
        ch = H / zoom if zoom > 1 else H
        cw = ch * ratio
    cx = min(max(center[0] * W, cw / 2), W - cw / 2)
    cy = min(max(center[1] * H, ch / 2), H - ch / 2)
    box = (int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2))
    return im.crop(box).resize(size, Image.LANCZOS)

def save_webp(im, path, max_kb):
    for q in (80, 74, 68, 62, 56, 50, 44, 38):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=q, method=6)
        if len(buf.getvalue()) <= max_kb * 1024:
            break
    open(path, "wb").write(buf.getvalue())
    return q, len(buf.getvalue())

import os
ONLY = [s for s in os.environ.get("ONLY", "").split(",") if s]
meta = json.load(open("lib/photos.json")) if (ONLY and os.path.exists("lib/photos.json")) else {}
for slug, (src, variants) in JOBS.items():
    if ONLY and slug not in ONLY:
        continue
    im = Image.open(f"{SRC}/{src}").convert("RGB")
    meta[slug] = {}
    for name, size, center, zoom, kb in variants:
        out = crop(im, size, center, zoom)
        out = grade(out)
        path = f"{OUT}/{slug}-{name}.webp"
        q, n = save_webp(out, path, kb)
        tiny = out.copy(); tiny.thumbnail((24, 24))
        buf = io.BytesIO(); tiny.save(buf, "WEBP", quality=40)
        meta[slug][name] = {"w": size[0], "h": size[1], "blur": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()}
        print(slug, name, size, f"q{q}", f"{n//1024} KB")
json.dump(meta, open("lib/photos.json", "w"), indent=1)
