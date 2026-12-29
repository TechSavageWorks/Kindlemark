"""Compares the conformance sheets made by Chrome and by the native host, case by case.

usage: python compare.py <dir with chrome.png chrome.json host.png host.json> [--tol N]
A pixel "differs" when any premultiplied channel is more than N (default 16) apart on the 0-255 scale.
Writes diff.png (differences x8) and prints one line per case, worst first.
"""
import json, sys
import numpy as np
from PIL import Image

def load(p):
    a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)
    a[..., :3] *= a[..., 3:4] / 255.0          # premultiply, so color under zero alpha does not count
    return a

def main():
    sys.stdout.reconfigure(encoding='utf-8')
    d = sys.argv[1]
    tol = int(sys.argv[sys.argv.index('--tol') + 1]) if '--tol' in sys.argv else 16
    a, b = load(f'{d}/chrome.png'), load(f'{d}/host.png')
    ja, jb = json.load(open(f'{d}/chrome.json', encoding='utf-8')), json.load(open(f'{d}/host.json', encoding='utf-8'))
    if a.shape != b.shape or ja['names'] != jb['names']:
        print('The two sheets do not hold the same cases:', a.shape, b.shape); return 2
    cw, ch, pad, cols = ja['cell']
    diff = np.abs(a - b).max(axis=2)
    Image.fromarray(np.clip(diff * 8, 0, 255).astype(np.uint8)).save(f'{d}/diff.png')
    rows = []
    for i, name in enumerate(ja['names']):
        x, y = pad + (i % cols) * (cw + pad), pad + (i // cols) * (ch + pad)
        c = diff[y:y + ch, x:x + cw]
        rows.append((float((c > tol).mean()), float(c.max()), float(c.mean()), float((c > 2).mean()), name))
    rows.sort(reverse=True)
    print(f'{"case":44s} {"differ>%d" % tol:>10s} {"max":>5s} {"mean":>6s} {"differ>2":>9s}')
    for frac, mx, mean, any_, name in rows:
        print(f'{name[:44]:44s} {frac * 100:9.3f}% {mx:5.0f} {mean:6.2f} {any_ * 100:8.2f}%')
    allpix = np.concatenate([diff[pad + (i // cols) * (ch + pad):pad + (i // cols) * (ch + pad) + ch, pad + (i % cols) * (cw + pad):pad + (i % cols) * (cw + pad) + cw].ravel() for i in range(len(ja['names']))])
    print(f'\nall {len(rows)} cases: {float((allpix > tol).mean()) * 100:.4f}% of pixels differ by more than {tol}; largest difference {allpix.max():.0f}; mean {allpix.mean():.3f}')
    print(f'cases with any pixel over {tol}: {sum(1 for r in rows if r[0] > 0)}; cases with a pixel over 64: {sum(1 for r in rows if r[1] > 64)}')
    bad = 0
    for k in sorted(set(ja['notes']) | set(jb['notes'])):
        va, vb = ja['notes'].get(k), jb['notes'].get(k)
        if va != vb:
            bad += 1
            print(f'\nnote differs: {k}\n  chrome: {json.dumps(va, ensure_ascii=False)}\n  host:   {json.dumps(vb, ensure_ascii=False)}')
    print(f'\nnotes: {len(ja["notes"])} compared, {bad} differ')
    for side, j in (('chrome', ja), ('host', jb)):
        for e in j['errors']:
            print(f'{side} error: {e}')
    return 0

sys.exit(main())
