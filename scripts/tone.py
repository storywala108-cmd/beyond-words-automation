"""Evens out the light and colour of a made clip.
1) Big clips are opened in pieces of 12 frames when memory is short; the first frames of each piece come out too dark
   and tinted. Their local light, contrast, tint and still areas are taken from the good frames before and after.
2) The whole clip then keeps the look of its first frame (the picture it was made from).
python tone.py in.mp4 out.mp4"""
import sys, subprocess, numpy as np, cv2
P, BAD = 12, 6
gray = lambda x: np.clip(x[..., 0] * 2.55, 0, 255).astype(np.uint8)
def borrow(x, a, b, t):
    """Fills a spoilt frame from the good frames around it, moved to where things are now; what cannot be matched stays."""
    h, w = x.shape[:2]; Y, X = np.mgrid[0:h, 0:w].astype(np.float32); num, den = 0, 1e-6
    for g, k in ((a, 1 - t), (b, t)):
        if g is None: continue
        f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(gray(x), gray(g), None)
        y = cv2.remap(g, X + f[..., 0], Y + f[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        e = cv2.GaussianBlur(np.abs(y[..., 0] - x[..., 0]), (0, 0), 5)
        q = (np.exp(-(e / 7) ** 2) * k)[..., None]; num = num + y * q; den = den + q
    keep = np.clip(den / .5, 0, 1)
    return (num / den) * keep + x * (1 - keep)
def fix(src, out):
    c = cv2.VideoCapture(src); fps = c.get(5); F = []
    while True:
        ok, f = c.read()
        if not ok: break
        F.append(cv2.cvtColor(f.astype(np.float32) / 255, cv2.COLOR_BGR2LAB))
    h, w = F[0].shape[:2]; S = (w // 8, h // 8); n = len(F)
    small = lambda x: cv2.resize(x, S, interpolation=cv2.INTER_AREA)
    up = lambda x: cv2.resize(x, (w, h), interpolation=cv2.INTER_CUBIC)
    def stat(x, k):
        g = lambda y: cv2.GaussianBlur(y, (0, 0), S[0] / k)
        m = g(small(x)); return m, np.sqrt(np.maximum(g(small(x * x)) - m * m, .25))
    spike = [F[i][..., 0].std() / F[i - 2][..., 0].std() for i in range(P, n - 1, P)]
    pulse = bool(spike) and np.median(spike) > 1.03
    if pulse:
        for s in range(P, n, P):
            a, b = s - 1, s + BAD
            A = stat(F[a], 12); B = stat(F[b], 12) if b < n else A
            for i in range(s, min(b, n)):
                t = (i - a) / (b - a); m, d = stat(F[i], 12)
                M = A[0] * (1 - t) + B[0] * t; D = A[1] * (1 - t) + B[1] * t
                F[i] = (F[i] - up(m)) * up(np.clip(D / d, .4, 1.6)) + up(M)
                F[i] = borrow(F[i], F[a], F[b] if b < n else None, t)
    low = lambda x: cv2.GaussianBlur(small(x), (0, 0), S[0] / 3)
    rl = low(F[0]); rm, rs = F[0][..., 0].mean(), F[0][..., 0].std()
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-',
                          '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
    for x in F:
        L = x[..., 0]; d = np.clip(rl[..., 1:] - low(x)[..., 1:], -5, 5)      # never strongly: a raised hand must not turn cloth blue
        x[..., 0] = np.clip((L - L.mean()) * (rs / max(L.std(), 1)) + rm, 0, 100); x[..., 1:] += up(d)
        p.stdin.write((np.clip(cv2.cvtColor(x.astype(np.float32), cv2.COLOR_LAB2BGR), 0, 1) * 255 + .5).astype(np.uint8).tobytes())
    p.stdin.close(); p.wait(); return n, 'pieces evened' if pulse else 'no pieces'
if __name__ == '__main__': print(*fix(*sys.argv[1:3]))
