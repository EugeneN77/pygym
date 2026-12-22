#!/usr/bin/env python3
"""Makes the app icon and store pictures from the models drawn by `./gradlew :desktop:artwork`.

Run `python3 tools/make_store_art.py`. Needs Pillow and NumPy.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "build/artwork"
RES = ROOT / "android/src/main/res"
STORE = ROOT / "store"
FONT = str(ROOT / "tools/fonts/lilita-one-latin-400-normal.woff")
NAVY = (20, 24, 48, 255)


def glow(width, height, centre, inner, outer):
    """A soft round gradient."""
    y, x = np.mgrid[0:height, 0:width]
    d = np.clip(np.hypot((x - centre[0]) / width, (y - centre[1]) / height) * 1.35, 0, 1)[..., None]
    return Image.fromarray((np.array(inner) * (1 - d) + np.array(outer) * d).astype(np.uint8), "RGB").convert("RGBA")


def trimmed(name):
    art = Image.open(ART / f"{name}.png").convert("RGBA")
    return art.crop(art.getbbox())


def fit(art, width=None, height=None):
    scale = width / art.width if width else height / art.height
    return art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)


def outlined(art, thick):
    """Adds a dark edge all the way round, like the numbers in the game have."""
    big = Image.new("RGBA", (art.width + 4 * thick, art.height + 4 * thick), (0, 0, 0, 0))
    big.paste(art, (2 * thick, 2 * thick), art)
    edge = big.getchannel("A").filter(ImageFilter.GaussianBlur(thick * 0.7)).point(lambda v: min(255, v * 9))
    out = Image.new("RGBA", big.size, NAVY[:3] + (0,))
    out.putalpha(edge)
    out.alpha_composite(big)
    return out


def gate(width, height, label):
    """A lit gate, as in the game."""
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(out)
    edge = round(height * 0.08)
    draw.rounded_rectangle((0, 0, width - 1, height - 1), edge, fill=(140, 237, 255, 255))
    for y in range(edge, height - edge):
        t = 1 - y / height
        draw.line((edge, y, width - edge - 1, y), fill=(round(18 + 43 * t), round(69 + 89 * t), round(219 + 36 * t), 255))
    font = ImageFont.truetype(FONT, round(height * 0.82))
    draw.text((width / 2, height * 0.49), label, font=font, anchor="mm", fill="white", stroke_width=round(height * 0.05), stroke_fill=NAVY)
    return out


def icon_layers(size):
    """Background and foreground. Phones cut different shapes, and only the middle two thirds are always visible."""
    back = glow(size, size, (size * 0.5, size * 0.42), (96, 190, 255), (22, 70, 170))
    boss = trimmed("boss")
    head = boss.crop((round(boss.width * 0.06), 0, boss.width, round(boss.height * 0.62)))
    head = outlined(fit(head, width=round(size * 0.81)), max(1, size // 110))
    front = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    # Both sides run past the visible part, so no cut edge shows.
    front.alpha_composite(head, (round(size * 0.117), round(size * 0.21)))
    # The bust runs out of the picture at the bottom.
    front.paste((0, 0, 0, 0), (0, round(size * 0.21) + head.height - 3 * max(1, size // 110), size, size))
    return back, front


def make_icons():
    back, front = icon_layers(1296)
    # The bust must reach the bottom edge of every shape.
    box = front.getbbox()
    lift = 1296 - box[3]
    if lift > 0:
        body = front.crop((box[0], box[3] - 8, box[2], box[3] - 6)).resize((box[2] - box[0], lift + 8))
        front.paste(body, (box[0], box[3] - 8))
    shape = Image.new("RGBA", front.size, (255, 255, 255, 0))
    grey = np.array(front.convert("LA")).astype(float)
    shape.putalpha(Image.fromarray((grey[..., 1] * (0.35 + 0.65 * np.clip(grey[..., 0] / 170, 0, 1))).astype(np.uint8), "L"))
    whole = Image.alpha_composite(back, front)
    for density, scale in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
        folder = RES / f"mipmap-{density}"
        folder.mkdir(parents=True, exist_ok=True)
        full = round(108 * scale)
        back.convert("RGB").resize((full, full), Image.LANCZOS).save(folder / "ic_launcher_background.webp", quality=92)
        front.resize((full, full), Image.LANCZOS).save(folder / "ic_launcher_foreground.webp", quality=92)
        shape.resize((full, full), Image.LANCZOS).save(folder / "ic_launcher_monochrome.webp", quality=92)
        # Android 7 has no adaptive icons and shows this one as it is.
        small, big = round(48 * scale), 768
        old = whole.crop((216, 216, 1080, 1080)).resize((big, big), Image.LANCZOS)
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle((32, 32, big - 33, big - 33), radius=150, fill=255)
        old.putalpha(mask)
        old.resize((small, small), Image.LANCZOS).save(folder / "ic_launcher.webp", quality=92)
    STORE.mkdir(exist_ok=True)
    whole.crop((216, 216, 1080, 1080)).convert("RGB").resize((512, 512), Image.LANCZOS).save(STORE / "icon-512.png", optimize=True)


def make_feature():
    """The wide picture at the top of a Play listing."""
    w, h = 1024 * 2, 500 * 2
    out = glow(w, h, (w * 0.5, h * 0.2), (120, 205, 255), (20, 62, 150))
    draw = ImageDraw.Draw(out)
    draw.polygon([(w * 0.3, h * 0.42), (w * 0.7, h * 0.42), (w * 1.02, h), (-w * 0.02, h)], fill=(168, 156, 164, 255))
    draw.polygon([(w * 0.29, h * 0.42), (w * 0.3, h * 0.42), (-w * 0.02, h), (-w * 0.08, h)], fill=(235, 226, 214, 255))
    draw.polygon([(w * 0.7, h * 0.42), (w * 0.71, h * 0.42), (w * 1.08, h), (w * 1.02, h)], fill=(235, 226, 214, 255))
    banner = gate(720, 200, "x100")
    out.alpha_composite(banner, ((w - 720) // 2 - 60, 400))
    boss = outlined(fit(trimmed("boss-full"), height=850), 5)
    out.alpha_composite(boss, (w - boss.width - 20, 115))
    mech = outlined(fit(trimmed("mech"), height=520), 5)
    out.alpha_composite(mech, (30, 330))
    squad = outlined(fit(trimmed("soldiers"), width=900), 5)
    out.alpha_composite(squad, (420, h - squad.height - 10))
    font = ImageFont.truetype(FONT, 215)
    draw.text((w * 0.385, 180), "BRIDGEHOLD", font=font, anchor="mm", fill="white", stroke_width=18, stroke_fill=NAVY)
    out.convert("RGB").resize((1024, 500), Image.LANCZOS).save(STORE / "feature-1024x500.png", optimize=True)


if __name__ == "__main__":
    make_icons()
    make_feature()
