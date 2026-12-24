"""用程式合成遊戲音效，輸出到 assets/sfx。用法：python tools/make_sfx.py   需要 numpy、scipy、ffmpeg。"""
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parent.parent / 'assets/sfx'; SR = 44100
rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def noise(d): return rng.uniform(-1, 1, int(d * SR))
def band(x, lo, hi):
    if lo and hi: return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
    return sosfilt(butter(2, lo or hi, 'high' if lo else 'low', fs=SR, output='sos'), x)
def sweep(d, f0, f1, curve=1.0):                                  # 音高滑動的正弦
    k = np.linspace(0, 1, int(d * SR)) ** curve; f = f0 * (f1 / f0) ** k; return np.sin(2 * np.pi * np.cumsum(f) / SR)
def env(d, a=0.004, tau=0.1): t = T(d); return np.minimum(1, t / a) * np.exp(-t / tau)
def swell(d, at=0.5): t = np.linspace(0, 1, int(d * SR)); return np.where(t < at, (t / at) ** 2, ((1 - t) / (1 - at)) ** 1.6)
def mix(d, *parts):
    a = np.zeros(int(d * SR))
    for at, x, g in parts: i = int(at * SR); n = min(len(x), len(a) - i); a[i:i + n] += x[:n] * g
    return a
def pluck(f, d=0.6, bright=0.5):                                  # 撥弦
    n = int(SR / f); b = band(noise(n / SR + 0.01), 0, 2000 + 7000 * bright)[:n]; b = b - b.mean(); out = np.empty(int(d * SR)); 
    for i in range(0, len(out), n): out[i:i + n] = b[:len(out) - i]; b = 0.996 * (0.5 * b + 0.5 * np.roll(b, 1))
    return out / (np.abs(out).max() + 1e-9) * np.minimum(1, (d - T(d)) / 0.03)
def reed(f, d, vib=0.0, bend=1.0):                                # 嗩吶般的簧片聲
    t = T(d); fr = f * np.linspace(bend, 1, len(t)) * (1 + vib * np.sin(2 * np.pi * 6 * t)); p = 2 * np.pi * np.cumsum(fr) / SR
    x = sum(np.sin(k * p) * g for k, g in ((1, .6), (2, .8), (3, 1), (4, .6), (5, .45), (6, .25), (8, .12))); return band(x, 300, 5000) * np.minimum(1, t / .015) * np.minimum(1, (d - t) / .04) * .35
def bell(f, d=0.7, tau=0.2): return sum(np.sin(2 * np.pi * f * r * T(d)) * g * np.exp(-T(d) / (tau / r ** .6)) for r, g in ((1, 1), (2.01, .5), (2.99, .28), (4.2, .16))) * np.minimum(1, T(d) / .002)
def gong(f, d=1.6): return sum(np.sin(2 * np.pi * f * r * T(d) * (1 + .012 * np.exp(-T(d) * 6)) + r) * g * np.exp(-T(d) * r * 1.6) for r, g in ((1, 1), (1.48, .8), (1.97, .7), (2.63, .5), (3.4, .45), (4.6, .3), (6.1, .2))) + band(noise(d), 1500, 6000) * np.exp(-T(d) * 9) * .5
def drum(f=95, d=0.5): f *= 1.45; return sweep(d, f * 1.9, f, .25) * env(d, .002, .12) + sweep(d, f * 3.6, f * 2.3, .25) * env(d, .002, .07) * .6 + band(noise(d), 200, 1800) * env(d, .001, .025)   # 平板喇叭放不出太低的聲音
def wood(f=900, d=0.12): return (np.sin(2 * np.pi * f * T(d)) + .5 * np.sin(2 * np.pi * f * 2.4 * T(d))) * env(d, .001, .022)
def bubble(f0, f1, d=.09): return sweep(d, f0, f1) * env(d, .008, .04)

S = {
    'tap': lambda: wood(1150, .08) * .8,
    'step': lambda: mix(.1, (0, band(noise(.1), 200, 1400) * env(.1, .002, .018), 1), (0, sweep(.1, 190, 110) * env(.1, .002, .025), .8)),
    'lift': lambda: mix(.4, (0, sweep(.28, 160, 520) * swell(.28, .7), .7), (0, band(noise(.2), 300, 2500) * swell(.2), .4), (.27, wood(700), .7)),
    'whoosh': lambda: band(noise(.4), 500, 3000) * swell(.4, .35) + sweep(.4, 700, 260) * swell(.4, .3) * .25,
    'slash': lambda: mix(.3, (0, band(noise(.2), 2500, 9000) * swell(.2, .3), .9), (.05, sum(np.sin(2 * np.pi * f * T(.22)) for f in (2900, 4130, 5570)) * env(.22, .001, .04), .16)),
    'arrow': lambda: mix(.4, (0, pluck(150, .16, .9), .8), (.03, band(noise(.32), 1800, 7000) * swell(.32, .2), .6), (.03, sweep(.3, 1900, 900) * swell(.3, .2), .12)),
    'thump': lambda: mix(.25, (0, sweep(.22, 260, 70, .4) * env(.22, .001, .06), 1), (0, band(noise(.1), 300, 3500) * env(.1, .001, .02), .8)),
    'crit': lambda: mix(1.0, (0, drum(70, .6), 1.1), (0, band(noise(.2), 800, 8000) * env(.2, .001, .05), .8), (.02, gong(330, .95), .28)),
    'fly': lambda: mix(1.0, (0, sweep(.62, 420, 2300, .8) * np.minimum(1, T(.62) * 30) * np.linspace(1, .25, len(T(.62))) * (1 + .3 * np.sin(2 * np.pi * 22 * T(.62))), .45), (.66, bell(2637, .34, .12), .5), (.72, bell(3520, .28, .1), .35)),
    'miss': lambda: mix(.3, (0, band(noise(.26), 900, 4500) * swell(.26, .5), .5), (0, sweep(.26, 900, 1500) * swell(.26, .5), .1)),
    'charge': lambda: mix(.7, (0, sum(sweep(.6, f, f * 2.2) for f in (220, 331, 442)) * swell(.6, .85), .28), (0, band(noise(.6), 1500, 7000) * swell(.6, .9), .25)),
    'skill': lambda: mix(1.2, (0, drum(80, .6), 1), (.0, gong(260, 1.2), .4), (.03, reed(587, .13), .8), (.16, reed(880, .4, .012), .9)),
    'fire': lambda: band(noise(.8), 80, 1800) * swell(.8, .2) * (1 + .5 * band(noise(.8), 0, 18) * 14).clip(.2, 2) + mix(.8, *[(float(rng.uniform(.05, .6)), band(noise(.03), 1500, 6000) * env(.03, .001, .006), float(rng.uniform(.3, .8))) for _ in range(14)]),
    'splash': lambda: mix(.8, (0, band(noise(.6), 400, 5000) * swell(.6, .12), .9), *[(float(rng.uniform(.12, .6)), bubble(float(f := rng.uniform(350, 800)), float(f * 1.9)), .4) for _ in range(9)]),
    'rock': lambda: mix(.7, (0, sweep(.4, 120, 45, .4) * env(.4, .002, .13), 1.2), (0, band(noise(.6), 60, 900) * env(.6, .002, .14), 1.4), *[(float(rng.uniform(.05, .4)), wood(float(rng.uniform(250, 600)), .08), .4) for _ in range(7)]),
    'crack': lambda: mix(.45, (0, band(noise(.12), 400, 4000) * env(.12, .001, .025), 1), (0, wood(330, .15), 1), (.05, wood(520), .7), (.11, wood(410), .5), (.18, band(noise(.2), 1500, 6000) * env(.2, .01, .05), .25)),
    'grass': lambda: band(noise(.35), 2000, 8000) * swell(.35, .2) * (1 + .6 * np.sin(2 * np.pi * 27 * T(.35))) * .8,
    'smash': lambda: mix(1.0, (0, drum(60, .6), 1), (0, band(noise(.9), 100, 2500) * env(.9, .002, .2), 1.2), *[(float(rng.uniform(.08, .7)), wood(float(rng.uniform(220, 900)), .1), .5) for _ in range(14)]),
    'gust': lambda: band(noise(.8), 300, 1400) * swell(.8, .45) + band(noise(.8), 1400, 4000) * swell(.8, .5) * .4,
    'heal': lambda: mix(1.0, *[(i * .07, bell(f, .6, .22), .5) for i, f in enumerate((784, 988, 1175, 1568))]),
    'good': lambda: mix(.9, (0, bell(1047, .5, .16), .6), (.1, bell(1319, .5, .16), .6), (.2, bell(1568, .7, .24), .7)),
    'bad': lambda: mix(.7, (0, reed(311, .2, .01), .7), (.2, reed(233, .45, .03, 1.12), .8)),
    'slip': lambda: mix(.6, (0, sweep(.3, 1100, 330) * swell(.3, .3), .4), (.32, drum(110, .28), .9), (.36, wood(480), .5)),
    'up': lambda: mix(.45, (0, pluck(587, .3), .7), (.09, pluck(880, .36), .8)),
    'down': lambda: mix(.45, (0, pluck(523, .3, .3), .7), (.09, pluck(392, .36, .3), .8)),
    'eat': lambda: mix(.75, *[(t, band(noise(.07), 700, 4500) * env(.07, .003, .018), 1) for t in (0, .16, .32)], (.5, bubble(220, 480, .16), .7)),
    'taunt': lambda: mix(.6, (0, reed(494, .1, 0, .9), .7), (.12, reed(494, .1, 0, .9), .7), (.24, reed(370, .32, .03, 1.15), .9)),
    'angry': lambda: mix(.7, (0, drum(75, .5), 1), (.12, drum(75, .5), 1), (.05, sweep(.5, 90, 170) * swell(.5, .7) * np.sign(np.sin(2 * np.pi * 31 * T(.5))), .3)),
    'pop': lambda: mix(.2, (0, bubble(330, 990, .1), 1), (0, wood(800, .06), .3)),
    'panic': lambda: mix(1.5, (0, gong(196, 1.5), .9), (0, drum(65, .6), .9), (.25, reed(440, .22, .04, 1.2), .5), (.5, reed(330, .5, .05, 1.2), .5)),
    'thunder': lambda: mix(2.0, (0, band(noise(.12), 800, 9000) * env(.12, .001, .03), 1), (.03, band(noise(1.9), 0, 180) * (env(1.9, .02, .5) + .6 * swell(1.9, .45)), 5)),
    'drum': lambda: mix(.9, (0, drum(82, .5), 1), (.2, drum(82, .5), .8), (.4, drum(74, .5), 1.1)),
    'roar': lambda: (lambda d: band(sum(np.sign(np.sin(2 * np.pi * np.cumsum(f * (1 + .03 * band(noise(d), 0, 40) * 8)) / SR)) for f in (np.linspace(95, 150, len(T(d))), np.linspace(143, 226, len(T(d))))), 180, 2200) * swell(d, .35) + band(noise(d), 300, 2500) * swell(d, .35) * .5)(1.0),
    'snore': lambda: mix(1.1, (0, band(np.sign(np.sin(2 * np.pi * 46 * T(.45))) + noise(.45), 90, 700) * swell(.45, .6), 1), (.55, sweep(.5, 1100, 800) * swell(.5, .3), .16)),
    'cry': lambda: mix(.9, *[(t, reed(f, .22, .05, 1.18), .6) for t, f in ((0, 740), (.27, 659), (.54, 554))]),
    'slide': lambda: band(noise(.3), 500, 2200) * swell(.3, .2) * .8,
}


def save(name):
    x = PCM[name]; n = SR // 200; x[-n:] *= np.linspace(1, 0, n); x = x / np.abs(x).max() * .8
    k = SR // 20; r = np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same').max()); x = np.tanh(x * min(1.6, .24 / r)) if r < .24 else x * (.24 / r)   # 每個音效聽起來差不多大聲
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', str(OUT / f'{name}.mp3')], input=x.astype(np.float32).tobytes(), check=True); return name, len(x) / SR


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); PCM = {k: np.nan_to_num(f()) for k, f in S.items()}
    with ThreadPoolExecutor(6) as p: print(' '.join(f'{n}:{d:.2f}' for n, d in p.map(save, S)))
