"""Draws the privacy layer film: a store report goes in, the privacy layer cleans it, and only the cleaned
report goes to Gemini. The cleaned text is not written by hand: it is the real output of
src/domain/privacy.js (redactText), run with node when the film is made.

    python docs/film/privacy.py privacy.mp4      # then make docs/images/privacy.gif (see docs/film/README.md)
    python docs/film/privacy.py stills 3 7.5
"""
import json, math, os, subprocess, sys
import cairocffi as cairo, cv2, numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, H, FPS, T = 1200, 420, 30, 10.0
OR, INK, MUTED, LINE = (194/255, 65/255, 12/255), (0.11, 0.10, 0.09), (0.42, 0.38, 0.35), (0.85, 0.82, 0.77)
PAPER, GREEN, RED = (0.98, 0.965, 0.94), (21/255, 128/255, 61/255), (185/255, 28/255, 28/255)

# What a manager writes in Jira. A Jira mention is stored as [~accountid:...] and shown as @name.
SHOWN = ['Beef smells sour at Lincoln Park,', 'batch BE-203. Please check, @Priya Shah', 'Call me on +1 312 555 0142', 'or lincolnpark@brightfork.com']
STORED = ['Beef smells sour at Lincoln Park,', 'batch BE-203. Please check, [~accountid:712020:5b10a284]', 'Call me on +1 312 555 0142', 'or lincolnpark@brightfork.com']
PRIVATE = ['@Priya Shah', '+1 312 555 0142', 'lincolnpark@brightfork.com']
code = "import('./src/domain/privacy.js').then(m=>console.log(JSON.stringify(%s.map(t=>m.redactText(t).text))))" % json.dumps(STORED)
CLEAN = json.loads(subprocess.run(['node', '--no-warnings', '-e', code], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

def ease(x): x = min(max(x, 0), 1); return x*x*(3-2*x)
def seg(t, a, b): return min(max((t-a)/(b-a), 0), 1)
def font(c, size, bold=False, mono=False):
    c.select_font_face('DejaVu Sans Mono' if mono else 'Inter', 0, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); c.set_font_size(size)
def rr(c, x, y, w, h, r):
    c.new_sub_path(); c.arc(x+w-r, y+r, r, -math.pi/2, 0); c.arc(x+w-r, y+h-r, r, 0, math.pi/2)
    c.arc(x+r, y+h-r, r, math.pi/2, math.pi); c.arc(x+r, y+r, r, math.pi, 1.5*math.pi); c.close_path()

CW, CY, CH = 450, 22, 288          # card width, top, height
LX, RX = 40, W - 40 - CW
MX = W/2

def photo(c, x, y, tagged, a):
    """A small drawn photo of a tray of beef. With tagged, its hidden data shows under it."""
    c.save(); rr(c, x, y, 130, 88, 10); c.clip()
    c.set_source_rgba(0.93, 0.88, 0.82, a); c.paint_with_alpha(a)
    c.set_source_rgba(0.80, 0.80, 0.82, a); rr(c, x+14, y+16, 102, 56, 8); c.fill()
    for i, (dx, dy) in enumerate([(30, 34), (62, 40), (92, 32), (48, 58), (82, 60)]):
        c.set_source_rgba(0.55 + 0.04*i, 0.20, 0.18, a); c.arc(x+dx+8, y+dy+4, 12, 0, 2*math.pi); c.fill()
    c.restore()
    font(c, 12.5, mono=True)
    if tagged:
        for j, line in enumerate(['GPS 41.9214, -87.6513', 'Camera: Pixel 9', 'Taken 22 Dec, 6:12 PM']):
            c.set_source_rgba(*RED, a); c.move_to(x+146, y+24+j*22); c.show_text(line)
    else:
        c.set_source_rgba(*GREEN, a); font(c, 13.5, True)
        for j, line in enumerate(['No GPS position', 'No camera', 'No time taken']):
            c.move_to(x+146, y+24+j*22); c.show_text('✓  ' + line)

def card(c, x, title, sub, lines, private, t_show, t, clean_mode):
    a = ease(seg(t, t_show, t_show+0.6))
    if a <= 0: return
    dy = (1-a)*14
    c.set_source_rgba(0, 0, 0, 0.05*a); rr(c, x+2, CY+6+dy, CW, CH, 18); c.fill()
    c.set_source_rgba(1, 1, 1, a); rr(c, x, CY+dy, CW, CH, 18); c.fill()
    c.set_source_rgba(*(GREEN if clean_mode else LINE), a); c.set_line_width(1.6 if clean_mode else 1.2); rr(c, x, CY+dy, CW, CH, 18); c.stroke()
    font(c, 12.5, True); c.set_source_rgba(*(GREEN if clean_mode else MUTED), a); c.move_to(x+24, CY+34+dy); c.show_text(title)
    font(c, 13); c.set_source_rgba(*MUTED, a); c.move_to(x+24, CY+54+dy); c.show_text(sub)
    font(c, 15.5, mono=True)
    for i, line in enumerate(lines):
        y = CY+86+i*27+dy; cx = x+24
        # split the line into plain and private or replaced parts
        parts, rest = [], line
        while rest:
            hits = [(rest.find(p), p) for p in private if p in rest]
            if not hits: parts.append((rest, False)); break
            k, p = min(hits); 
            if k: parts.append((rest[:k], False))
            parts.append((p, True)); rest = rest[k+len(p):]
        for text, special in parts:
            ext = c.text_extents(text); w = ext[4]
            if special:
                if clean_mode:
                    c.set_source_rgba(*GREEN, 0.14*a); rr(c, cx-3, y-17, w+6, 24, 6); c.fill(); c.set_source_rgba(*GREEN, a)
                else:
                    blink = 0.5 + 0.5*math.sin(t*7) if 2.0 < t < 3.6 else 1
                    c.set_source_rgba(*RED, 0.12*a*blink); rr(c, cx-3, y-17, w+6, 24, 6); c.fill()
                    c.set_source_rgba(*RED, a); c.set_line_width(2); c.move_to(cx, y+5); c.line_to(cx+w, y+5); c.stroke(); c.set_source_rgba(*RED, a)
            else:
                c.set_source_rgba(*INK, a)
            c.move_to(cx, y); c.show_text(text); cx += w
    photo(c, x+24, CY+184+dy, not clean_mode, a)

def frame(t):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(s)
    c.set_source_rgb(*PAPER); c.paint()
    card(c, LX, 'IN JIRA', 'What the manager wrote, with a photo', SHOWN, PRIVATE, 0.3, t, False)
    card(c, RX, 'SENT TO GEMINI', 'The same report after the privacy layer', CLEAN, ['[mention]', '[phone]', '[email]'], 6.0, t, True)
    # the layer in the middle
    my = CY + CH/2
    a = ease(seg(t, 1.0, 1.6))
    c.set_source_rgba(*LINE, a); c.set_line_width(2); c.set_dash([6, 6]); c.move_to(LX+CW+10, my); c.line_to(RX-10, my); c.stroke(); c.set_dash([])
    pulse = seg(t, 3.8, 5.6)
    glow = math.sin(pulse*math.pi)
    c.set_source_rgba(*OR, 0.18*glow); c.arc(MX, my, 62 + 18*glow, 0, 2*math.pi); c.fill()
    c.set_source_rgba(*OR, a); c.arc(MX, my, 52, 0, 2*math.pi); c.fill()
    # shield
    c.set_source_rgba(1, 1, 1, a); c.move_to(MX, my-24); c.curve_to(MX+12, my-17, MX+20, my-16, MX+22, my-15)
    c.curve_to(MX+22, my+6, MX+12, my+18, MX, my+25); c.curve_to(MX-12, my+18, MX-22, my+6, MX-22, my-15)
    c.curve_to(MX-20, my-16, MX-12, my-17, MX, my-24); c.fill()
    c.set_source_rgba(*OR, a); c.set_line_width(3.2); c.move_to(MX-9, my); c.line_to(MX-2, my+8); c.line_to(MX+10, my-7); c.stroke()
    font(c, 14.5, True); c.set_source_rgba(*INK, a); e = c.text_extents('Privacy layer'); c.move_to(MX-e[4]/2, my+84); c.show_text('Privacy layer')
    font(c, 12.5); c.set_source_rgba(*MUTED, a); e = c.text_extents('src/domain/privacy.js'); c.move_to(MX-e[4]/2, my+104); c.show_text('src/domain/privacy.js')
    # a packet travels from the report through the layer to Gemini
    for k0, k1, x0, x1 in [(3.6, 4.4, LX+CW+10, MX-56), (5.2, 6.0, MX+56, RX-10)]:
        k = ease(seg(t, k0, k1))
        if 0 < k < 1:
            x = x0 + (x1-x0)*k
            c.set_source_rgba(*(RED if x0 < MX else GREEN), 0.9); rr(c, x-14, my-10, 28, 20, 5); c.fill()
    # what never leaves Atlassian
    b = ease(seg(t, 6.8, 7.4))
    NEVER = ['phone numbers', 'emails', 'card numbers', 'people tagged in Jira', 'photo GPS, camera, time', 'the Hiring page']
    y = CY + CH + 30
    font(c, 13, True); c.set_source_rgba(*GREEN, b); c.move_to(40, y+22); c.show_text('NEVER SENT TO GEMINI')
    x = 206
    for i, n in enumerate(NEVER):
        k = ease(seg(t, 6.9 + i*0.18, 7.3 + i*0.18))
        font(c, 13, True); w = c.text_extents(n)[4] + 40
        c.set_source_rgba(*GREEN, 0.10*k); rr(c, x, y+(1-k)*8, w, 34, 17); c.fill()
        c.set_source_rgba(*GREEN, k); c.set_line_width(2.2); cx, cy = x+16, y+17+(1-k)*8
        c.move_to(cx-5, cy); c.line_to(cx-1, cy+4); c.line_to(cx+6, cy-4); c.stroke()
        c.move_to(x+27, y+22+(1-k)*8); c.show_text(n); x += w + 8
    end = 1 - seg(t, T-0.4, T)
    img = np.frombuffer(s.get_data(), np.uint8).reshape(H, W, 4)[..., :3].copy()
    if end < 1:
        img = cv2.addWeighted(img, end, np.full_like(img, [int(PAPER[2]*255), int(PAPER[1]*255), int(PAPER[0]*255)]), 1-end, 0)
    return img

if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        for t in map(float, sys.argv[2:]): cv2.imwrite(f'still-{t:.1f}.png', frame(t))
    else:
        out = sys.argv[1]; tmp = out[:-4] + '.tmp.mp4'
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                              '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', tmp], stdin=subprocess.PIPE)
        for i in range(int(T*FPS)): p.stdin.write(frame(i/FPS).tobytes())
        p.stdin.close()
        if p.wait() == 0: os.replace(tmp, out)
        print('Wrote', out)
