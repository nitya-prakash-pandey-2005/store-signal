import math, sys, os
import numpy as np, cv2, cairocffi as cairo

W, H, FPS = 1280, 720, 25
T = 7.6
IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images') + os.sep
BG = (250, 246, 240)          # warm paper, RGB
ORANGE = (194/255, 65/255, 12/255)
INK = (0.12, 0.10, 0.09)

def ease(x): x = min(max(x, 0), 1); return x*x*(3-2*x)
def eout(x): x = min(max(x, 0), 1); return 1-(1-x)**3
def ein(x): x = min(max(x, 0), 1); return x**3
def eback(x, s=1.4):
    x = min(max(x, 0), 1); x -= 1; return x*x*((s+1)*x+s)+1
def seg(t, a, b): return min(max((t-a)/(b-a), 0), 1)

def cover(img, w, h, top=True):
    ih, iw = img.shape[:2]; s = max(w/iw, h/ih)
    r = cv2.resize(img, (math.ceil(iw*s), math.ceil(ih*s)), interpolation=cv2.INTER_AREA)
    y = 0 if top else (r.shape[0]-h)//2; x = (r.shape[1]-w)//2
    return r[y:y+h, x:x+w].copy()

def rgba_from_cairo(surf):
    a = np.ndarray((surf.get_height(), surf.get_width(), 4), np.uint8, surf.get_data(), strides=(surf.get_stride(), 4, 1))
    return a.copy()

def text_card(w, h, lines, bg, fg, accent=None):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); c = cairo.Context(s)
    c.set_source_rgb(*bg); c.paint()
    y = h*0.22
    for txt, size, weight, col in lines:
        c.select_font_face('Inter', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if weight else cairo.FONT_WEIGHT_NORMAL)
        c.set_font_size(size); c.set_source_rgb(*(col or fg))
        y += size*0.78; c.move_to(w*0.08, y); c.show_text(txt); y += size*0.42
    if accent:
        c.set_source_rgb(*accent); c.rectangle(0, h-10, w, 10); c.fill()
    a = rgba_from_cairo(s)
    return cv2.cvtColor(a, cv2.COLOR_BGRA2BGR)

TW, TH = 640, 400
def load(name, top=True):
    return cover(cv2.imread(IMG+name), TW, TH, top)

shots = {n: load(n+'.png', n != 'mobile') for n in ['store-map','quick-report','work-queue','home','hiring','store','calendar','mobile']}
al = cv2.imread(IMG+'alert.png'); card = np.full((TH, TW, 3), (255,255,255), np.uint8)
a2 = cv2.resize(al, (TW-60, int(al.shape[0]*(TW-60)/al.shape[1])), interpolation=cv2.INTER_AREA)
y0 = (TH-a2.shape[0])//2; card[y0:y0+a2.shape[0], 30:30+a2.shape[1]] = a2
shots['alert'] = card
O = ORANGE
cards = {
  'batch': text_card(TW, TH, [('Batch BE-203', 30, False, (0.45,0.4,0.36)), ('34 stores', 92, True, O), ('hold this beef', 40, True, None)], (1,0.97,0.93), INK, O),
  'donor': text_card(TW, TH, [('Replacement found', 30, False, (0.45,0.4,0.36)), ('Old Town', 92, True, INK), ('6 lb  ·  1.1 miles', 44, True, O)], (1,1,1), INK, O),
  'red':   text_card(TW, TH, [('Red team test', 30, False, (0.75,0.9,0.78)), ('0 of 90', 100, True, (1,1,1)), ('attacks got through', 40, True, (0.8,0.95,0.83))], (0.08,0.33,0.18), INK),
  'sev':   text_card(TW, TH, [('Lincoln Park', 30, False, (1,0.85,0.78)), ('Critical', 100, True, (1,1,1)), ('sour beef · 1 hour', 40, True, (1,0.88,0.8))], (0.76,0.25,0.05), INK),
}
tiles = {**shots, **cards}
WALL = ['home','batch','store-map','work-queue','red','quick-report','store','donor','alert','hiring','sev','calendar']
RING = ['store-map','batch','work-queue','red','quick-report','donor','hiring','sev','store','alert','calendar','mobile']

def rounded_mask(w, h, r):
    m = np.zeros((h, w), np.uint8)
    r = int(min(r, w//2, h//2))
    cv2.rectangle(m, (r,0), (w-r-1,h-1), 255, -1); cv2.rectangle(m, (0,r), (w-1,h-r-1), 255, -1)
    for cx, cy in [(r,r),(w-r-1,r),(r,h-r-1),(w-r-1,h-r-1)]: cv2.circle(m, (cx,cy), r, 255, -1, cv2.LINE_AA)
    return m

MASK = rounded_mask(TW, TH, 26)

def place(frame, img, M, alpha=1.0, mask=MASK, shadow=True):
    """Warp img (TWxTH) by 3x3 M onto frame (float32 HxWx3) with soft shadow."""
    m = cv2.warpPerspective(mask, M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)/255*alpha
    if shadow:
        sm = cv2.GaussianBlur(cv2.resize(m, (W//4, H//4)), (0,0), 3.5)
        sm = cv2.resize(sm, (W, H)); sm = np.roll(sm, 10, axis=0)*0.18
        frame *= (1 - sm[..., None])
    w = cv2.warpPerspective(img, M, (W, H), flags=cv2.INTER_LINEAR).astype(np.float32)
    frame[:] = frame*(1-m[..., None]) + w*m[..., None]
    # thin border
    edge = cv2.warpPerspective(cv2.Canny(mask, 50, 150), M, (W, H)).astype(np.float32)/255*0.25*alpha
    frame *= (1 - edge[..., None]*0.5)

def affine(cx, cy, w, rot=0):
    s = w/TW; c, sn = math.cos(rot)*s, math.sin(rot)*s
    tx = cx - (c*TW/2 - sn*TH/2); ty = cy - (sn*TW/2 + c*TH/2)
    return np.array([[c, -sn, tx], [sn, c, ty], [0, 0, 1]], np.float64)

BGF = np.empty((H, W, 3), np.float32); BGF[:] = (BG[2], BG[1], BG[0])
# soft vignette glow
yy, xx = np.mgrid[0:H, 0:W]; glow = np.exp(-(((xx-W/2)/(W*0.55))**2 + ((yy-H/2)/(H*0.6))**2))
BGF = BGF*(0.965+0.035*glow[..., None])

LOGO = [(12, 6, 3), (5.5, 18, 2.5), (18.5, 18, 2.5)]   # from static/icons/store-signal.svg

def draw_overlay(t, frame, state):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    state(c, t)
    a = rgba_from_cairo(s).astype(np.float32)
    al = a[..., 3:4]/255
    frame[:] = frame*(1-al) + a[..., :3]  # premultiplied BGRA

def logo(c, x, y, scale, draw=1.0, pulse=None, alpha=1.0):
    # x,y = centre of 24x24 icon box
    def P(px, py): return x + (px-12)*scale, y + (py-12)*scale
    c.set_source_rgba(*ORANGE, alpha)
    if draw > 0:
        c.set_line_width(2*scale); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND)
        top = P(12, 7)
        for bx in (6, 18):
            b = P(bx, 17); k = ease(draw)
            c.move_to(*top); c.line_to(top[0]+(b[0]-top[0])*k, top[1]+(b[1]-top[1])*k); c.stroke()
    for px, py, r in LOGO:
        cx, cy = P(px, py); c.arc(cx, cy, r*scale, 0, 2*math.pi); c.fill()
    if pulse is not None:
        cx, cy = P(12, 6)
        for k in pulse:
            if 0 < k < 1:
                c.set_source_rgba(*ORANGE, (1-k)*0.55*alpha); c.set_line_width(2.2*scale*(1-k)+1)
                c.arc(cx, cy, 3*scale + k*14*scale, 0, 2*math.pi); c.stroke()

def label(c, text, x, y, alpha):
    c.select_font_face('Inter', 0, cairo.FONT_WEIGHT_BOLD); c.set_font_size(22)
    e = c.text_extents(text); pw = e[2]+44; ph = 44
    c.set_source_rgba(0.12, 0.10, 0.09, 0.82*alpha)
    r = 22; c.new_sub_path()
    c.arc(x+pw-r, y+r, r, -math.pi/2, 0); c.arc(x+pw-r, y+ph-r, r, 0, math.pi/2); c.arc(x+r, y+ph-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 1.5*math.pi); c.close_path(); c.fill()
    c.set_source_rgba(*ORANGE, alpha); c.arc(x+22, y+22, 6, 0, 2*math.pi); c.fill()
    c.set_source_rgba(1, 1, 1, alpha); c.move_to(x+36, y+30); c.show_text(text)

CUTS = [('store-map', 'Every store on one map'), ('sev', 'One store reports sour beef'), ('quick-report', 'Report with one tap'), ('donor', 'The nearest safe store helps')]
TA, TB, TC, TD, TE, TF = 0.0, 1.8, 3.15, 3.85, 4.95, 5.9

# wall layout
COLS, ROWS, GW, GAP = 4, 3, 300, 22
GH = GW*TH/TW
def wall_pos(i):
    r, cl = divmod(i, COLS)
    x = W/2 + (cl-(COLS-1)/2)*(GW+GAP); y = H/2 + (r-(ROWS-1)/2)*(GH+GAP)
    return x, y
LOGO_SCALE = 15; LX, LY = W/2, H/2 + 10

def ring_M(theta, tilt, R, depth_cam, cy, tw):
    th = tw*TH/TW
    ct, st = math.cos(tilt), math.sin(tilt)
    def rot(p):  # tilt about x axis
        x, y, z = p; return (x, y*ct - z*st, y*st + z*ct)
    cxw, czw = R*math.sin(theta), R*math.cos(theta)
    tx, tz = math.cos(theta), -math.sin(theta)
    pts = []
    for u, v in [(-1,-1),(1,-1),(1,1),(-1,1)]:
        p = rot((cxw + u*tw/2*tx, v*th/2, czw + u*tw/2*tz))
        z = p[2] + depth_cam; f = 900
        pts.append((W/2 + f*p[0]/z, cy + f*p[1]/z))
    depth = rot((cxw, 0, czw))[2]
    return np.float32(pts), depth

def frame_at(t):
    f = BGF.copy()
    if t < TB:   # A: fast cuts
        i = min(int((t-TA)/((TB-TA)/len(CUTS))), len(CUTS)-1); k = ((t-TA) % ((TB-TA)/len(CUTS)))/((TB-TA)/len(CUTS))
        name, text = CUTS[i]
        img = tiles[name]; s = W/TW*(1.10 - 0.08*ease(k))
        M = affine(W/2, H/2, TW*s)
        place(f, img, M, 1.0, np.full_like(MASK, 255), shadow=False)
        draw_overlay(t, f, lambda c, t: label(c, text, 40, H-84, eout(k*4)))
    elif t < TC:  # B: wall zooms out
        k = seg(t, TB, TB+0.9); z = 1 + 2.6*(1-eout(k))
        focus = wall_pos(5)  # quick-report tile continues the last cut
        for i, n in enumerate(WALL):
            x, y = wall_pos(i); drift = math.sin(i*1.7)*10*seg(t, TB, TC)
            x = W/2 + (x-focus[0])*z + (focus[0]-W/2)*(1-z)*0 ; y = H/2 + (y-focus[1])*z + drift
            x += (focus[0]-W/2)*0 ;
            pop = eback(seg(t, TB+0.03*i, TB+0.35+0.03*i))
            place(f, tiles[n], affine(x, y, GW*z*(0.85+0.15*pop)), min(1, pop*1.2))
    elif t < TD:  # C: tiles fold into the three logo dots
        k = seg(t, TC, TD)
        targets = [LOGO[i % 3] for i in range(len(WALL))]
        for i, n in enumerate(WALL):
            x0, y0 = wall_pos(i); px, py, r = targets[i]
            x1 = LX + (px-12)*LOGO_SCALE; y1 = LY + (py-12)*LOGO_SCALE
            kk = ein(seg(k, 0.03*i, 0.62+0.03*i))
            x = x0 + (x1-x0)*kk; y = y0 + (y1-y0)*kk
            w = GW*(1-kk) + 2*r*LOGO_SCALE*kk
            msk = rounded_mask(TW, TH, 26 + kk*TH) if kk > 0 else MASK
            if kk < 0.97:
                place(f, tiles[n], affine(x, y, w, (1-kk)*0 + kk*math.sin(i)*0.6), 1.0, msk, shadow=kk < 0.6)
        def st(c, t):
            kk = seg(k, 0.55, 1.0)
            if kk > 0: logo(c, LX, LY, LOGO_SCALE, draw=0, alpha=ease(kk))
        draw_overlay(t, f, st)
    else:
        def st(c, t):
            # D: lines draw, signal pulses; E: move left + wordmark; F: hold
            mk = ease(seg(t, TE, TE+0.7))
            sc = LOGO_SCALE*(1-mk) + 4.4*mk
            c.select_font_face('Inter Display', 0, cairo.FONT_WEIGHT_BOLD); c.set_font_size(96)
            word = 'Store Signal'; ext = c.text_extents(word)
            total = 24*4.4 + 26 + ext[4]
            lx_end = W/2 - total/2 + 12*4.4; ly_end = H/2 - 18
            x = LX*(1-mk) + lx_end*mk; y = LY*(1-mk) + ly_end*mk
            pul = [seg(t, TD+0.45, TD+1.35), seg(t, TD+0.85, TD+1.75), seg(t, TF+0.6, TF+1.5)]
            logo(c, x, y, sc, draw=seg(t, TD, TD+0.5), pulse=pul)
            # wordmark letters rise
            bx = lx_end + 12*4.4 + 26; by = ly_end + 34
            c.set_font_size(96)
            for j, ch in enumerate(word):
                kj = eout(seg(t, TE+0.35+0.035*j, TE+0.8+0.035*j))
                if kj <= 0: continue
                c.set_source_rgba(*INK, kj); c.move_to(bx, by + (1-kj)*40); c.show_text(ch)
                bx += c.text_extents(ch)[4]
            kt = ease(seg(t, TE+0.9, TE+1.3))
            if kt > 0:
                c.select_font_face('Inter', 0, cairo.FONT_WEIGHT_NORMAL); c.set_font_size(30)
                tag = "One store's problem, every store's signal."
                e2 = c.text_extents(tag); c.set_source_rgba(0.38, 0.33, 0.29, kt)
                c.move_to(W/2 - e2[4]/2, H/2 + 64 + (1-kt)*12); c.show_text(tag)
        if t >= TF:  # F: two curved bands of screens, above and below the name
            k = eout(seg(t, TF, TF+0.9))
            src = np.float32([[0,0],[TW,0],[TW,TH],[0,TH]])
            R, FOC, TWW = 1000, 880, 430
            THH = TWW*TH/TW
            for band, (yo, speed, names) in enumerate([(-(330+(1-k)*260), 0.10, RING[:6]+RING[:6]), (330+(1-k)*260, -0.10, RING[6:]+RING[6:])]):
                n = len(names); step = 2*math.pi/14
                for j, nm in enumerate(names):
                    th = (j - n/2 + 0.5)*step + speed*(t-TF) + (0.2 if band else 0)
                    if math.cos(th) < 0.35: continue
                    cx, cz = R*math.sin(th), R*math.cos(th); tx, tz = math.cos(th), -math.sin(th)
                    pts = []
                    for u, v in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                        X = cx + u*TWW/2*tx; Z = cz + u*TWW/2*tz; Y = yo + v*THH/2
                        pts.append((W/2 + FOC*X/Z, H/2 + FOC*Y/Z))
                    M = cv2.getPerspectiveTransform(src, np.float32(pts))
                    place(f, tiles[nm], M, k*min(1, (math.cos(th)-0.35)*4), shadow=False)
        draw_overlay(t, f, st)
    # gentle fade at loop edges
    return np.clip(f, 0, 255).astype(np.uint8)

if __name__ == '__main__':
    out = sys.argv[1]
    if out == 'stills':
        for t in [float(x) for x in sys.argv[2:]]:
            cv2.imwrite(f'still-{t:.2f}.png', frame_at(t))
    else:
        tmp = out + '.tmp.mp4'
        import subprocess
        proc = subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p',tmp], stdin=subprocess.PIPE)
        n = int(T*FPS)
        for i in range(n): proc.stdin.write(frame_at(i/FPS).tobytes())
        proc.stdin.close(); assert proc.wait() == 0
        os.replace(tmp, out)
