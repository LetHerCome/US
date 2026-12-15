#!/usr/bin/env python3
"""The US app icon from 14/12/2026 (founder): the new logo, white U and S with the
star on a pink-violet gradient, in every place that shows the usual icon.

From the two APPROVED layers on the 1254 px adaptive canvas (108 dp, the visible
72 dp in the middle, as the reward icons):
  assets/source/brand/app-icon/us-launcher-background-v3.png
  assets/source/brand/app-icon/us-launcher-symbol-v3.png
it writes
- Android: the adaptive layers of the launcher (us_launcher_bg_us / fg_us, 432 px
  like the reward icons; the letters at 92% so that round launchers do not cut
  the star), the old-style launcher bitmaps (rounded and round) and the splash
  icon (since the evening of 14/12 only the white letters, no tile: the opening
  starts from them and the colour grows out of them);
- web: icon-512, icon-192, apple-touch-icon, favicon-32 and favicon.svg;
- the site logo and the «US» tile of the app icon collection.
The reward icons (Notte, Oro, Neon) and the lunetta are not touched. The iPhone
icon is made by scripts/build-ios-brand-assets.py from the same two layers.

Requires Pillow. Writes assets/source/brand/app-icon/app-icon-v3-manifest.json;
the tests check the committed files against it.
"""
import base64
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
APP_ICON = 'assets/source/brand/app-icon'
BACKGROUND = f'{APP_ICON}/us-launcher-background-v3.png'
SYMBOL = f'{APP_ICON}/us-launcher-symbol-v3.png'
MANIFEST = f'{APP_ICON}/app-icon-v3-manifest.json'
RES = 'android/app/src/main/res'
SIZE, INSET = 1254, 209          # 108 dp and the 18 dp around the visible 72 dp
ANDROID_FIT = 0.92               # round launchers: the star stays inside the circle
CORNER = 0.2237                  # the corner of an iPhone icon, as a share of its side
SPLASH_BOX, SPLASH_ICON = 768, 384  # Android 12+: the icon inside the 2/3 circle

ASSETS = json.loads((ROOT / 'assets' / 'ASSET_MANIFEST.json').read_text(encoding='utf-8'))


def sha256(relative):
    return hashlib.sha256((ROOT / relative).read_bytes()).hexdigest()


def approved(relative):
    entry = next((a for a in ASSETS['assets'] if a['path'] == relative), None)
    if not entry or entry['status'] != 'APPROVED' or entry.get('immutable') is not True:
        raise SystemExit(f'Approved source missing from manifest: {relative}')
    if sha256(relative) != entry['sha256']:
        raise SystemExit(f'Approved source hash mismatch: {relative}')
    with Image.open(ROOT / relative) as source:
        image = source.convert('RGBA')
    if image.size != (SIZE, SIZE):
        raise SystemExit(f'Layer is not {SIZE} px: {relative}')
    return image


BG = approved(BACKGROUND)
FG = approved(SYMBOL)


def symbol(fit):
    if fit == 1:
        return FG
    side = round(SIZE * fit)
    layer = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    layer.alpha_composite(FG.resize((side, side), Image.LANCZOS), ((SIZE - side) // 2, (SIZE - side) // 2))
    return layer


def visible(size, fit=1):
    canvas = BG.copy()
    canvas.alpha_composite(symbol(fit))
    return canvas.crop((INSET, INSET, SIZE - INSET, SIZE - INSET)).resize((size, size), Image.LANCZOS)


def letters(size):
    # The white U and S with the star alone, framed like the visible icon (no gradient tile).
    return FG.crop((INSET, INSET, SIZE - INSET, SIZE - INSET)).resize((size, size), Image.LANCZOS)


def shaped(size, shape, fit=1):
    big = size * 4
    mask = Image.new('L', (big, big), 0)
    draw = ImageDraw.Draw(mask)
    if shape == 'circle':
        draw.ellipse((0, 0, big - 1, big - 1), fill=255)
    else:
        draw.rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * CORNER), fill=255)
    icon = visible(size, fit)
    icon.putalpha(mask.resize((size, size), Image.LANCZOS))
    return icon


derivatives = []


def save(image, relative, operation, **options):
    target = ROOT / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    fmt = 'WEBP' if relative.endswith('.webp') else 'PNG'
    if fmt == 'PNG':
        options.setdefault('optimize', True)
    image.save(target, format=fmt, **options)
    derivatives.append({'path': relative, 'sha256': sha256(relative), 'operation': operation})


def png_bytes(image):
    buffer = io.BytesIO()
    image.save(buffer, format='PNG', optimize=True)
    return buffer.getvalue()


def main():
    # Android: the adaptive layers of the launcher, as the reward icons.
    save(BG.convert('RGB').resize((432, 432), Image.LANCZOS), f'{RES}/drawable-nodpi/us_launcher_bg_us.webp',
         'RESIZE_432_WEBP_Q90', quality=90, method=6)
    save(symbol(ANDROID_FIT).resize((432, 432), Image.LANCZOS), f'{RES}/drawable-nodpi/us_launcher_fg_us.webp',
         'FIT_92_RESIZE_432_WEBP_Q90', quality=90, method=6)
    # Android before 8: the launcher shows the bitmap as it is.
    for density, size in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
        save(shaped(size, 'rounded'), f'{RES}/mipmap-{density}/ic_launcher.png', 'VISIBLE_ROUNDED')
        save(shaped(size, 'circle', ANDROID_FIT), f'{RES}/mipmap-{density}/ic_launcher_round.png', 'VISIBLE_FIT_92_CIRCLE')
    # Splash (Android 8+ and, copied, the iPhone launch screen): the white letters alone in the
    # middle (founder, 14/12/2026: «non deve entrare proprio l'icona»), where the opening of the
    # app (index.html) starts: same letters, same place, then the colour grows out of them.
    splash = Image.new('RGBA', (SPLASH_BOX, SPLASH_BOX), (0, 0, 0, 0))
    offset = (SPLASH_BOX - SPLASH_ICON) // 2
    splash.alpha_composite(letters(SPLASH_ICON), (offset, offset))
    save(splash, f'{RES}/drawable-nodpi/us_splash_symbol.png', 'LETTERS_384_IN_768_TRANSPARENT')
    save(letters(336), 'assets/derived/brand/us-launch-letters-v3.png', 'LETTERS_336_TRANSPARENT')

    # Web (the opening animation of the app uses us-launch-letters-v3, above).
    save(shaped(512, 'rounded'), 'icon-512.png', 'VISIBLE_ROUNDED')
    save(shaped(192, 'rounded'), 'icon-192.png', 'VISIBLE_ROUNDED')
    save(visible(180).convert('RGB'), 'apple-touch-icon.png', 'VISIBLE_OPAQUE')  # iOS rounds it itself
    save(shaped(32, 'rounded'), 'favicon-32.png', 'VISIBLE_ROUNDED')
    favicon = base64.b64encode(png_bytes(shaped(64, 'rounded'))).decode('ascii')
    (ROOT / 'favicon.svg').write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n'
        f'  <image width="64" height="64" href="data:image/png;base64,{favicon}"/>\n'
        '</svg>\n', encoding='utf-8', newline='\n')
    derivatives.append({'path': 'favicon.svg', 'sha256': sha256('favicon.svg'), 'operation': 'VISIBLE_ROUNDED_64_PNG_IN_SVG'})

    # The site logo and the «US» tile of the app icon collection.
    save(shaped(256, 'rounded'), 'assets/derived/brand/us-app-icon-v3-256.png', 'VISIBLE_ROUNDED')
    save(shaped(160, 'rounded'), 'assets/derived/rewards/us-app-icon-us-v2.webp', 'VISIBLE_ROUNDED_WEBP_Q90',
         quality=90, method=6)

    manifest = {
        'schemaVersion': 1,
        'generator': 'scripts/build-app-icon-v3.py',
        'sources': {BACKGROUND: sha256(BACKGROUND), SYMBOL: sha256(SYMBOL)},
        'derivatives': sorted(derivatives, key=lambda d: d['path']),
    }
    (ROOT / MANIFEST).write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(derivatives)} app icon derivatives written')


if __name__ == '__main__':
    main()
