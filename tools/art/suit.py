"""Cleans the track suit in the people atlas: blue behind the pattern pieces (no white rims at a distance) and straight, unbroken stripes.
usage: suit.py people.webp out.webp"""
import sys, numpy as np, cv2
from PIL import Image
A = np.array(Image.open(sys.argv[1]).convert('RGBA'))[..., [2, 1, 0, 3]].copy(); s = A.shape[1] // 4; C = A[s:2 * s, 3 * s:4 * s, :3].copy(); k = s / 512
g = C.astype(int); grey = ((g.max(2) - g.min(2)) < 34).astype(np.uint8); w = int(9 * k) | 1; core = cv2.morphologyEx(grey, cv2.MORPH_OPEN, np.ones((w, w))); back = (cv2.dilate(core, np.ones((5, 5))) & grey) > 0; blue = np.array([150, 70, 22])
stripes = (grey > 0) & ~back
C[cv2.dilate(back.astype(np.uint8), np.ones((3, 3))) > 0] = blue; back2 = back
P = cv2.inpaint(C, cv2.dilate(stripes.astype(np.uint8), np.ones((5, 5))) * 255, 4, cv2.INPAINT_TELEA)
# (points along the outer stripe, distance to the next one)
for pts, off in [([(106, 216), (110, 262), (109, 300), (104, 340), (100, 380), (97, 430), (95, 470), (93, 510)], -7.4), ([(291, 208), (290, 260), (293, 300), (299, 340), (307, 380), (314, 420), (322, 460), (331, 502)], 7.4), ([(396, 46), (402, 75), (414, 110), (430, 148), (444, 180)], 9.5), ([(467, 318), (461, 360), (452, 395), (437, 430), (421, 458)], -9.5)]:
    X, Y = np.array(pts).T * k; c = np.polyfit(Y, X, 4 if len(X) > 5 else 3); yy = np.linspace(Y[0], Y[-1], 200)
    for i in range(3):
        pts = np.stack([np.polyval(c, yy) + i * off * k, yy], 1); M = np.zeros((s, s), np.uint8); cv2.polylines(M, [np.round(pts * 16).astype(np.int32)], False, 255, max(1, round(4.2 * k)), cv2.LINE_AA, 4)
        a = (M / 255. * ~cv2.erode(back2.astype(np.uint8), np.ones((3, 3))).astype(bool))[..., None]; sh = (P.max(2) / 190.).clip(.55, 1)[..., None]; P = (P * (1 - a) + np.array([222, 222, 222]) * sh * a).astype(np.uint8)
cv2.rectangle(P, (int(286 * k), int(37 * k)), (int(288 * k), int(212 * k)), (150, 146, 142), -1)
A[s:2 * s, 3 * s:4 * s, :3] = P; Image.fromarray(A[..., [2, 1, 0, 3]]).save(sys.argv[2], quality=88, method=4, exact=True); Image.fromarray(P[..., ::-1]).save(sys.argv[2] + '.cell.png')
