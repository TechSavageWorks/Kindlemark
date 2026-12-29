"""Cuts cases out of the two conformance sheets and puts Chrome, host and the difference side by side.
usage: python crop.py <dir> <out.png> <zoom> <case> [<case> ...]"""
import json, sys
import numpy as np
from PIL import Image
d, out, zoom, names = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
j = json.load(open(f'{d}/chrome.json', encoding='utf-8')); cw, ch, pad, cols = j['cell']
A, B = Image.open(f'{d}/chrome.png').convert('RGBA'), Image.open(f'{d}/host.png').convert('RGBA')
rows = []
for n in names:
    i = j['names'].index(n); x, y = pad + (i % cols) * (cw + pad), pad + (i // cols) * (ch + pad)
    bg = Image.new('RGBA', (cw, ch), (125, 143, 166, 255))
    a, b = Image.alpha_composite(bg, A.crop((x, y, x + cw, y + ch))), Image.alpha_composite(bg, B.crop((x, y, x + cw, y + ch)))
    df = np.abs(np.asarray(a).astype(int) - np.asarray(b).astype(int))[..., :3].max(axis=2)
    dimg = Image.fromarray(np.clip(df * 4, 0, 255).astype(np.uint8)).convert('RGBA')
    row = Image.new('RGBA', (cw * 3 + 8, ch), (255, 0, 255, 255)); row.paste(a, (0, 0)); row.paste(b, (cw + 4, 0)); row.paste(dimg, (cw * 2 + 8, 0)); rows.append(row)
sheet = Image.new('RGBA', (rows[0].width, sum(r.height + 4 for r in rows)), (255, 0, 255, 255))
for k, r in enumerate(rows): sheet.paste(r, (0, k * (ch + 4)))
sheet.resize((sheet.width * zoom, sheet.height * zoom), Image.NEAREST).save(out)
