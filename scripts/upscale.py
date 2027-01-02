"""Sharper moving clip: every frame through Real-ESRGAN general x4v3 (BSD-3, CPU), then 1920x1080.
python -I upscale.py in.mp4 out.mp4 [limit seconds]     part of the sharpened picture is mixed with the plain one, so skin stays soft"""
import sys, os, time, subprocess, urllib.request, cv2, numpy as np, torch
from torch import nn
src, out = sys.argv[1:3]; lim = float(sys.argv[3]) if len(sys.argv) > 3 else 1e9; T0 = time.time(); torch.set_num_threads(os.cpu_count() or 4)
M = os.path.expanduser('~/.cache/realesr-general-x4v3.pth')
if not os.path.exists(M):
    os.makedirs(os.path.dirname(M), exist_ok=True); urllib.request.urlretrieve('https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth', M)
class Net(nn.Module):
    def __init__(s):
        super().__init__(); L = [nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)]
        for _ in range(32): L += [nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64)]
        s.body = nn.ModuleList(L + [nn.Conv2d(64, 48, 3, 1, 1)]); s.up = nn.PixelShuffle(4)
    def forward(s, x):
        o = x
        for l in s.body: o = l(o)
        return s.up(o) + nn.functional.interpolate(x, scale_factor=4, mode='nearest')
net = Net(); net.load_state_dict(torch.load(M, map_location='cpu', weights_only=True)['params']); net.eval().to(memory_format=torch.channels_last)
c = cv2.VideoCapture(src); fps = c.get(5) or 24; W, H = 1920, 1080; n = 0; plain = False
p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', out], stdin=subprocess.PIPE)
def fit(a):
    h, w = a.shape[:2]; k = max(W / w, H / h); a = cv2.resize(a, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); y, x = (a.shape[0] - H) // 2, (a.shape[1] - W) // 2; return a[y:y + H, x:x + W]
while True:
    ok, f = c.read()
    if not ok: break
    o = fit(f.astype(np.float32))
    if not plain:
        with torch.inference_mode(): r = net((torch.from_numpy(f[:, :, ::-1].copy()).permute(2, 0, 1)[None].float() / 255).contiguous(memory_format=torch.channels_last))[0].clamp(0, 1).permute(1, 2, 0).numpy()[:, :, ::-1] * 255
        o = .65 * fit(r) + .35 * o
    p.stdin.write(np.clip(o, 0, 255).astype(np.uint8).tobytes()); n += 1
p.stdin.close(); p.wait(); print('sharpened', n, 'frames', round(time.time() - T0), 's'); sys.exit(p.returncode)
