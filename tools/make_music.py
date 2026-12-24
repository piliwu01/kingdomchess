"""把 art/music 的原始音樂剪成無縫循環，輸出到 assets/music，並產生 src/tracks.js。
用法：python tools/make_music.py [曲名 ...]   需要 numpy、scipy、ffmpeg。"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import stft, fftconvolve

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT, TABLE = ROOT / 'art/music', ROOT / 'assets/music', ROOT / 'src/tracks.js'
SR = 44100
LEVEL = {'quiz'}                       # 音量起伏太大、要拉平的曲子
STING = {'win': 11.0, 'lose': 9.0}     # 只取結尾幾秒的短曲
WHOLE = {'chapter'}                    # 整首播一次


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def write(path, a):
    a = a * min(1.0, 0.89 / np.abs(a).max())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', str(path)], input=a.astype(np.float32).tobytes(), check=True)


def loud(a, win):
    n = int(win * SR); p = np.convolve(np.pad((a ** 2).mean(1)[::100], n // 200, mode='edge'), np.ones(n // 100) / (n // 100), 'same')[n // 200:]
    return np.interp(np.arange(len(a)), np.arange(len(p)) * 100, 10 * np.log10(p + 1e-9))


def features(a):
    f, _, z = stft(a.mean(1), SR, nperseg=4096, noverlap=4096 - 1764)  # 25 格／秒
    m = np.log1p(200 * np.abs(z)); edges = np.geomspace(60, 9000, 61); b = np.array([m[(f >= lo) & (f < max(hi, lo + 12))].mean(0) if ((f >= lo) & (f < max(hi, lo + 12))).any() else m[0] * 0 for lo, hi in zip(edges, edges[1:])]).T
    on = np.maximum(0, np.diff(b, axis=0, prepend=b[:1])); g = np.hstack([b - b.mean(0), 2.0 * (on - on.mean(0))]); return g


def find_loop(a):
    F, fps = features(a), 25; L = loud(a, 2.0)[::SR // fps]; T = min(len(F), len(L)); F, L = F[:T], L[:T]
    body = np.median(L); last = np.where(L > body - 5)[0].max() - fps          # 淡出之前
    w = 4 * fps; k = np.ones(w); E = np.sum(F ** 2, 1); best = (-9,)
    for lag in range(int(0.55 * last), last - 2 * fps):
        d = np.sum(F[:T - lag] * F[lag:], 1); n1 = np.convolve(E[:T - lag], k, 'same'); n2 = np.convolve(E[lag:], k, 'same')
        sim = np.convolve(d, k, 'same') / np.sqrt(n1 * n2 + 1e-9); s = np.arange(T - lag); ok = (s >= 2 * fps) & (s + lag <= last - fps)
        score = np.where(ok, sim - 0.02 * np.abs(L[:T - lag] - L[lag:]) + 0.12 * lag / last, -9); i = int(score.argmax())
        if score[i] > best[0]: best = (score[i], i, i + lag, sim[i])
    _, i, j, sim = best; s, e = i * SR // fps, j * SR // fps
    x = a.mean(1); h = SR // 2; r = SR // 12; t = x[s - h:s + h]; seg = x[e - h - r:e + h + r]            # 對齊到取樣點
    c = fftconvolve(seg, t[::-1], 'valid') / np.sqrt(fftconvolve(seg ** 2, np.ones(len(t)), 'valid') * np.sum(t ** 2)); e += int(c.argmax()) - r
    return s, e, float(sim), float(c.max())


def make(name):
    a = read(SRC / f'{name}.mp3')
    if name in LEVEL:
        l = loud(a, 5.0); body = l > l.max() - 25; g = np.where(body, np.clip(np.percentile(l, 40) - l, -12, 4) * 0.85, 0); g = np.convolve(np.pad(g[::100], 441, mode='edge'), np.hanning(883) / np.hanning(883).sum(), 'valid'); a = a * 10 ** (np.interp(np.arange(len(a)), np.arange(len(g)) * 100, g) / 20)[:, None]
    if name in STING or name in WHOLE:
        l = loud(a, 0.3); end = min(len(a), int(np.where(l > l.max() - 45)[0].max()) + SR // 4); st = 0
        if name in STING:  # 從倒數幾秒附近最明顯的重拍開始
            q = loud(a, 0.04)[::441]; up = np.maximum(0, q[8:] - q[:-8]); c = (end - int(STING[name] * SR)) // 441; lo = max(0, c - 150); st = (lo + int(up[lo:c + 150].argmax()) + 2) * 441
        a = a[st:end].copy(); n = SR // 100; a[:n] *= np.linspace(0, 1, n)[:, None]; n = SR // 2; a[-n:] *= np.linspace(1, 0, n)[:, None] ** 2
        write(OUT / f'{name}.mp3', a); return name, {'once': 1, 'len': round(len(a) / SR, 2)}, f'取 {st / SR:.1f}–{end / SR:.1f} 秒'
    s, e, sim, wave = find_loop(a); x = int(0.35 * SR); t = np.linspace(0, np.pi / 2, x)[:, None]; b = a[:e].copy()
    corr = max(0.0, wave); norm = 1 / np.sqrt(1 + 2 * corr * np.sin(t) * np.cos(t)); b[-x:] = (a[e - x:e] * np.cos(t) + a[s - x:s] * np.sin(t)) * norm   # 接縫交叉淡化
    tail = int(0.3 * SR); write(OUT / f'{name}.mp3', np.vstack([b, a[s:s + tail]]))   # 後面多留一截，解碼誤差也不會有空隙
    return name, {'from': round(s / SR + 0.1, 5), 'to': round(e / SR + 0.1, 5)}, f'循環 {s / SR:.1f}→{e / SR:.1f} 秒，相似 {sim:.2f}，波形 {wave:.2f}'


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True); names = sys.argv[1:] or sorted(p.stem for p in SRC.glob('*.mp3'))
    old = json.loads(TABLE.read_text(encoding='utf-8').split('=', 2)[2].rstrip().rstrip(';')) if TABLE.exists() else {}
    with ThreadPoolExecutor(5) as pool:
        for name, row, note in pool.map(make, names): old[name] = row; print(f'{name:9}{note}')
    TABLE.write_text('// 由 tools/make_music.py 產生，不要手改。from、to 是循環區段（秒）\n(globalThis.KC = globalThis.KC || {}).tracks = ' + json.dumps(old) + ';\n', encoding='utf-8', newline='\n')
