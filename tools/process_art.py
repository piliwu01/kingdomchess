"""把 Codex 產生的原圖去背、裁切、縮圖成遊戲素材。

全部重裁：python tools/process_art.py
只裁指定角色（補畫後用這個，其他素材不動）：python tools/process_art.py sweeper woodox
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / 'art/raw', ROOT / 'assets'
CHARS = 'liubei guanyu zhangfei archer spear caocao huangfu chengyuanzhi dengmao bandit barcher shaman zhangbao lvbu diaochan dongzhuo wangyun dianwei jiling chengong soldier xbow sao warden caiyang zhangliao chunyu caimao dilu goose kongming xiahou zhaoyun zhanghe zhoucang xiahoujie lusu zhangzhao scholar strawboat kmboat lsboat huanggai wujiang huangzhong weiyan hanxuan guotai maid machao xuchu xiliang caobare yanyan dummy ganning sunquan wubing fazheng xiahouyuan pangde yujin guanping guanold lvmeng luxun liuold huangcy stonie menghuo zhurong manbing elephant zhaoold hande hanson sima simason sweeper woodox kongold jiangwei'.split()
LIFTS = ['lift-' + c for c in 'liubei guanyu zhangfei archer spear caocao huangfu bandit dengmao chengyuanzhi dianwei'.split()]

def save(im, name, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / f'{name}.webp', quality=88, method=4)

def key(im):
    a = np.asarray(im.convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.minimum(r, b) - g
    alpha = 1 - np.clip((m - 50) / 130, 0, 1)
    for c in (0, 2):  # 去除洋紅溢色
        a[..., c] = np.where(m > 20, np.minimum(a[..., c], g + 20), a[..., c])
    return Image.fromarray(np.dstack([a, alpha * 255]).astype('uint8'), 'RGBA')

def cells(im, cols, rows, inset=0):
    w, h = im.width / cols, im.height / rows
    for j in range(rows):
        for i in range(cols):
            yield im.crop((round(i*w)+inset, round(j*h)+inset, round((i+1)*w)-inset, round((j+1)*h)-inset))

def solid(im):
    return im.getchannel('A').point(lambda v: 255 if v > 60 else 0)

def character(name):
    """六格等高：每格保留完整畫面，記錄腳底位置，讓各姿勢站在同一點。"""
    out = []
    for i, c in enumerate(cells(key(Image.open(RAW / f'{name}.png')), 3, 2)):
        box = solid(c).getbbox()
        a = np.asarray(solid(c))[max(box[3]-40, 0):box[3]]
        xs = np.nonzero(a.any(axis=0))[0]
        out.append([round((xs.min()+xs.max())/2/c.width, 3), round(box[3]/c.height, 3), round((box[3]-box[1])/c.height, 3)])
        save(c, f'{name}{i}', 300 if out[0][2] > .6 else 440) # 原圖畫得小的，留大一點才清楚
    return name, out

def lifting(name):
    """舉物姿勢 2×2：動作線常越過格線，所以每列從中間附近的空隙切開。記錄 [錨點x, 腳底y, 高度, 手心x]。"""
    im = key(Image.open(RAW / f'{name}.png')); W = im.width; side = round(W*.62); out = []
    rows = np.asarray(solid(im)).any(axis=1); cy = min((y for y in range(W*3//10, W*7//10) if not rows[y]), key=lambda y: abs(y-W//2))
    for j, (a, b) in enumerate(((0, cy), (cy, W))):
        row = im.crop((0, a, W, b)); used = np.asarray(solid(row)).sum(axis=0); mid = range(W*38//100, W*62//100)
        cx = min(mid, key=lambda x: (used[x], abs(x-W//2)))
        for i, (l, r) in enumerate(((0, cx), (cx, W))):
            c = row.crop((l, 0, r, b-a)); c = c.crop(solid(c).getbbox()); sq = Image.new('RGBA', (side, side)); ox = (side-c.width)//2; sq.paste(c, (ox, side-c.height-10))
            m = np.asarray(solid(sq)) > 0; xs = np.nonzero(m[-50:].any(axis=0))[0]; top = np.nonzero(m[side-c.height-10:][:40].any(axis=0))[0]
            anchor = (np.nonzero(m)[1].mean() if i else (xs.min()+xs.max())/2) / side
            out.append([round(float(anchor), 3), round((side-10)/side, 3), round(c.height/side, 3), round(float(top.min()+top.max())/2/side, 3)]); save(sq, f'{name}{j*2+i}', 372)
    return name, out

def sprite(name, cols, rows, width, out='', start=0):
    for i, c in enumerate(cells(key(Image.open(RAW / f'{name}.png')), cols, rows)):
        save(c.crop(solid(c).getbbox()), f'{out or name}{start + i}', width)

def panels(name, cols, rows, width, sep=''):
    for i, c in enumerate(cells(Image.open(RAW / f'{name}.png').convert('RGB'), cols, rows, 6)):
        save(c, f'{name}{sep}{i}', width)

def cutout(name, cols, rows, width):
    """人物頭像去背：背景是純色，從邊緣往內清除，再清掉被圍住的同色空隙；邊緣還原成線條原色，不留色邊。"""
    from scipy import ndimage as nd
    for i, c in enumerate(cells(Image.open(RAW / f'{name}.png').convert('RGB'), cols, rows, 6)):
        a = np.asarray(c).astype(float); top = a[:14].reshape(-1, 3); bg = np.median(np.vstack([top, a[:len(a)//3, :8].reshape(-1, 3), a[:len(a)//3, -8:].reshape(-1, 3)]), axis=0)
        d = np.sqrt(((a - bg) ** 2).sum(-1)); lab, n = nd.label(d < 34); half = len(a) if (name, i) == ('faces1', 2) else len(a) * 55 // 100; edge = set(lab[0]) | set(lab[:half, 0]) | set(lab[:half, -1]); # 只從上半部往內清，免得吃掉下方同色的衣服
        out = np.isin(lab, [k for k in edge if k])
        cool = bg[0] < 185; lim, least, mean = (40, 14, 24) if cool else (16, 60, 7) # 藍綠底不會和人物撞色，可以清得更乾淨
        flat, n = nd.label(d < lim); size = nd.sum(d < lim, flat, range(n + 1))
        hole = np.isin(flat, [k for k in range(1, n + 1) if size[k] > least and nd.mean(d, flat, k) < mean]); out |= nd.binary_dilation(hole, iterations=2) & (d < (90 if cool else 34))
        h, w = d.shape; R, G, B = a[..., 0], a[..., 1], a[..., 2] # 兩處背景漸層殘色，單獨清掉
        if (name, i) in (('faces1', 0), ('faces1', 6), ('faces2', 0)): out |= (G > R + 40) & (B > R + 40) & (G > 175)
        if (name, i) == ('faces1', 2): out[h*55//100:, w*90//100:] |= (d < 40)[h*55//100:, w*90//100:]
        if (name, i) == ('faces1', 1): out[h*85//100:, :w*24//100] |= ((R > 150) & (G > 100) & (B < 100))[h*85//100:, :w*24//100]
        if (name, i) == ('faces1', 6): out[h*12//100:h*48//100, w*86//100:] |= ((G > R + 15) & (B > 90))[h*12//100:h*48//100, w*86//100:]
        band = nd.binary_dilation(out, iterations=3) & ~out; core = ~(out | band)
        idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True); fg = a[idx[0], idx[1]]; v = fg - bg
        t = np.clip(((a - bg) * v).sum(-1) / np.maximum((v ** 2).sum(-1), 1), 0, 1); alpha = np.where(out, 0, np.where(band, t, 1)); a[band] = fg[band]
        save(Image.fromarray(np.dstack([a, alpha * 255]).astype('uint8'), 'RGBA'), f'{name}_{i}', width)

def whole(name, width):
    save(Image.open(RAW / f'{name}.png').convert('RGB'), name, width)

# 介面圖示：每張 4×3 格，依序命名
ICONS = {
    'icons1': 'move attack end undo cancel ok left right zoomin zoomout menu wait',
    'icons2': 'one two easy hard fun quiz how bank lock medal leader boss',
    'icons3': 'sk-liubei sk-guanyu sk-zhangfei sk-archer sk-spear sk-caocao sk-huangfu sk-chengyuanzhi sk-dengmao sk-bandit sk-barcher sk-shaman',
    'icons4': 'sk-zhangbao ki ki0 arrow skip resume st-daxingshan st-qingzhou st-changshe retry home next',
    'icons5': 'lift throw grab dizzy',
    'icons6': 'taunt mad laugh wet',
    'icons7': 'oops combo',
    'icons8': 'stack topple charm bluff shoot gate sk-lvbu sk-dongzhuo sk-wangyun sk-dianwei sk-jiling sk-chengong',
    'icons9': 'sk-soldier sk-xbow st-hulao st-fengyi st-puyang st-yuanmen st-xiapi jealous lost defect flood peace',
    'icons10': 'cower doubt pass explain drum guise torch beg leap noise feint nap',
    'icons11': 'sk-sao sk-warden sk-caiyang sk-zhangliao sk-chunyu sk-dilu sk-caimao sk-goose sk-kongming sk-xiahou sk-zhaoyun sk-zhanghe',
    'icons12': 'sk-zhoucang st-zhujiu st-guoguan st-gucheng st-wuchao st-tanxi st-maolu st-bowang st-changban thunder alert sleep',
    'icons13': 'roar hoarse face arrows turn pray plead chuckle grace court shed wind',
    'icons14': 'shave sk-xiahoujie sk-lusu sk-zhangzhao sk-scholar sk-strawboat sk-huanggai sk-wujiang sk-huangzhong sk-weiyan sk-hanxuan sk-guotai',
    'icons15': 'sk-maid sk-machao sk-xuchu sk-xiliang st-dangyang st-shezhan st-caochuan st-dongfeng st-huarong st-changsha st-ganlu st-tongguan',
    'icons16': 'decoy light grip toast wail cry flag dam cover splash raft coffin',
    'icons17': 'sk-yanyan sk-dummy sk-ganning sk-sunquan sk-wubing sk-fazheng sk-xiahouyuan sk-pangde sk-yujin sk-guanping sk-guanold sk-lvmeng',
    'icons18': 'sk-luxun sk-liuold away bond st-bajun st-jiameng st-dandao st-xiaoyao st-dingjun st-shuiyan st-maicheng st-yiling',
    'icons19': 'guide pit untie dare qin sweep twist gift fuse oil heart suspect',
    'icons20': 'sk-huangcy sk-stonie sk-menghuo sk-zhurong sk-manbing sk-elephant sk-zhaoold sk-hande sk-hanson sk-sima sk-simason sk-sweeper',
    'icons21': 'sk-woodox sk-kongold sk-jiangwei tea st-bazhen st-chuqin st-qiqin st-fengming st-kongcheng st-muniu st-shangfang st-wuzhang',
    'icons22': 'star star0 wrong album class learned',
    'icons23': 'cloud victory stop',
    'cards1': 'card-fan card-grump card-stale card-peel card-order card-horn',
    'cards2': 'card-barber card-itch card-lids card-treats card-vinegar card-dope',
    'cards3': 'card-magnet card-straw card-wax card-boots card-garlic card-geese',
    'cards4': 'card-bun card-gale cardback pouch shard ticket',
}

def ui(im, name, width):
    im = im.crop(solid(im).getbbox())
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / 'ui' / f'{name}.webp', quality=90, method=4)

def icons(name):
    im = key(Image.open(RAW / f'{name}.png'))
    if name == 'icons21': # 第三排畫得偏高：照空隙重新分成三等高的列
        cut, o = (0, 320, 655, im.height), Image.new('RGBA', (im.width, 1152)); [o.paste(im.crop((0, cut[i], im.width, cut[i+1])), (0, 384*i)) for i in range(3)]; im = o
    for c, n in zip(cells(im, *((2, 1) if name == 'icons7' else (3, 1) if name == 'icons23' else (3, 2) if name == 'icons22' or name.startswith('cards') else (2, 2) if name in ('icons5', 'icons6') else (4, 3))), ICONS[name].split()):
        c = c.crop(solid(c).getbbox()); s = max(c.size); sq = Image.new('RGBA', (s, s)); sq.paste(c, ((s-c.width)//2, (s-c.height)//2)); z = 320 if n.startswith('card') or n == 'cloud' else 160
        sq.resize((z, z), Image.LANCZOS).save(OUT / 'ui' / f'{n}.webp', quality=90, method=4)
        if n == 'sk-strawboat': [sq.resize((160, 160), Image.LANCZOS).save(OUT / f'ui/sk-{k}.webp', quality=90, method=4) for k in ('kmboat', 'lsboat')]
        if n == 'charm': sq.resize((160, 160), Image.LANCZOS).save(OUT / 'ui/sk-diaochan.webp', quality=90, method=4) # 離間就是貂蟬的絕招

def frames():
    for c, n in zip(cells(key(Image.open(RAW / 'frames.png')), 2, 3), 'cream gold red teal ribbon ribbonred'.split()): ui(c, 'f-' + n, 480)
    for c, n in zip(cells(key(Image.open(RAW / 'portrait.png')), 2, 1), ('p-blue', 'p-red')): ui(c, n, 200)
    ui(key(Image.open(RAW / 'panic.png')), 'panic', 160); ui(key(Image.open(RAW / 'panel.png')), 'f-panel', 640); ui(key(Image.open(RAW / 'logo.png')), 'logo', 900)

JOBS = [(sprite, 'props', 4, 2, 260), (sprite, 'props2', 4, 2, 260, 'props', 8), (sprite, 'props3', 4, 2, 260, 'props', 16), (sprite, 'props4', 4, 2, 260, 'props', 24), (sprite, 'props5', 4, 2, 260, 'props', 32), (sprite, 'props6', 4, 2, 260, 'props', 40), (whole, 'ground6', 384), (whole, 'map1', 1536), (whole, 'map1t', 1024), (whole, 'map2', 1536), (whole, 'map2t', 1024), (whole, 'map3', 1536), (whole, 'map3t', 1024), (whole, 'map4', 1536), (whole, 'map4t', 1024), (whole, 'map5', 1536), (whole, 'map5t', 1024), (sprite, 'fx', 3, 2, 340), (sprite, 'fxt', 3, 2, 340), (sprite, 'hayhead', 1, 1, 260), (sprite, 'smash', 1, 1, 340), (sprite, 'bento', 1, 1, 220), (sprite, 'worn', 3, 1, 260), (sprite, 'tag', 2, 3, 420), (panels, 'ground', 3, 2, 384), (panels, 'story', 2, 2, 768),
        (panels, 'scenes1', 2, 2, 768, '_'), (panels, 'scenes2', 2, 2, 768, '_'), (panels, 'scenes3', 2, 2, 768, '_'), (panels, 'scenes6', 2, 2, 768, '_'), (panels, 'scenes7', 2, 2, 768, '_'), (panels, 'scenes8', 2, 2, 768, '_'), (panels, 'scenes9', 2, 2, 768, '_'), (panels, 'scenes10', 2, 2, 768, '_'), (panels, 'scenes11', 2, 2, 768, '_'), (whole, 'scene5', 1024), (cutout, 'faces12', 4, 2, 360), (cutout, 'faces13', 4, 2, 360), (cutout, 'faces10', 4, 2, 360), (cutout, 'faces11', 4, 2, 360), (cutout, 'faces7', 4, 2, 360), (cutout, 'faces8', 4, 2, 360), (cutout, 'faces9', 4, 2, 360), (cutout, 'faces5', 4, 2, 360), (cutout, 'faces6', 4, 2, 360), (cutout, 'faces3', 4, 2, 360), (cutout, 'faces4', 4, 2, 360), (cutout, 'faces1', 4, 2, 360), (cutout, 'faces2', 4, 2, 360), (whole, 'title', 1536), (whole, 'sky', 1536)]

def only(names):
    """只裁 names 這幾個角色，並把腳底位置併入 src/sprites.js。"""
    bad = [n for n in names if n not in CHARS or not (RAW / f'{n}.png').exists()]
    if bad: raise SystemExit(f'不是角色或缺原圖：{bad}')
    path = ROOT / 'src/sprites.js'; t = path.read_text(encoding='utf8'); i = t.index('= {') + 2
    feet = json.loads(t[i:t.rindex('}') + 1]); feet.update(map(character, names))
    path.write_text(t[:i] + json.dumps(feet) + ';\n', encoding='utf8', newline='\n'); print('已裁切', names)

if __name__ == '__main__':
    if sys.argv[1:]: only(sys.argv[1:]); sys.exit()
    (OUT / 'ui').mkdir(parents=True, exist_ok=True)
    exists = lambda n: (RAW / f'{n}.png').exists()
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: j[0](*j[1:]), [j for j in JOBS if exists(j[1])]))
        list(ex.map(icons, ICONS)); frames()
        feet = dict(ex.map(character, [c for c in CHARS if exists(c)])); feet.update(ex.map(lifting, [c for c in LIFTS if exists(c)]))
    (ROOT / 'src/sprites.js').write_text('(globalThis.KC = globalThis.KC || {}).feet = ' + json.dumps(feet) + ';\n', encoding='utf8')
    print('缺少', [n for n in [j[1] for j in JOBS] + CHARS + LIFTS if not exists(n)])
