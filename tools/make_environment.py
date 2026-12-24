"""Packs pitch grass (ambientCG Grass001, CC0) and skies (Poly Haven, CC0) into game/assets."""
import sys
from PIL import Image, ImageEnhance
Image.MAX_IMAGE_PIXELS = None
grass, skies, out = sys.argv[1:4]
c = Image.open(f'{grass}/Grass001_1K-JPG_Color.jpg').convert('RGB'); h = Image.open(f'{grass}/Grass001_1K-JPG_Displacement.jpg').convert('L')
c.putalpha(h); c.save(f'{out}/grass.webp', quality=78, alpha_quality=70, method=6, exact=True)
Image.open(f'{grass}/Grass001_1K-JPG_NormalGL.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/grass_n.webp', quality=80, method=6)
for n, f in (('sky_day', 'kloofendal_48d_partly_cloudy_puresky'), ('sky_dusk', 'belfast_sunset_puresky')):
    im = Image.open(f'{skies}/{f}.jpg'); im.draft('RGB', (4096, 2048)); im = im.convert('RGB').resize((2048, 1024), Image.LANCZOS)
    im.crop((0, 0, 2048, 540)).save(f'{out}/{n}.webp', quality=80, method=6)
