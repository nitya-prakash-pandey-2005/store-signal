"""Draws docs/images/rovo-heading.svg: the heading "The agent in Rovo", typed letter by letter.

Plain SVG with CSS animation, so GitHub plays it without JavaScript. It types, waits, and types again.
The background is clear, so it fits GitHub's light and dark pages.

    python docs/film/typewriter.py
"""
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images', 'rovo-heading.svg')
TEXT = 'The agent in Rovo'
SIZE, CW = 40, 24.0            # font size and width of one monospace character (0.6 em)
START, STEP, HOLD = 0.4, 0.11, 3.2
T = START + len(TEXT) * STEP + HOLD
W, H = int(len(TEXT) * CW + 40), 64
pct = lambda s: f'{100 * s / T:.2f}%'

css = [f'text{{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:{SIZE}px;font-weight:700;fill:#C2410C}}',
       '@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}',
       '.cur{fill:#C2410C;animation:blink 0.9s steps(1) infinite}']
chars = []
for i, ch in enumerate(TEXT):
    at = START + i * STEP
    css.append(f'.c{i}{{opacity:0;animation:c{i} {T:.2f}s infinite}}@keyframes c{i}{{0%,{pct(at - 0.001)}{{opacity:0}}{pct(at)},{pct(T - 0.25)}{{opacity:1}}100%{{opacity:0}}}}')
    if ch != ' ':
        chars.append(f'<text class="c{i}" x="{4 + i * CW:.1f}" y="46">{ch}</text>')
# the cursor jumps one character to the right as each letter appears
moves = ''.join(f'{pct(START + i * STEP)}{{transform:translateX({(i + 1) * CW:.1f}px)}}' for i in range(len(TEXT)))
css.append(f'.move{{animation:move {T:.2f}s steps(1) infinite}}@keyframes move{{0%{{transform:translateX(0)}}{moves}{pct(T - 0.25)}{{transform:translateX({len(TEXT) * CW:.1f}px)}}100%{{transform:translateX(0)}}}}')
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="{TEXT}">',
       f'<style>{"".join(css)}</style>', *chars,
       '<g class="move"><rect class="cur" x="6" y="14" width="4" height="40" rx="1"/></g>', '</svg>']
open(OUT, 'w').write('\n'.join(svg) + '\n')
print('Wrote', OUT, f'{T:.1f}s loop')
