"""One recording with several lines -> one wav per line. python split.py take.wav lines.json out_prefix   prints {"score","each"}
Cuts only inside real pauses; of all ways to share the speech between the lines the best is taken: what is heard fits the words of the line
(sound skeleton, so small mis-hearings don't matter) and the speaking time fits its length."""
import sys, json, wave, difflib, numpy as np
wav, txt, pre = sys.argv[1:4]; L = json.load(open(txt, encoding='utf8')); N = len(L)
with wave.open(wav) as f: sr = f.getframerate(); pcm = np.frombuffer(f.readframes(f.getnframes()), np.int16)
x = pcm.astype(np.float32) / 32768; w = sr // 100; e = np.sqrt((x[:len(x) // w * w].reshape(-1, w) ** 2).mean(1)); loud = e > 0.012; T = len(loud)
voiced = np.flatnonzero(loud)
if not len(voiced): sys.exit('silent take')
a0, b0 = voiced[0], voiced[-1] + 1; P = []; k = a0          # pauses of at least 0.16 s
while k < b0:
    if loud[k]: k += 1; continue
    q = k
    while q < b0 and not loud[q]: q += 1
    if q - k >= 16: P.append((k, q))
    k = q
from faster_whisper import WhisperModel
m = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=8)
S, _ = m.transcribe(wav, language='hi', beam_size=1, word_timestamps=True, condition_on_previous_text=False)
H = [(v.word, v.start * 100, v.end * 100) for s in S for v in s.words]
G = {}
for i, g in enumerate(['कखगघक़ख़ग़', 'चछजझज़सशष', 'टठडढतथदधड़ढ़', 'पफबभफ़व', 'नमणञङ', 'रल', 'यह']):
    for c in g: G[c] = chr(65 + i)
NUM = dict(zip('0123456789', ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ']))
def sk(t):
    t = ''.join(NUM.get(c, c) for c in t); o = ''
    for c in t:
        if c in G: o += G[c]
        elif c in 'अआइईउऊएऐओऔािीुूेैोौ': o += 'a' if not o.endswith('a') else ''
    return o
K = [sk(l) for l in L]; cut = [(a0, a0)] + P + [(b0, b0)]; M = len(cut); cps = sum(map(len, K)) / max(1, int(loud[a0:b0].sum()))
def cost(l, i, j):                                         # line l spoken between pause i and pause j
    s, t = cut[i][1], cut[j][0]; h = sk(''.join(v for v, a, b in H if s - 12 <= (a + b) / 2 <= t + 12)); sim = difflib.SequenceMatcher(None, K[l], h, autojunk=False).ratio() if h else 0
    d = int(loud[s:t].sum()); return 2.2 * (1 - sim) + 0.9 * abs(np.log(max(d, 3) * cps / max(1, len(K[l]))))
D = np.full((N + 1, M), 1e9); B = np.zeros((N + 1, M), int); D[0][0] = 0
for l in range(1, N + 1):
    for j in range(l, M):
        for i in range(l - 1, j):
            if D[l - 1][i] < 1e8:
                # between two lines the actor rests longer than inside a line
                rest = 0 if l == N else 0.35 * max(0, 1 - (cut[j][1] - cut[j][0]) / 55); c = D[l - 1][i] + cost(l - 1, i, j) + rest
                if c < D[l][j]: D[l][j] = c; B[l][j] = i
if D[N][M - 1] > 1e8: sys.exit('fewer pauses than lines')
j = M - 1; E = []
for l in range(N, 0, -1): i = B[l][j]; E.append((i, j)); j = i
each = []
for l, (i, j) in enumerate(reversed(E)):
    s, t = max(0, cut[i][1] - 6), min(T, cut[j][0] + 14); each.append(round(float(cost(l, i, j)), 2))
    with wave.open(f'{pre}{l:03d}.wav', 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes(pcm[s * w:t * w].tobytes())
print(json.dumps({'score': round(float(D[N][M - 1]) / N, 3), 'each': each}))
