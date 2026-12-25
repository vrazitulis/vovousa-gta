"""Cuts the instrument samples for the car radio into one file, data/band.mp3, and prints the table for src/sampler.js.
Usage: python3 -I tools/art/band.py <folder with the unpacked npm packages tonejs-instrument-*-mp3> <out.mp3>"""
import subprocess, sys, json, numpy as np
SR = 44100; SRC, OUT = sys.argv[1:3]
N = {'C': 0, 'Cs': 1, 'D': 2, 'Ds': 3, 'E': 4, 'F': 5, 'Fs': 6, 'G': 7, 'Gs': 8, 'A': 9, 'As': 10, 'B': 11}
midi = lambda n: 12 * (int(n[-1]) + 1) + N[n[:-1]]
SET = [('clar', 'clarinet', 'D3 F3 As3 D4 F4 As4 D5 F5', 3.0, 1), ('viol', 'violin', 'A3 C4 E4 G4 A4 C5 E5 G5', 3.0, 1), ('trum', 'trumpet', 'F3 A3 Ds4 G4 D5 F5', 2.0, 1), ('tuba', 'tuba', 'F1 As1 F2 As2', 1.0, 0), ('lute', 'guitar-acoustic', 'E2 A2 D3 G3 C4 E4 A4', 1.8, 0), ('cell', 'cello', 'A2', 3.0, 1)]
CENTS = {('viol', 'C4'): -16, ('viol', 'G4'): 12, ('viol', 'A4'): 12, ('viol', 'E5'): 28, ('trum', 'F3'): -10, ('trum', 'Ds4'): -6, ('tuba', 'F1'): -22, ('clar', 'F4'): 6}
out = [np.zeros(int(.1 * SR), np.float32)]; pos = len(out[0]); tab = {}
for k, d, ns, L, loop in SET:
    for n in ns.split():
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{d}/package/{n}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy()
        on = max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * .05)) - 90); x = x[on:]; m = int(L * SR)
        if loop:  # neighbouring notes were recorded with different brightness: bring every note halfway to the same balance
            F = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); E = np.abs(F) ** 2; b = 10 * np.log10(E[(fr > 900) & (fr < 5000)].sum() / E[fr < 900].sum()); g = np.clip(({'clar': -9, 'viol': -3}.get(k, b) - b) * .6, -8, 9); F *= 10 ** (g / 20 * np.clip((np.log2(np.maximum(fr, 1)) - np.log2(500)) / 1.6, 0, 1)); x = np.fft.irfft(F, len(x)).astype(np.float32); print(k, n, round(b, 1), round(float(g), 1), file=sys.stderr)
        if loop:  # the last 0.25 s melt into what comes before the loop start, so the loop has no seam
            f = int(.25 * SR); a = int((L * .42) * SR); w = np.linspace(0, 1, f); y = x[:m].copy(); y[m - f:m] = x[m - f:m] * np.cos(w * np.pi / 2) + x[a - f:a] * np.sin(w * np.pi / 2)
            # level out slow swells inside the loop
            e = np.sqrt(np.convolve(y ** 2, np.ones(8820) / 8820, 'same')) + 1e-4; r = np.sqrt((y[a:m] ** 2).mean()); y[a // 2:] *= np.clip(r / e[a // 2:], .5, 2) ** .8; tail = y[a:a + int(.05 * SR)]
            y = np.concatenate([y, tail]); r = np.sqrt((y[a:m] ** 2).mean())
        else:
            y = x[:m].copy(); y[-2000:] *= np.linspace(1, 0, 2000); r = np.sqrt((y[:SR // 3] ** 2).mean())
        y *= .2 / r; y = np.tanh(y * 1.1) / 1.1; y[:60] *= np.linspace(0, 1, 60)
        tab.setdefault(k, []).append([midi(n) + CENTS.get((k, n), 0) / 100, round(pos / SR, 5), round(len(y) / SR, 5)] + ([round(L * .42, 5), L] if loop else [])); g = np.zeros(int(.08 * SR), np.float32); out += [y.astype(np.float32), g]; pos += len(y) + len(g)
a = np.concatenate(out); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '80k', OUT], input=a.tobytes(), check=True)
print(json.dumps(tab, separators=(',', ':'))); print(round(len(a) / SR, 1), 's', file=sys.stderr)
