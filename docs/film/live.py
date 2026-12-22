"""Draws docs/images/live.svg: the LIVE banner that links to the install page. Plain SVG with CSS animation.

    python docs/film/live.py
"""
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images', 'live.svg')
W, H = 620, 72
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="Live: Store Signal runs in production on Atlassian Forge. Install it.">
<style>
text{{font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}}
.ring{{fill:none;stroke:#4ADE80;stroke-width:2;transform-origin:44px 36px;animation:ring 1.8s ease-out infinite}}
.ring2{{animation-delay:.9s}}
@keyframes ring{{0%{{transform:scale(1);opacity:.9}}100%{{transform:scale(2.6);opacity:0}}}}
.dot{{fill:#22C55E;animation:beat 1.8s ease-in-out infinite;transform-origin:44px 36px}}
@keyframes beat{{0%,100%{{transform:scale(1)}}50%{{transform:scale(1.15)}}}}
.shine{{animation:shine 3.6s ease-in-out infinite}}
@keyframes shine{{0%{{transform:translateX(-160px)}}60%,100%{{transform:translateX({W + 40}px)}}}}
.arrow{{animation:nudge 1.8s ease-in-out infinite}}
@keyframes nudge{{0%,100%{{transform:translateX(0)}}50%{{transform:translateX(5px)}}}}
</style>
<defs>
<linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#14532D"/><stop offset="1" stop-color="#166534"/></linearGradient>
<linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="c"><rect x="2" y="2" width="{W - 4}" height="{H - 4}" rx="34"/></clipPath>
</defs>
<rect x="2" y="2" width="{W - 4}" height="{H - 4}" rx="34" fill="url(#g)" stroke="#22C55E" stroke-width="2"/>
<g clip-path="url(#c)"><rect class="shine" x="0" y="0" width="120" height="{H}" fill="url(#s)"/></g>
<circle class="ring" cx="44" cy="36" r="9"/><circle class="ring ring2" cx="44" cy="36" r="9"/>
<circle class="dot" cx="44" cy="36" r="9"/>
<text x="70" y="44" font-size="22" font-weight="800" fill="#FFFFFF" letter-spacing="3">LIVE</text>
<line x1="140" y1="20" x2="140" y2="52" stroke="#4ADE80" stroke-opacity=".5"/>
<text x="158" y="33" font-size="15.5" font-weight="700" fill="#FFFFFF">Running in production on Atlassian Forge</text>
<text x="158" y="53" font-size="13" fill="#BBF7D0">Jira and Confluence · Rovo agent · click to install on your site</text>
<g class="arrow"><rect x="{W - 132}" y="18" width="110" height="36" rx="18" fill="#22C55E"/>
<text x="{W - 77}" y="41.5" font-size="15" font-weight="800" text-anchor="middle" fill="#052E16">Install →</text></g>
</svg>
'''
open(OUT, 'w').write(svg); print('Wrote', OUT)
