"""Compares two pictures of the same size: python tests/compare-pair.py a.png b.png [diff.png] [--tol N] [--grid 6x4]
Prints the fraction of pixels whose largest channel difference is over the tolerance, the largest difference and
the mean, for the whole picture and for each cell of a grid, and writes a picture of the differences (x4)."""
import sys
import numpy as np
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
args = [a for a in sys.argv[1:] if not a.startswith('--')]
tol = int(sys.argv[sys.argv.index('--tol') + 1]) if '--tol' in sys.argv else 16
grid = sys.argv[sys.argv.index('--grid') + 1] if '--grid' in sys.argv else '6x4'
if '--tol' in sys.argv: args.remove(str(tol))
if '--grid' in sys.argv: args.remove(grid)
gx, gy = map(int, grid.split('x'))
def load(p):
    a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32); a[..., :3] *= a[..., 3:4] / 255.0; return a
a, b = load(args[0]), load(args[1])
if a.shape != b.shape:
    print('sizes differ:', a.shape[1::-1], b.shape[1::-1]); h, w = min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1]); a, b = a[:h, :w], b[:h, :w]
d = np.abs(a - b).max(axis=2); h, w = d.shape
print(f'{w}x{h}: {(d > tol).mean() * 100:.3f}% of pixels differ by more than {tol}; largest {int(d.max())}; mean {d.mean():.3f}; over 64: {(d > 64).mean() * 100:.3f}%')
print(f'by area, percent over {tol}:')
for j in range(gy):
    print('  ' + ' '.join('%6.2f' % ((d[j * h // gy:(j + 1) * h // gy, i * w // gx:(i + 1) * w // gx] > tol).mean() * 100) for i in range(gx)))
if len(args) > 2:
    Image.fromarray(np.clip(d * 4, 0, 255).astype(np.uint8)).save(args[2])
