"""Draws docs/images/old-way.svg: the old way of getting stock from another store, next to Store Signal.

  Old way: 35 minutes to an hour, as Quinckle restaurant owners told us.
  Store Signal: measured. Reading a text report and ranking all 120 stores takes about 0.5 ms
    (scripts/accuracy.mjs messages, text rules only). Reading a photo with AI adds a few seconds.
  Lost sales: owners told us a big restaurant can lose lakhs of rupees.
  4% of sales lost when shoppers cannot find a product (GMA, FMI and CIES study, 2002).
    It is a retail figure, not a restaurant one, and the chart says so.

    python docs/film/oldway.py
"""
import math, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images', 'old-way.svg')
W, H = 1200, 560
OR, INK, MUTED, LINE, PAPER, SOFT, GREEN = '#C2410C', '#1C1917', '#6B635C', '#E7E1D8', '#FBF8F3', '#F3D9CC', '#15803D'

def esc(t): return t.replace('&', '&amp;').replace('<', '&lt;')

def arc(cx, cy, r, a0, a1):
    """Path for a ring arc from fraction a0 to a1 of a full turn, starting at 12 o'clock."""
    if a1 - a0 >= 0.9999: a1 = a0 + 0.9999
    p = lambda f: (cx + r*math.sin(2*math.pi*f), cy - r*math.cos(2*math.pi*f))
    (x0, y0), (x1, y1) = p(a0), p(a1)
    big = 1 if a1 - a0 > 0.5 else 0
    return f'M{x0:.1f},{y0:.1f} A{r},{r} 0 {big} 1 {x1:.1f},{y1:.1f}'

def ring(cx, cy, r, parts, ticks=False):
    out = [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{SOFT}" stroke-opacity="0.55" stroke-width="22"/>']
    if ticks:
        for m in range(0, 60, 5):
            a = 2*math.pi*m/60
            x0, y0 = cx + (r-20)*math.sin(a), cy - (r-20)*math.cos(a)
            x1, y1 = cx + (r-28)*math.sin(a), cy - (r-28)*math.cos(a)
            out.append(f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{LINE}" stroke-width="2"/>')
    for a0, a1, col, op in parts:
        out.append(f'<path d="{arc(cx, cy, r, a0, a1)}" fill="none" stroke="{col}" stroke-opacity="{op}" stroke-width="22" stroke-linecap="butt"/>')
    return out

def wrap(text, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        if len(cur) + len(w) + 1 > width: lines.append(cur); cur = w
        else: cur = (cur + ' ' + w).strip()
    return lines + [cur]

PANELS = [
    dict(kicker='THE OLD WAY', big='35–60', unit='minutes', col=OR,
         rings=[(0, 35/60, OR, 1), (35/60, 1, OR, 0.38)], ticks=True,
         head='to get stock from another store by phone',
         sub='Call around, wait for someone to pick up, call again. Nothing records who said yes.',
         src='Restaurant owners on Quinckle, our POS'),
    dict(kicker='WITH STORE SIGNAL', big='< 1', unit='second', col=GREEN,
         rings=[(0, 0.012, GREEN, 1)], ticks=True,
         head='to read the report and pick the store to ask',
         sub='About 0.5 ms for a written report across all 120 stores. A photo read by AI adds a few seconds. Then that store says yes in Jira.',
         src='Measured on our 50 test messages'),
    dict(kicker='WHAT IT COSTS', big='4%', unit='of sales', col=OR,
         rings=[(0, 0.04, OR, 1)], ticks=False,
         head='of a shop\u2019s sales lost to empty shelves',
         sub='For a big restaurant, owners told us the loss can run into lakhs of rupees: customers walk out and some leave a bad review.',
         src='Shop study by GMA, FMI and CIES, 2002'),
]

label = ' '.join(f"{p['kicker']}: {p['big']} {p['unit']} {p['head']}. {p['sub']} Source: {p['src']}." for p in PANELS)
parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{esc(label)}">',
         '<style>text{font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}</style>',
         f'<rect width="{W}" height="{H}" rx="16" fill="{PAPER}"/>',
         f'<text x="40" y="54" font-size="15" font-weight="700" letter-spacing="1.2" fill="{MUTED}">ONE STORE RUNS OUT: THE OLD WAY AND STORE SIGNAL</text>']
pw, gap, x0, y0 = 360, 20, 40, 80
for i, p in enumerate(PANELS):
    x = x0 + i*(pw+gap)
    parts.append(f'<rect x="{x}" y="{y0}" width="{pw}" height="440" rx="14" fill="#fff" stroke="{LINE}"/>')
    parts.append(f'<text x="{x+28}" y="{y0+40}" font-size="12.5" font-weight="700" letter-spacing="1.1" fill="{p["col"]}">{p["kicker"]}</text>')
    cx, cy, r = x + pw/2, y0 + 150, 84
    parts += ring(cx, cy, r, p['rings'], p['ticks'])
    parts.append(f'<text x="{cx}" y="{cy+8}" font-size="40" font-weight="800" text-anchor="middle" fill="{p["col"]}">{esc(p["big"])}</text>')
    parts.append(f'<text x="{cx}" y="{cy+32}" font-size="15" font-weight="600" text-anchor="middle" fill="{MUTED}">{p["unit"]}</text>')
    if p['ticks']:
        parts.append(f'<text x="{x+pw-28}" y="{y0+40}" font-size="11.5" text-anchor="end" fill="{MUTED}">ring = one hour</text>')
    ty = y0 + 282
    for j, line in enumerate(wrap(p['head'], 34)):
        parts.append(f'<text x="{x+28}" y="{ty+j*23}" font-size="18" font-weight="700" fill="{INK}">{esc(line)}</text>')
    sy = ty + 23*len(wrap(p['head'], 34)) + 10
    for j, line in enumerate(wrap(p['sub'], 44)):
        parts.append(f'<text x="{x+28}" y="{sy+j*20}" font-size="14.5" fill="{MUTED}">{esc(line)}</text>')
    parts.append(f'<text x="{x+28}" y="{y0+418}" font-size="12" fill="{MUTED}">Source: {esc(p["src"])}</text>')
parts.append('</svg>')
open(OUT, 'w').write('\n'.join(parts) + '\n')
print('Wrote', OUT)
