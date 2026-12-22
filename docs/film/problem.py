"""Draws docs/images/problem.svg: three numbers on why store support breaks down in restaurant chains.

Every number comes from a public source, named under each panel and listed in the README:
  CDC, Foodborne Disease Outbreaks, 2018 annual summary
  National Restaurant Association, operator survey, November 2021
  USDA estimate as cited by FoodPrint, and ReFED

    python docs/film/problem.py
"""
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images', 'problem.svg')
W, H = 1200, 520
OR, INK, MUTED, LINE, PAPER, SOFT = '#C2410C', '#1C1917', '#6B635C', '#E7E1D8', '#FBF8F3', '#F3D9CC'

PANELS = [
    dict(big='68%', head='of US food outbreaks traced to one kitchen: a restaurant', sub='Restaurants were where the food was made in 68% of US outbreaks with one known place of preparation.',
         value=68, src='CDC, foodborne outbreaks, 2018', fix='Store Signal joins reports of one batch from two stores into one incident.'),
    dict(big='96%', head='of operators ran short of key food', sub='Almost every US restaurant operator had supply delays or shortages of key food or drink items. 8 in 10 also waited on equipment.',
         value=96, src='National Restaurant Association, Nov 2021', fix='Store Signal asks the nearest store with stock to spare.'),
    dict(big='4–10%', head='of food bought is wasted in the kitchen', sub='Of the food US restaurants buy, 4 to 10% is thrown away before it reaches a customer.',
         value=10, src='USDA estimate, via FoodPrint', fix='Store Signal moves stock above a store\u2019s minimum to a store that needs it.'),
]

def wrap(text, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        if len(cur) + len(w) + 1 > width: lines.append(cur); cur = w
        else: cur = (cur + ' ' + w).strip()
    return lines + [cur]

def esc(t): return t.replace('&', '&amp;').replace('<', '&lt;')

parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="Why it matters. '
         + ' '.join(f"{p['big']} {p['head']}. {p['sub']} Source: {p['src']}." for p in PANELS) + '">',
         '<style>text{font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}</style>',
         f'<rect width="{W}" height="{H}" rx="16" fill="{PAPER}"/>',
         f'<text x="40" y="54" font-size="15" font-weight="700" letter-spacing="1.2" fill="{MUTED}">THE SAME GAPS, IN THE UNITED STATES</text>']
pw, gap, x0, y0 = 360, 20, 40, 80
for i, p in enumerate(PANELS):
    x = x0 + i*(pw+gap)
    parts.append(f'<rect x="{x}" y="{y0}" width="{pw}" height="400" rx="14" fill="#fff" stroke="{LINE}"/>')
    parts.append(f'<text x="{x+28}" y="{y0+84}" font-size="62" font-weight="800" fill="{OR}">{esc(p["big"])}</text>')
    for j, line in enumerate(wrap(p['head'], 30)):
        parts.append(f'<text x="{x+28}" y="{y0+120+j*24}" font-size="19" font-weight="700" fill="{INK}">{esc(line)}</text>')
    # bar out of 100
    by = y0 + 172; bw = pw - 56
    parts.append(f'<rect x="{x+28}" y="{by}" width="{bw}" height="14" rx="7" fill="{SOFT}" opacity="0.55"/>')
    parts.append(f'<rect x="{x+28}" y="{by}" width="{bw*p["value"]/100:.1f}" height="14" rx="7" fill="{OR}"/>')
    if i == 2:
        parts.append(f'<rect x="{x+28+bw*0.04:.1f}" y="{by}" width="{bw*0.06:.1f}" height="14" fill="#fff" opacity="0.45"/>')
    parts.append(f'<text x="{x+28}" y="{by+34}" font-size="12" fill="{MUTED}">0</text><text x="{x+pw-28}" y="{by+34}" font-size="12" text-anchor="end" fill="{MUTED}">100%</text>')
    for j, line in enumerate(wrap(p['sub'], 42)):
        parts.append(f'<text x="{x+28}" y="{by+66+j*21}" font-size="15" fill="{MUTED}">{esc(line)}</text>')
    fy = y0 + 318
    parts.append(f'<line x1="{x+28}" y1="{fy}" x2="{x+pw-28}" y2="{fy}" stroke="{LINE}"/>')
    for j, line in enumerate(wrap(p['fix'], 40)):
        parts.append(f'<text x="{x+28}" y="{fy+26+j*20}" font-size="14.5" font-weight="600" fill="{INK}">{esc(line)}</text>')
    parts.append(f'<text x="{x+28}" y="{y0+386}" font-size="12" fill="{MUTED}">Source: {esc(p["src"])}</text>')
parts.append('</svg>')
open(OUT, 'w').write('\n'.join(parts) + '\n')
print('Wrote', OUT)
