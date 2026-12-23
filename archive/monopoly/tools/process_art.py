"""把 Codex 產生的原圖去背、裁切、縮圖成遊戲素材。用法：python tools/process_art.py"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / 'art/raw', ROOT / 'assets'

def save(im, name, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / f'{name}.webp', quality=86, method=4)

def key(im):
    a = np.asarray(im.convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.minimum(r, b) - g
    alpha = 1 - np.clip((m - 50) / 130, 0, 1)
    edge = (m > 20)
    for c in (0, 2):  # 去除洋紅溢色
        a[..., c] = np.where(edge, np.minimum(a[..., c], g + 20), a[..., c])
    return Image.fromarray(np.dstack([a, alpha * 255]).astype('uint8'), 'RGBA')

def cells(im, cols, rows, inset=0):
    w, h = im.width / cols, im.height / rows
    for j in range(rows):
        for i in range(cols):
            yield im.crop((round(i*w)+inset, round(j*h)+inset, round((i+1)*w)-inset, round((j+1)*h)-inset))

def sprite(name, cols, rows, width):
    for i, c in enumerate(cells(key(Image.open(RAW / f'{name}.png')), cols, rows)):
        box = c.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
        save(c.crop(box), f'{name}{i}', width)

def panels(name, cols, rows, width):
    for i, c in enumerate(cells(Image.open(RAW / f'{name}.png').convert('RGB'), cols, rows, 5)):
        save(c, f'{name}{i}', width)

def whole(name, width):
    save(Image.open(RAW / f'{name}.png').convert('RGB'), name, width)

JOBS = [(sprite, 'cities', 3, 2, 380), (sprite, 'specials', 3, 2, 380), (sprite, 'tokens', 4, 1, 260), (sprite, 'scenery', 3, 2, 340),
        (panels, 'ground', 3, 2, 320), (panels, 'cards', 3, 2, 420), (panels, 'scenes', 2, 2, 760),
        *[(panels, f, 3, 1, 360) for f in ('shu', 'wei', 'wu', 'jin')], (whole, 'title', 1536), (whole, 'centre', 900), (whole, 'table', 1400)]

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    ready = [j for j in JOBS if (RAW / f'{j[1]}.png').exists()]
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: j[0](*j[1:]), ready))
    print('完成', [j[1] for j in ready], '缺少', [j[1] for j in JOBS if j not in ready])
