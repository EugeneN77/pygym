#!/usr/bin/env python3
"""Makes every font, texture and sound the game uses: python3 tools/make_assets.py

Needs Pillow and NumPy. Results go to assets/ and are committed, so building the game
doesn't need Python.
"""
import math
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
FONT = ROOT / "tools/fonts/lilita-one-latin-400-normal.woff"
CHARS = "".join(chr(c) for c in range(32, 127)) + "×–’"


# ---------------------------------------------------------------- fonts

def make_font(name, size, outline, page):
    """Writes a bitmap font. White letters, so the game can tint them, with a dark outline."""
    font = ImageFont.truetype(str(FONT), size)
    ascent, descent = font.getmetrics()
    pad = outline + 3
    image = Image.new("RGBA", (page, page), (255, 255, 255, 0))
    lines = []
    x = y = row = 0
    for char in CHARS:
        left, top, right, bottom = font.getbbox(char, stroke_width=outline)
        w, h = max(1, right - left) + 2 * 3, max(1, bottom - top) + 2 * 3
        if x + w > page:
            x, y, row = 0, y + row, 0
        assert y + h <= page, f"{name} does not fit"
        tile = Image.new("RGBA", (w, h), (20, 24, 48, 0) if outline else (255, 255, 255, 0))
        draw = ImageDraw.Draw(tile)
        at = (3 - left, 3 - top)
        if outline:
            draw.text(at, char, font=font, fill=(20, 24, 48, 255), stroke_width=outline, stroke_fill=(20, 24, 48, 255))
        draw.text(at, char, font=font, fill=(255, 255, 255, 255))
        image.paste(tile, (x, y))
        lines.append(
            f"char id={ord(char)} x={x} y={y} width={w} height={h} xoffset={left - 3} yoffset={top - 3} "
            f"xadvance={round(font.getlength(char)) + max(0, outline // 2)} page=0 chnl=15"
        )
        x += w
        row = max(row, h)
    image.save(OUT / f"{name}.png", optimize=True)
    header = [
        f'info face="Lilita One" size={size} bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=0,0,0,0 spacing=0,0',
        f"common lineHeight={ascent + descent} base={ascent} scaleW={page} scaleH={page} pages=1 packed=0",
        f'page id=0 file="{name}.png"',
        f"chars count={len(lines)}",
    ]
    (OUT / f"{name}.fnt").write_text("\n".join(header + lines) + "\n")


# ---------------------------------------------------------------- textures

def tile_noise(size, cells, rng):
    """Smooth noise that repeats without a seam."""
    grid = rng.random((cells, cells))
    at = np.arange(size) * cells / size
    i = at.astype(int)
    f = at - i
    f = f * f * (3 - 2 * f)
    a, b = i % cells, (i + 1) % cells
    top = grid[np.ix_(a, a)] * (1 - f)[None, :] + grid[np.ix_(a, b)] * f[None, :]
    low = grid[np.ix_(b, a)] * (1 - f)[None, :] + grid[np.ix_(b, b)] * f[None, :]
    return top * (1 - f)[:, None] + low * f[:, None]


def layered(size, first, layers, rng):
    total, weight, value = 0.0, 0.0, 1.0
    for layer in range(layers):
        total = total + value * tile_noise(size, first * 2**layer, rng)
        weight += value
        value *= 0.55
    return total / weight


def make_deck():
    """Worn paving slabs in grey, tinted by the game. Repeats in both directions."""
    size, rng = 512, np.random.default_rng(3)
    shade = 0.86 + 0.16 * (layered(size, 4, 5, rng) - 0.5) + 0.05 * (rng.random((size, size)) - 0.5)
    rows = 4
    high = size // rows
    for r in range(rows):
        cuts = [0, 200, 350] if r % 2 == 0 else [90, 270, 430]
        for n, start in enumerate(cuts):
            end = cuts[(n + 1) % len(cuts)] + (size if n == len(cuts) - 1 else 0)
            xs = np.arange(start, end) % size
            shade[r * high : (r + 1) * high, xs] *= 1 + 0.07 * (rng.random() - 0.5)
            for w, dark in ((0, 0.62), (1, 0.7), (2, 0.9)):
                shade[r * high : (r + 1) * high, (start + w) % size] *= dark
            shade[r * high : (r + 1) * high, (start + 3) % size] *= 1.05
        for w, dark in ((0, 0.62), (1, 0.7), (2, 0.9)):
            shade[r * high + w, :] *= dark
        shade[r * high + 3, :] *= 1.05
    grey = (np.clip(shade, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(grey, "L").convert("RGB").save(OUT / "deck.png", optimize=True)


def make_waves():
    """Two different ripple patterns in the red and green channels."""
    size, rng = 256, np.random.default_rng(8)
    channels = []
    for first in (4, 5):
        n = layered(size, first, 4, rng)
        ridge = 1 - np.abs(n - 0.5) * 6
        channels.append(np.clip(ridge, 0, 1) ** 2 * 0.75 + n * 0.25)
    channels.append(layered(size, 3, 4, rng))
    Image.fromarray((np.clip(np.dstack(channels), 0, 1) * 255).astype(np.uint8), "RGB").save(OUT / "waves.png", optimize=True)


def make_panel():
    """A soft-edged rounded rectangle, stretched by the game for buttons and panels."""
    size, scale = 96, 4
    big = Image.new("L", (size * scale, size * scale), 0)
    ImageDraw.Draw(big).rounded_rectangle((8, 8, size * scale - 9, size * scale - 9), radius=30 * scale, fill=255)
    mask = big.resize((size, size), Image.LANCZOS)
    white = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    white.putalpha(mask)
    white.save(OUT / "panel.png", optimize=True)


def make_star():
    size, scale = 128, 4
    big = Image.new("L", (size * scale,) * 2, 0)
    c, points = size * scale / 2, []
    for i in range(10):
        r = c * (0.92 if i % 2 == 0 else 0.44)
        a = -math.pi / 2 + i * math.pi / 5
        points.append((c + r * math.cos(a), c * 1.04 + r * math.sin(a)))
    ImageDraw.Draw(big).polygon(points, fill=255)
    big = big.filter(ImageFilter.GaussianBlur(14)).point(lambda v: max(0, min(255, (v - 118) * 24)))
    white = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    white.putalpha(big.resize((size, size), Image.LANCZOS))
    white.save(OUT / "star.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make_font("numbers", 88, 7, 1024)
    make_font("text", 44, 0, 512)
    make_deck()
    make_waves()
    make_panel()
    make_star()
    print("\n".join(f"{p.stat().st_size:>8} {p.name}" for p in sorted(OUT.iterdir())))
