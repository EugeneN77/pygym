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


def make_icon(name, draw_on):
    """A white 128-pixel picture. [draw_on] draws at four times that size, 255 for solid and 0 for gaps."""
    big = Image.new("L", (512, 512), 0)
    draw_on(ImageDraw.Draw(big))
    white = Image.new("RGBA", (128, 128), (255, 255, 255, 0))
    white.putalpha(big.resize((128, 128), Image.LANCZOS))
    white.save(OUT / f"{name}.png", optimize=True)


def gear(draw):
    for i in range(8):
        a = i * math.pi / 4
        points = [(-46, 150), (46, 150), (34, 236), (-34, 236)]
        draw.polygon([(256 + x * math.cos(a) - y * math.sin(a), 256 + x * math.sin(a) + y * math.cos(a)) for x, y in points], fill=255)
    draw.ellipse((86, 86, 426, 426), fill=255)
    draw.ellipse((186, 186, 326, 326), fill=0)


def lock(draw):
    draw.rounded_rectangle((146, 60, 366, 330), radius=110, fill=255)
    draw.rounded_rectangle((200, 114, 312, 330), radius=56, fill=0)
    draw.rounded_rectangle((96, 226, 416, 460), radius=48, fill=255)
    draw.ellipse((226, 296, 286, 356), fill=0)
    draw.rounded_rectangle((242, 330, 270, 404), radius=12, fill=0)


def hand(draw):
    draw.rounded_rectangle((206, 30, 282, 330), radius=38, fill=255)
    for i, top in enumerate((190, 206, 232)):
        draw.rounded_rectangle((270 + 54 * i, top, 332 + 54 * i, 360), radius=31, fill=255)
    draw.polygon([(206, 280), (440, 290), (436, 400), (392, 490), (238, 490), (110, 330), (104, 290), (132, 262), (166, 272), (206, 318)], fill=255)


# ---------------------------------------------------------------- sounds

RATE = 44100
NOISE = np.random.default_rng(11)


def seconds(length):
    return np.arange(int(RATE * length)) / RATE


def tone(length, start, end=None, shape="sine", bend=1.0):
    """A note that slides from one pitch to another."""
    t = seconds(length)
    along = (t / length) ** bend
    pitch = start * ((end or start) / start) ** along
    phase = np.cumsum(pitch) / RATE
    if shape == "sine":
        return np.sin(2 * np.pi * phase)
    if shape == "triangle":
        return 2 * np.abs(2 * (phase % 1) - 1) - 1
    # A square wave softened by leaving out the harshest overtones.
    return sum(np.sin(2 * np.pi * phase * n) / n for n in (1, 3, 5, 7)) * 0.9


def noise(length, low, high):
    """Noise that only has pitches between low and high."""
    n = int(RATE * length)
    spectrum = np.fft.rfft(NOISE.standard_normal(n))
    pitch = np.fft.rfftfreq(n, 1 / RATE)
    spectrum *= 1 / (1 + (pitch / high) ** 4) * (1 - 1 / (1 + (pitch / max(low, 1)) ** 4))
    out = np.fft.irfft(spectrum, n)
    return out / np.abs(out).max()


def fade(sound, attack=0.003, power=2.0):
    n = len(sound)
    shape = (1 - np.arange(n) / n) ** power
    a = max(1, int(RATE * attack))
    shape[:a] *= np.arange(a) / a
    return sound * shape


def mix(*parts):
    """Adds sounds together. Each part is (start time, loudness, sound)."""
    out = np.zeros(max(int(RATE * at) + len(sound) for at, _, sound in parts))
    for at, loud, sound in parts:
        i = int(RATE * at)
        out[i : i + len(sound)] += loud * sound
    return out


def tune(notes, step, length, shape="triangle"):
    return mix(*[(i * step, 1.0, fade(tone(length, 440 * 2 ** (n / 12), shape=shape), 0.005, 1.6)) for i, n in enumerate(notes)])


def save_sound(name, sound, peak=0.85):
    sound = sound / np.abs(sound).max() * peak
    end = min(len(sound), 400)
    sound[-end:] *= np.linspace(1, 0, end)
    with wave.open(str(OUT / "sound" / f"{name}.wav"), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((sound * 32767).astype("<i2").tobytes())


def make_sounds():
    (OUT / "sound").mkdir(exist_ok=True)
    save_sound("shot", mix((0, 1.0, fade(noise(0.13, 300, 3800), 0.001, 4)), (0, 0.9, fade(tone(0.11, 340, 90), 0.001, 2.5))))
    save_sound("mech", mix((0, 1.0, fade(noise(0.2, 120, 2200), 0.001, 3)), (0, 1.2, fade(tone(0.2, 210, 48), 0.001, 2)), (0.05, 0.6, fade(noise(0.13, 200, 3000), 0.001, 3))))
    save_sound("gate", mix((0, 0.8, fade(tone(0.16, 880, 1320), 0.004, 2.5)), (0, 0.35, fade(tone(0.16, 1760, 2640), 0.004, 3))))
    save_sound("gate_on", tune([0, 7, 12], 0.06, 0.22, "sine"))
    save_sound("gate_off", fade(tone(0.32, 420, 150, "square"), 0.006, 1.5))
    save_sound("splat", mix((0, 1.0, fade(noise(0.14, 150, 1500), 0.001, 3)), (0, 0.8, fade(tone(0.12, 260, 80), 0.001, 2))))
    save_sound("hurt", mix((0, 1.0, fade(tone(0.2, 320, 130, "square"), 0.002, 2)), (0, 0.5, fade(noise(0.1, 200, 1800), 0.001, 3))))
    save_sound("card", mix((0, 1.0, fade(tone(0.05, 660), 0.002, 1)), (0.045, 1.0, fade(tone(0.14, 990), 0.002, 2.4))))
    save_sound("bonus", tune([3, 7, 10, 15, 19], 0.055, 0.3))
    save_sound("minus", mix((0, 1.0, fade(tone(0.14, 300, 240, "square"), 0.003, 1.2)), (0.13, 1.0, fade(tone(0.24, 200, 130, "square"), 0.003, 1.6))))
    crack = [(0.004 * i + 0.03 * NOISE.random(), 0.5, fade(tone(0.05, 2200 + 2600 * NOISE.random()), 0.001, 4)) for i in range(5)]
    save_sound("ice", mix((0, 0.8, fade(noise(0.08, 2200, 9000), 0.001, 4)), *crack))
    shards = [(0.02 + 0.5 * NOISE.random() ** 1.6, 0.35, fade(tone(0.12, 1500 + 3800 * NOISE.random()), 0.001, 3)) for _ in range(34)]
    save_sound("ice_break", mix((0, 1.4, fade(noise(0.55, 500, 9000), 0.001, 3)), (0, 1.2, fade(tone(0.35, 160, 45), 0.001, 2)), *shards))
    save_sound("boss_hit", mix((0, 1.0, fade(tone(0.12, 190, 90, "square"), 0.001, 2.5)), (0, 0.6, fade(noise(0.08, 400, 3000), 0.001, 4))))
    save_sound("boss_swing", mix((0, 1.5, fade(tone(0.55, 95, 32), 0.002, 1.8)), (0, 1.0, fade(noise(0.4, 40, 700), 0.002, 2.4)), (0, 0.4, fade(noise(0.12, 400, 4000), 0.001, 3))))
    booms = [(0.13 * i, 1.0 - 0.1 * i, fade(noise(0.6, 40, 1300 - 180 * i), 0.002, 2.6)) for i in range(5)]
    save_sound("boss_die", mix((0, 1.0, fade(tone(1.0, 240, 34, "square"), 0.004, 1.4)), *booms))
    save_sound("win", mix((0, 1.0, tune([3, 3, 3, 7, 10], 0.13, 0.3)), (0.62, 0.8, fade(mix(*[(0, 1.0, tone(0.9, 440 * 2 ** (n / 12), shape="triangle")) for n in (3, 7, 10, 15)]), 0.01, 1.6))))
    save_sound("lose", mix((0, 1.0, tune([3, 2, 1], 0.24, 0.3)), (0.72, 1.0, fade(tone(0.9, 440 * 2 ** (0 / 12), 440 * 2 ** (-3 / 12), "triangle"), 0.01, 1.4))))
    save_sound("click", mix((0, 1.0, fade(tone(0.06, 720, 520), 0.002, 2.5)), (0, 0.3, fade(noise(0.02, 1500, 6000), 0.001, 3))))


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    make_font("numbers", 88, 7, 1024)
    make_font("text", 60, 0, 1024)
    make_deck()
    make_waves()
    make_panel()
    make_star()
    make_icon("gear", gear)
    make_icon("lock", lock)
    make_icon("hand", hand)
    make_sounds()
    print("\n".join(f"{p.stat().st_size:>8} {p.relative_to(OUT)}" for p in sorted(OUT.rglob("*.*"))))
