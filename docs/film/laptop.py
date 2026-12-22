"""Draws docs/images/laptop.gif: the head office page on a laptop, tab by tab.

The screens are full-page captures of the local preview at 1440 x 900, which
runs the real services on the 120 sample stores. Capture them into a folder
with capture() below, then render.

    python docs/film/laptop.py capture /tmp/lap      # needs the preview on :5173
    python docs/film/laptop.py render /tmp/lap laptop.mp4
    python docs/film/laptop.py stills /tmp/lap 2 7 12
"""
import json, math, os, subprocess, sys
import numpy as np, cv2, cairocffi as cairo

W, H, FPS = 1200, 836, 25
SW, SH = 960, 600                     # screen = 1440 x 900 at 2/3
K = SW / 1440
BZ, TOPB = 16, 22
LW, LH = SW + 2*BZ, SH + BZ + TOPB
LX, LY = (W - LW)//2, 118
OR = (194/255, 65/255, 12/255)
INK = (0.11, 0.10, 0.09)
MUTED = (0.42, 0.38, 0.35)
PAPER = (0.98, 0.965, 0.94)

TABS = ['Home', 'Work queue', 'Stores', 'Hiring', 'Calendar', 'Costs']
CAPTIONS = {
    'home': ('Home', 'What needs action now, and all 120 stores on one map'),
    'work_queue': ('Work queue', 'Every open problem by severity, with its next step'),
    'stores': ('Stores', 'What each store holds, and how much it can share'),
    'hiring': ('Hiring', 'From new candidate to ready to work'),
    'calendar': ('Calendar', 'Interviews and machine services, late ones first'),
    'costs': ('Costs', 'Who owes whom after stores share stock'),
}

def capture(folder):
    from playwright.sync_api import sync_playwright
    os.makedirs(folder, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox'])
        g = b.new_page(viewport={'width': 1440, 'height': 900}); g.goto('http://localhost:5173/'); g.wait_for_timeout(9000)
        boxes = {}
        for t in TABS:
            bb = g.get_by_role('button', name=t, exact=True).first.bounding_box()
            boxes[t] = [bb['x'] + bb['width']/2, bb['y'] + bb['height']/2]
        json.dump(boxes, open(os.path.join(folder, 'tabs.json'), 'w'))
        g.mouse.wheel(0, 1200); g.wait_for_timeout(9000); g.mouse.wheel(0, -3000); g.wait_for_timeout(800)   # the map flies in when it is seen
        g.screenshot(path=os.path.join(folder, 'home.png'), full_page=True)
        for t in TABS[1:]:
            g.get_by_role('button', name=t, exact=True).first.click(); g.wait_for_timeout(8000 if t == 'Work queue' else 3000)
            if t == 'Stores': g.mouse.click(90, 255); g.wait_for_timeout(2500)
            g.screenshot(path=os.path.join(folder, t.replace(' ', '_').lower() + '.png'), full_page=True)
        b.close()

def ease(x): x = min(max(x, 0), 1); return x*x*(3-2*x)
def seg(t, a, b): return min(max((t-a)/(b-a), 0), 1)

# page, start, end, scroll keyframes (time, page y in 1440-wide pixels)
PLAN = [
    ('home', 0.0, 5.85, [(0, 0), (1.1, 0), (4.2, 'max'), (4.6, 'max'), (5.1, 0)]),
    ('work_queue', 5.85, 10.05, [(5.85, 0), (6.9, 0), (8.6, 'max'), (8.9, 'max'), (9.35, 0)]),
    ('stores', 10.05, 13.15, [(10.05, 0), (11.0, 0), (12.0, 'max'), (12.3, 'max'), (12.75, 0)]),
    ('hiring', 13.15, 15.75, [(13.15, 0)]),
    ('calendar', 15.75, 18.25, [(15.75, 0), (16.6, 0), (17.2, 'max'), (17.5, 'max'), (17.8, 0)]),
    ('costs', 18.25, 20.35, [(18.25, 0)]),
    ('home', 20.35, 21.0, [(20.35, 0)]),
]
T = 21.0
CLICK = 0.15                         # the page changes this long after the click

def load(folder):
    pages = {}
    for name in CAPTIONS:
        im = cv2.imread(os.path.join(folder, name + '.png'))
        pages[name] = cv2.resize(im, (SW, int(im.shape[0]*K)), interpolation=cv2.INTER_AREA)
    boxes = json.load(open(os.path.join(folder, 'tabs.json')))
    return pages, {k: (v[0]*K, v[1]*K) for k, v in boxes.items()}

def view(pages, i, t):
    name, a, b, keys = PLAN[i]
    img = pages[name]; mx = max(img.shape[0] - SH, 0)
    pts = [(kt, mx if ky == 'max' else ky*K) for kt, ky in keys]
    y = pts[0][1]
    for (t0, y0), (t1, y1) in zip(pts, pts[1:]):
        if t >= t0: y = y0 + (y1 - y0)*ease(seg(t, t0, t1))
    y = int(round(min(max(y, 0), mx)))
    out = np.full((SH, SW, 3), 247, np.uint8); part = img[y:y+SH]; out[:part.shape[0]] = part
    return out

def screen(pages, t):
    i = max(j for j, p in enumerate(PLAN) if t >= p[1])
    cur = view(pages, i, t)
    k = seg(t, PLAN[i][1], PLAN[i][1] + 0.22)
    if i and k < 1:
        prev = view(pages, i-1, PLAN[i][1] - 0.01)
        cur = cv2.addWeighted(prev, 1-ease(k), cur, ease(k), 0)
    return cur, i

def clicks(boxes):
    out = []
    for name, a, b, keys in PLAN[1:]:
        tab = next(t for t in TABS if t.replace(' ', '_').lower() == name)
        out.append((a - CLICK, boxes[tab]))
    return out

def rr(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x+w-r, y+r, r, -math.pi/2, 0); c.arc(x+w-r, y+h-r, r, 0, math.pi/2)
    c.arc(x+r, y+h-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 1.5*math.pi); c.close_path()

def surf():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); return s, cairo.Context(s)
def arr(s):
    s.flush(); return np.ndarray((H, W, 4), np.uint8, s.get_data(), strides=(s.get_stride(), 4, 1)).astype(np.float32)

def base():
    s, c = surf(); c.set_source_rgb(*PAPER); c.paint()
    for i in range(16):
        c.set_source_rgba(0, 0, 0, 0.012); rr(c, LX-i+8, LY-i+14, LW+2*i-16, LH+2*i-16, 22+i); c.fill()
    c.set_source_rgb(0.09, 0.10, 0.12); rr(c, LX, LY, LW, LH, 20); c.fill()
    c.set_source_rgba(1, 1, 1, 0.09); c.set_line_width(1.5); rr(c, LX+1, LY+1, LW-2, LH-2, 19); c.stroke()
    c.set_source_rgb(0.05, 0.05, 0.06); c.arc(LX + LW/2, LY + TOPB/2 + 1, 3.5, 0, 2*math.pi); c.fill()
    # base
    bx, by, bw = LX - 70, LY + LH, LW + 140
    g = cairo.LinearGradient(0, by, 0, by + 26); g.add_color_stop_rgb(0, 0.80, 0.80, 0.82); g.add_color_stop_rgb(1, 0.62, 0.62, 0.65)
    c.set_source(g); c.move_to(bx + 10, by); c.line_to(bx + bw - 10, by); c.curve_to(bx + bw, by, bx + bw, by + 18, bx + bw - 30, by + 22)
    c.line_to(bx + 30, by + 22); c.curve_to(bx, by + 18, bx, by, bx + 10, by); c.fill()
    c.set_source_rgb(0.55, 0.55, 0.58); rr(c, LX + LW/2 - 70, by, 140, 7, 3); c.fill()
    return arr(s)[..., :3]

def font(c, size, bold=False):
    c.select_font_face('Inter', 0, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); c.set_font_size(size)

def pointer(c, x, y, press):
    c.save(); c.translate(x, y); s = 1 - 0.12*press; c.scale(s, s)
    c.move_to(0, 0); c.line_to(0, 22); c.line_to(6, 17); c.line_to(10, 26); c.line_to(14, 24); c.line_to(10, 15); c.line_to(17, 15); c.close_path()
    c.set_source_rgb(1, 1, 1); c.fill_preserve(); c.set_source_rgb(0.1, 0.1, 0.1); c.set_line_width(1.6); c.stroke(); c.restore()

def overlay(t, i, boxes):
    s, c = surf(); sx, sy = LX + BZ, LY + TOPB
    # caption above the laptop
    name = PLAN[i][0]; title, text = CAPTIONS[name]
    a = ease(seg(t, PLAN[i][1], PLAN[i][1] + 0.35))
    font(c, 15, True); c.set_source_rgba(*MUTED, 1); c.move_to(LX, 50); c.show_text('HEAD OFFICE PAGE, INSIDE JIRA')
    font(c, 30, True); c.set_source_rgba(*OR, a); c.move_to(LX, 92 - (1-a)*8); c.show_text(title)
    w = c.text_extents(title)[4]
    font(c, 22); c.set_source_rgba(*INK, a); c.move_to(LX + w + 16, 92 - (1-a)*8); c.show_text(text)
    # tab progress dots, top right
    for j, tab in enumerate(TABS):
        on = TABS[j].replace(' ', '_').lower() == name
        c.set_source_rgba(*(OR if on else (0.82, 0.79, 0.75)), 1); rr(c, LX + LW - 6*22 + j*22 - (10 if on else 0), 44, 20 if on else 10, 10, 5); c.fill()
    # pointer: rest near the middle, travel to each tab before its click
    cl = clicks(boxes)
    px, py, press = sx + SW*0.58, sy + SH*0.62, 0
    for k, (ct, (tx, ty)) in enumerate(cl):
        tx += sx; ty += sy
        if ct - 0.9 <= t <= ct + 0.45:
            m = ease(seg(t, ct - 0.9, ct - 0.1))
            ox, oy = (sx + SW*0.58, sy + SH*0.62) if k == 0 else (cl[k-1][1][0] + sx, cl[k-1][1][1] + sy)
            px, py = ox + (tx - ox)*m, oy + (ty - oy)*m
            press = max(0, 1 - abs(t - ct)/0.12)
            r = seg(t, ct, ct + 0.45)
            if 0 < r < 1:
                c.set_source_rgba(*OR, 0.35*(1-r)); c.arc(tx, ty, 8 + 34*r, 0, 2*math.pi); c.fill()
                c.set_source_rgba(*OR, 0.8*(1-r)); c.set_line_width(2); c.arc(tx, ty, 8 + 34*r, 0, 2*math.pi); c.stroke()
            break
        if k + 1 < len(cl) and ct + 0.45 < t < cl[k+1][0] - 0.9:
            px, py = tx, ty
        if k + 1 == len(cl) and t > ct + 0.45:
            px, py = tx, ty
    pointer(c, px, py, press)
    font(c, 14); c.set_source_rgba(*MUTED, 1); c.move_to(LX, H - 18)
    c.show_text('Real screens from the local preview, which runs the app on the 120 sample stores.')
    return arr(s)

def renderer(folder):
    pages, boxes = load(folder); B = base()
    def frame(t):
        scr, i = screen(pages, t)
        f = B.copy(); sx, sy = LX + BZ, LY + TOPB
        f[sy:sy+SH, sx:sx+SW] = scr
        o = overlay(t, i, boxes); al = o[..., 3:4]/255
        return np.clip(f*(1-al) + o[..., :3], 0, 255).astype(np.uint8)
    return frame

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'capture': capture(sys.argv[2])
    elif cmd == 'stills':
        fr = renderer(sys.argv[2])
        for t in map(float, sys.argv[3:]): cv2.imwrite(f'still-{t:.2f}.png', fr(t))
    else:
        fr = renderer(sys.argv[2]); out = sys.argv[3]; tmp = out + '.tmp.mp4'
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', tmp], stdin=subprocess.PIPE)
        for i in range(int(T*FPS)): p.stdin.write(fr(i/FPS).tobytes())
        p.stdin.close(); assert p.wait() == 0; os.replace(tmp, out)
