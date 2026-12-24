"""Joins the two rendered rows of spectators into game/assets/crowd.webp (8 x 2 people, neutral shirts that the shader tints)."""
import sys
from PIL import Image
a, b, out = sys.argv[1:4]
o = Image.new('RGBA', (1024, 320))
for i, f in enumerate((a, b)):
    o.paste(Image.open(f).convert('RGBA').resize((1024, 160), Image.LANCZOS), (0, i * 160))
o.save(out, quality=82, alpha_quality=85, method=6); print(o.size)
bg = Image.new('RGBA', o.size, (60, 70, 90, 255)); bg.alpha_composite(o); bg.save(a.replace('crowd0', 'crowd'))
