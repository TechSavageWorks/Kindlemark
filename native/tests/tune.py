"""Mean difference over the cases whose name starts with a prefix (default: text-)."""
import json, sys
import numpy as np
from PIL import Image
d = sys.argv[1]; pre = sys.argv[2] if len(sys.argv) > 2 else 'text-'
def load(p):
    a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32); a[..., :3] *= a[..., 3:4] / 255.0; return a
a, b = load(f'{d}/chrome.png'), load(f'{d}/host.png'); j = json.load(open(f'{d}/chrome.json', encoding='utf-8')); cw, ch, pad, cols = j['cell']
diff = np.abs(a - b).max(axis=2); tot = []; 
for i, n in enumerate(j['names']):
    if n.startswith(pre):
        x, y = pad + (i % cols) * (cw + pad), pad + (i // cols) * (ch + pad); tot.append(diff[y:y + ch, x:x + cw])
t = np.concatenate([c.ravel() for c in tot]); print(f'{pre}: mean {t.mean():.3f}  >16: {(t > 16).mean() * 100:.3f}%  >64: {(t > 64).mean() * 100:.3f}%')
