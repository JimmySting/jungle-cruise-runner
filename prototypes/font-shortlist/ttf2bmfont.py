"""Convert a pixel TTF to a Phaser bitmap font (BMFont XML + PNG). PROTOTYPE.

Pixel TTFs draw every glyph as squares on a grid. This finds that grid
(the GCD of all outline coordinates and advances in the ASCII range), then
samples each glyph's outline at pixel centres. No antialiasing, no hinting:
the output pixels are exactly the designer's pixels.

Usage (from the repo root; font files stay outside the repo's code dirs):
  uv run --with fonttools --with pillow -- python -I \
    prototypes/font-shortlist/ttf2bmfont.py FONT.ttf OUT_DIR NAME [UNITS_PER_PIXEL]

Writes OUT_DIR/NAME.png, OUT_DIR/NAME.xml and OUT_DIR/NAME.metrics.json.
"""

import json
import math
import sys
from functools import reduce
from pathlib import Path

from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from PIL import Image

ASCII = [chr(c) for c in range(32, 127)]
ATLAS_WIDTH = 128
PAD = 1


def units_per_pixel(glyph_set, names):
    values = []
    for name in names:
        values.append(glyph_set[name].width)
        pen = DecomposingRecordingPen(glyph_set)
        glyph_set[name].draw(pen)
        for _op, points in pen.value:
            for x, y in points:
                values += [round(x), round(y)]
    values = [abs(v) for v in values if v]
    return reduce(math.gcd, values)


def rasterize(glyph_set, name, upp):
    pen = DecomposingRecordingPen(glyph_set)
    glyph_set[name].draw(pen)
    xs = [p[0] for _op, pts in pen.value for p in pts]
    ys = [p[1] for _op, pts in pen.value for p in pts]
    if not xs:
        return None
    x0, x1 = math.floor(min(xs) / upp), math.ceil(max(xs) / upp)
    y0, y1 = math.floor(min(ys) / upp), math.ceil(max(ys) / upp)
    rows = []
    for py in range(y1 - 1, y0 - 1, -1):  # top row first
        row = []
        for px in range(x0, x1):
            probe = PointInsidePen(glyph_set, ((px + 0.5) * upp, (py + 0.5) * upp))
            glyph_set[name].draw(probe)
            row.append(probe.getResult())
        rows.append(row)
    # left = x of first column, top = y (above baseline) of the top row's top edge
    return {"left": x0, "top": y1, "rows": rows}


def main(font_path, out_dir, name, upp_override=None):
    font = TTFont(font_path)
    cmap = font.getBestCmap()
    glyph_set = font.getGlyphSet()
    missing = [c for c in ASCII if ord(c) not in cmap]
    names = {c: cmap[ord(c)] for c in ASCII if ord(c) in cmap}
    upp = int(upp_override) if upp_override else units_per_pixel(glyph_set, names.values())

    glyphs = {}
    for ch, gname in names.items():
        advance = glyph_set[gname].width / upp
        if advance != int(advance):
            raise SystemExit(f"{ch!r}: advance {advance} is off the pixel grid (upp={upp})")
        glyphs[ch] = {"advance": int(advance), "bitmap": rasterize(glyph_set, gname, upp)}

    drawn = [g["bitmap"] for g in glyphs.values() if g["bitmap"]]
    blank = [ch for ch, g in glyphs.items() if ch != " " and not g["bitmap"]]
    ascent = max(b["top"] for b in drawn)
    descent = min(b["top"] - len(b["rows"]) for b in drawn)  # <= 0
    line_height = ascent - descent + 1

    def height_of(ch):
        b = glyphs.get(ch, {}).get("bitmap")
        return b["top"] if b else None

    # Pack row by row.
    x = y = PAD
    shelf = 0
    placed = {}
    for ch, g in glyphs.items():
        b = g["bitmap"]
        w, h = (len(b["rows"][0]), len(b["rows"])) if b else (0, 0)
        if x + w + PAD > ATLAS_WIDTH:
            x, y, shelf = PAD, y + shelf + PAD, 0
        placed[ch] = (x, y, w, h)
        x += w + PAD
        shelf = max(shelf, h)
    atlas_h = 1 << (y + shelf + PAD - 1).bit_length()

    img = Image.new("RGBA", (ATLAS_WIDTH, atlas_h), (0, 0, 0, 0))
    px = img.load()
    for ch, (gx, gy, _w, _h) in placed.items():
        b = glyphs[ch]["bitmap"]
        if not b:
            continue
        for ry, row in enumerate(b["rows"]):
            for rx, on in enumerate(row):
                if on:
                    px[gx + rx, gy + ry] = (255, 255, 255, 255)

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    img.save(out / f"{name}.png")

    chars = []
    for ch, (gx, gy, w, h) in placed.items():
        b = glyphs[ch]["bitmap"]
        xoff = b["left"] if b else 0
        yoff = ascent - b["top"] if b else 0
        chars.append(
            f'    <char id="{ord(ch)}" x="{gx}" y="{gy}" width="{w}" height="{h}" '
            f'xoffset="{xoff}" yoffset="{yoff}" xadvance="{glyphs[ch]["advance"]}" page="0" chnl="15"/>'
        )
    xml = "\n".join(
        [
            '<?xml version="1.0"?>',
            "<font>",
            f'  <info face="{name}" size="{line_height}" bold="0" italic="0" smooth="0" aa="0" padding="0,0,0,0" spacing="{PAD},{PAD}"/>',
            f'  <common lineHeight="{line_height}" base="{ascent}" scaleW="{ATLAS_WIDTH}" scaleH="{atlas_h}" pages="1" packed="0"/>',
            f'  <pages><page id="0" file="{name}.png"/></pages>',
            f'  <chars count="{len(chars)}">',
            *chars,
            "  </chars>",
            "</font>",
            "",
        ]
    )
    (out / f"{name}.xml").write_text(xml)

    advances = sorted({g["advance"] for ch, g in glyphs.items()})
    metrics = {
        "name": name,
        "source": Path(font_path).name,
        "unitsPerEm": font["head"].unitsPerEm,
        "unitsPerPixel": upp,
        "missingAscii": missing,
        "blankAscii": blank,
        "capHeight": height_of("H"),
        "xHeight": height_of("x"),
        "ascenderHeight": height_of("d"),
        "descenderDepth": -min(
            (glyphs[c]["bitmap"]["top"] - len(glyphs[c]["bitmap"]["rows"]) for c in "gjpqy" if c in glyphs),
            default=0,
        ),
        "lineHeight": line_height,
        "monospace": len(advances) == 1,
        "advances": advances,
        "digitAdvance": glyphs["0"]["advance"] if "0" in glyphs else None,
        "spaceAdvance": glyphs[" "]["advance"] if " " in glyphs else None,
    }
    (out / f"{name}.metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    print(json.dumps({k: metrics[k] for k in ("name", "unitsPerPixel", "missingAscii", "blankAscii", "capHeight", "xHeight", "descenderDepth", "lineHeight", "monospace", "advances")}))


if __name__ == "__main__":
    main(*sys.argv[1:])
