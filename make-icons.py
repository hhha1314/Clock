from PIL import Image, ImageDraw, ImageFont
import os

out_dir = os.path.join('github-mobile', 'icons')
os.makedirs(out_dir, exist_ok=True)

BG = (13, 17, 23, 255)        # #0d1117
BORDER = (48, 54, 61, 255)    # #30363d
FG = (230, 237, 243, 255)     # #e6edf3

def font_paths():
    cands = [
        r'C:\Windows\Fonts\segoeuib.ttf',
        r'C:\Windows\Fonts\segoeui.ttf',
        r'C:\Windows\Fonts\arialbd.ttf',
        r'C:\Windows\Fonts\arial.ttf',
    ]
    for p in cands:
        if os.path.exists(p):
            return p
    return None

def make(size, path):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(size * 0.1875)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=BG)
    border_w = max(2, int(size * 0.015))
    d.rounded_rectangle(
        [border_w, border_w, size - 1 - border_w, size - 1 - border_w],
        radius=max(1, radius - border_w),
        outline=BORDER, width=border_w,
    )
    fp = font_paths()
    if fp:
        font = ImageFont.truetype(fp, int(size * 0.39))
    else:
        font = ImageFont.load_default()
    text = 'GH'
    bbox = d.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    d.text(((size - w) / 2 - bbox[0], (size - h) / 2 - bbox[1]), text, font=font, fill=FG)
    img.save(path)

make(192, os.path.join(out_dir, 'icon-192.png'))
make(512, os.path.join(out_dir, 'icon-512.png'))
print('icons written')
