"""Draws docs/images/phone.gif: the app on a phone, with the real screens playing inside it.

The screens come from docs/images/quick-report.png and docs/images/mobile.png,
the local preview running the real services on the sample chain.

    python docs/film/phone.py phone.mp4
    python docs/film/phone.py stills 1.3 4 7    # single frames to check a change
"""
import math, os, subprocess, sys
import numpy as np, cv2, cairocffi as cairo

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, '..', 'images')
W, H, FPS = 1040, 880, 25
SW, SH = 360, 779                     # screen inside the phone
PX, PY = 120, 46                      # phone top left
BEZ = 14
PW, PH = SW + 2*BEZ, SH + 2*BEZ
OR = (194/255, 65/255, 12/255)
INK = (0.11, 0.10, 0.09)
MUTED = (0.42, 0.38, 0.35)
PAPER = (0.98, 0.965, 0.94)

def ease(x): x = min(max(x, 0), 1); return x*x*(3-2*x)
def eout(x): x = min(max(x, 0), 1); return 1-(1-x)**3
def seg(t, a, b): return min(max((t-a)/(b-a), 0), 1)

quick = cv2.imread(os.path.join(IMG, 'quick-report.png'))
mobile = cv2.imread(os.path.join(IMG, 'mobile.png'))
def fit(panel):
    return cv2.resize(panel, (SW, int(panel.shape[0]*SW/panel.shape[1])), interpolation=cv2.INTER_AREA)[:SH]
def pad(img):
    out = np.full((SH, SW, 3), 248, np.uint8); out[:img.shape[0]] = img; return out
SCREENS = [pad(fit(quick[:, 0:780])), pad(fit(quick[:, 840:1620])), pad(fit(quick[:, 1680:2460])), pad(fit(mobile[:, 618:1230]))]
S = SW/780                             # scale from quick-report panel pixels to the phone screen
TAPS = {0: (558*S, 651*S), 2: (214*S, 1515*S)}   # Speak; Open critical work

# timeline: (start, screen, step text)
STEPS = [
    (0.0, 0, '1', 'Open Store Signal', 'No form to fill in.'),
    (1.9, 1, '2', 'Tap Speak and say it', 'A photo works too.'),
    (4.2, 2, '3', 'The ticket fills itself in', 'Severity, steps to take, and the\nnearest store with stock to share.'),
    (7.4, 3, '4', 'All open work, by severity', 'Critical first, with its next step.'),
]
SLIDE = 0.45
T = 10.6

def screen_at(t):
    # current and previous screen, slide offset
    cur = 0
    for i, s in enumerate(STEPS):
        if t >= s[0]: cur = i
    if t >= T - 0.6:                              # slide back to the first screen for the loop
        k = ease(seg(t, T-0.6, T-0.6+SLIDE)); a, b = SCREENS[STEPS[-1][1]], SCREENS[0]
    else:
        k = ease(seg(t, STEPS[cur][0], STEPS[cur][0]+SLIDE)) if cur else 1
        a = SCREENS[STEPS[cur-1][1]] if cur else SCREENS[0]; b = SCREENS[STEPS[cur][1]]
    off = int(round(k*SW))
    strip = np.concatenate([a, b], axis=1)
    return strip[:, off:off+SW].copy(), cur

def rr(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x+w-r, y+r, r, -math.pi/2, 0); c.arc(x+w-r, y+h-r, r, 0, math.pi/2)
    c.arc(x+r, y+h-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 1.5*math.pi); c.close_path()

def font(c, size, bold=False):
    c.select_font_face('Inter', 0, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); c.set_font_size(size)

def to_np(s):
    s.flush(); return np.ndarray((H, W, 4), np.uint8, s.get_data(), strides=(s.get_stride(), 4, 1))

# the parts that never change: background and phone body
def base():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    c.set_source_rgb(*PAPER); c.paint()
    for i in range(18):                                   # soft shadow
        c.set_source_rgba(0, 0, 0, 0.012); rr(c, PX-i+6, PY-i+18, PW+2*i-12, PH+2*i-12, 56+i); c.fill()
    c.set_source_rgb(0.09, 0.10, 0.12); rr(c, PX, PY, PW, PH, 56); c.fill()
    c.set_source_rgba(1, 1, 1, 0.10); c.set_line_width(1.5); rr(c, PX+1.5, PY+1.5, PW-3, PH-3, 55); c.stroke()
    c.set_source_rgb(0.07, 0.08, 0.09)                    # side buttons
    rr(c, PX+PW-1, PY+170, 5, 70, 2); c.fill(); rr(c, PX-4, PY+150, 5, 44, 2); c.fill(); rr(c, PX-4, PY+206, 5, 44, 2); c.fill()
    return to_np(s)[..., :3].astype(np.float32).copy()
BASE = base()
mask = np.zeros((SH, SW), np.uint8)
r = 42
cv2.rectangle(mask, (r, 0), (SW-r-1, SH-1), 255, -1); cv2.rectangle(mask, (0, r), (SW-1, SH-r-1), 255, -1)
for cx, cy in [(r, r), (SW-r-1, r), (r, SH-r-1), (SW-r-1, SH-r-1)]: cv2.circle(mask, (cx, cy), r, 255, -1, cv2.LINE_AA)
MASK = (mask.astype(np.float32)/255)[..., None]

def overlay(t, cur):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    sx, sy = PX+BEZ, PY+BEZ
    # camera dot
    c.set_source_rgb(0.05, 0.05, 0.06); c.arc(sx+SW/2, sy+16, 7, 0, 2*math.pi); c.fill()
    # finger taps
    for i, s0 in enumerate(STEPS):
        nxt = STEPS[i+1][0] if i+1 < len(STEPS) else None
        if s0[1] in TAPS and nxt:
            ct = nxt - 0.6                     # the moment of the tap
            x, y = TAPS[s0[1]]; x += sx; y += sy
            if ct - 0.45 <= t <= ct + 0.12:    # a fingertip comes down, presses, lifts
                a = seg(t, ct - 0.45, ct - 0.2) * (1 - seg(t, ct, ct + 0.12))
                press = max(0, 1 - abs(t - ct)/0.12)
                c.set_source_rgba(0.12, 0.12, 0.12, 0.30*a); c.arc(x, y, 20 - 4*press, 0, 2*math.pi); c.fill()
            r = seg(t, ct, ct + 0.55)          # the ripple, as on the laptop film
            if 0 < r < 1:
                e = eout(r)
                c.set_source_rgba(*OR, 0.32*(1-r)); c.arc(x, y, 12 + 46*e, 0, 2*math.pi); c.fill()
                c.set_source_rgba(*OR, 0.85*(1-r)); c.set_line_width(2.5); c.arc(x, y, 12 + 46*e, 0, 2*math.pi); c.stroke()
                r2 = seg(t, ct + 0.12, ct + 0.55)
                if 0 < r2 < 1:
                    c.set_source_rgba(*OR, 0.6*(1-r2)); c.set_line_width(1.5); c.arc(x, y, 10 + 30*eout(r2), 0, 2*math.pi); c.stroke()
    # recording pulse on screen 2
    if cur == 1:
        k = (t*1.6) % 1
        x, y = sx + 555*S, sy + 792*S
        c.set_source_rgba(0.85, 0.15, 0.15, 0.45*(1-k)); c.set_line_width(3); c.arc(x, y, 30+22*k, 0, 2*math.pi); c.stroke()
    # steps on the right
    tx = PX + PW + 90
    font(c, 15, True); c.set_source_rgba(*MUTED, 1); c.move_to(tx, 150); c.show_text('STORE SIGNAL ON A PHONE')
    for i, (st, scr, num, title, sub) in enumerate(STEPS):
        y = 220 + i*142
        active = (i == cur) and t < T - 0.6
        a = 1 if active else 0.38
        k = eout(seg(t, st, st+0.4)) if active else 0
        c.set_source_rgba(*(OR if active else (0.80, 0.77, 0.73)), 1); c.arc(tx+20, y, 20, 0, 2*math.pi); c.fill()
        font(c, 19, True); c.set_source_rgb(1, 1, 1); e = c.text_extents(num); c.move_to(tx+20-e[4]/2, y+7); c.show_text(num)
        font(c, 27, True); c.set_source_rgba(*INK, a); c.move_to(tx+58 + (1-k)*0, y+9); c.show_text(title)
        font(c, 18); c.set_source_rgba(*MUTED, a)
        for j, line in enumerate(sub.split('\n')): c.move_to(tx+58, y+40+j*25); c.show_text(line)
    font(c, 14); c.set_source_rgba(*MUTED, 1); c.move_to(tx, H-58)
    c.show_text('Real screens from the app on the 120 sample stores.')
    return to_np(s).astype(np.float32)

def frame(t):
    scr, cur = screen_at(t)
    f = BASE.copy()
    sx, sy = PX+BEZ, PY+BEZ
    region = f[sy:sy+SH, sx:sx+SW]
    f[sy:sy+SH, sx:sx+SW] = region*(1-MASK) + scr.astype(np.float32)*MASK
    o = overlay(t, cur); al = o[..., 3:4]/255
    f = f*(1-al) + o[..., :3]
    return np.clip(f, 0, 255).astype(np.uint8)

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        for t in map(float, sys.argv[2:]): cv2.imwrite(f'still-{t:.2f}.png', frame(t))
    else:
        out = sys.argv[1]; tmp = out + '.tmp.mp4'
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', tmp], stdin=subprocess.PIPE)
        for i in range(int(T*FPS)): p.stdin.write(frame(i/FPS).tobytes())
        p.stdin.close(); assert p.wait() == 0; os.replace(tmp, out)
