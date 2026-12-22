"""Draws docs/images/agent-tree.svg: the Store Signal agent, its six jobs and all 24 actions as a tree.

The action names and the MCP list come from manifest.yml, so the tree cannot drift from the app.
test/agent-tree.test.js checks that every action in the manifest is drawn exactly once.

    python docs/film/tree.py
"""
import os, yaml

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'docs', 'images', 'agent-tree.svg')
mod = yaml.safe_load(open(os.path.join(ROOT, 'manifest.yml')))['modules']
ACTIONS = {a['key']: a for a in mod['action']}
MCP = set(mod['rovo:mcp'][0]['tools'])

JOBS = [
    ('What to do now', 'Answers for your role', ['get-my-work', 'get-network-status', 'get-ticket', 'check-store', 'find-guide']),
    ('A store needs something', 'Stock, staff, equipment', ['find-nearby-help', 'report-shortage', 'reply-to-request', 'update-stock', 'settle-request']),
    ('Something is wrong', 'Unsafe food, broken things', ['report-problem', 'request-replacement', 'close-problem']),
    ('Alerts and reports', 'For the whole chain', ['send-alert', 'confirm-alert', 'get-insights', 'publish-report']),
    ('Machines and calendar', 'Services and visits', ['get-calendar', 'book-maintenance', 'finish-maintenance', 'add-to-calendar']),
    ('Hiring', 'Candidate to first week', ['start-hiring', 'plan-interview', 'finish-onboarding']),
]
assert sorted(k for _, _, ks in JOBS for k in ks) == sorted(ACTIONS), 'every action must be in exactly one job'

OR, INK, MUTED, LINE, PAPER, SOFT, GREEN, BLUE = '#C2410C', '#1C1917', '#6B635C', '#D9D1C5', '#FBF8F3', '#FCEBE2', '#15803D', '#1D4ED8'
def esc(t): return t.replace('&', '&amp;').replace('<', '&lt;')

ROW, GAP, TOP = 34, 26, 128
W = 1200
H = TOP + sum(len(ks) for _, _, ks in JOBS) * ROW + (len(JOBS) - 1) * GAP + 70
out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="The Store Signal agent and its 24 actions. '
       + ' '.join(f'{j}: ' + ', '.join(ACTIONS[k]['name'] for k in ks) + '.' for j, _, ks in JOBS) + '">',
       '<style>text{font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}</style>',
       f'<rect width="{W}" height="{H}" rx="16" fill="{PAPER}"/>',
       f'<text x="40" y="52" font-size="15" font-weight="700" letter-spacing="1.2" fill="{MUTED}">ONE AGENT, SIX JOBS, 24 ACTIONS</text>']
# key
kx = 40
for label, fill, stroke, col in [('reads only', '#fff', LINE, MUTED), ('changes something: you confirm first', SOFT, '#F2C4AE', OR)]:
    out.append(f'<rect x="{kx}" y="70" width="18" height="18" rx="5" fill="{fill}" stroke="{stroke}"/>')
    out.append(f'<text x="{kx+26}" y="84" font-size="13.5" fill="{col}">{label}</text>'); kx += 26 + len(label)*7.4 + 26
out.append(f'<rect x="{kx}" y="71" width="38" height="16" rx="8" fill="#E8EEFC"/><text x="{kx+19}" y="83.5" font-size="10.5" font-weight="700" text-anchor="middle" fill="{BLUE}">MCP</text>')
out.append(f'<text x="{kx+46}" y="84" font-size="13.5" fill="{MUTED}">also a tool for other AI assistants</text>'); kx += 46 + 250
out.append(f'<rect x="{kx}" y="71" width="86" height="16" rx="8" fill="#F1ECE4"/><text x="{kx+43}" y="83.5" font-size="10.5" font-weight="700" text-anchor="middle" fill="{INK}">HEAD OFFICE</text>')
out.append(f'<text x="{kx+94}" y="84" font-size="13.5" fill="{MUTED}">only head office</text>')

y, jobs = TOP, []
for job, sub, keys in JOBS:
    ys = [y + i*ROW for i in range(len(keys))]; jobs.append((job, sub, keys, ys)); y = ys[-1] + ROW + GAP
mid = lambda ys: (ys[0] + ys[-1]) / 2
RX, JX, AX = 40, 300, 640
root_y = (mid(jobs[0][3]) + mid(jobs[-1][3])) / 2
# root
out.append(f'<rect x="{RX}" y="{root_y-46}" width="200" height="92" rx="16" fill="{INK}"/>')
out.append(f'<text x="{RX+100}" y="{root_y-10}" font-size="20" font-weight="800" text-anchor="middle" fill="#fff">Store Signal</text>')
out.append(f'<text x="{RX+100}" y="{root_y+14}" font-size="13" text-anchor="middle" fill="#E7E1D8">one agent in Rovo</text>')
out.append(f'<text x="{RX+100}" y="{root_y+33}" font-size="13" text-anchor="middle" fill="#E7E1D8">for every role</text>')
for job, sub, keys, ys in jobs:
    jy = mid(ys)
    out.append(f'<path d="M{RX+200},{root_y} C{RX+250},{root_y} {JX-50},{jy} {JX},{jy}" fill="none" stroke="{LINE}" stroke-width="2"/>')
    out.append(f'<rect x="{JX}" y="{jy-26}" width="250" height="52" rx="12" fill="#fff" stroke="{OR}" stroke-width="1.6"/>')
    out.append(f'<text x="{JX+18}" y="{jy-3}" font-size="16.5" font-weight="700" fill="{INK}">{esc(job)}</text>')
    out.append(f'<text x="{JX+18}" y="{jy+16}" font-size="12.5" fill="{MUTED}">{esc(sub)} · {len(keys)} actions</text>')
    for k, ay in zip(keys, ys):
        a = ACTIONS[k]; writes = a['actionVerb'] != 'GET'
        out.append(f'<path d="M{JX+250},{jy} C{JX+300},{jy} {AX-40},{ay} {AX},{ay}" fill="none" stroke="{LINE}" stroke-width="1.5"/>')
        out.append(f'<rect x="{AX}" y="{ay-13}" width="300" height="26" rx="7" fill="{SOFT if writes else "#fff"}" stroke="{"#F2C4AE" if writes else LINE}"/>')
        out.append(f'<text x="{AX+12}" y="{ay+5}" font-size="14" font-weight="600" fill="{OR if writes else INK}">{esc(a["name"])}</text>')
        bx = AX + 312
        if k in MCP:
            out.append(f'<rect x="{bx}" y="{ay-8}" width="38" height="16" rx="8" fill="#E8EEFC"/><text x="{bx+19}" y="{ay+4.5}" font-size="10.5" font-weight="700" text-anchor="middle" fill="{BLUE}">MCP</text>'); bx += 46
        if 'Head office only' in (a.get('description') or ''):
            out.append(f'<rect x="{bx}" y="{ay-8}" width="86" height="16" rx="8" fill="#F1ECE4"/><text x="{bx+43}" y="{ay+4.5}" font-size="10.5" font-weight="700" text-anchor="middle" fill="{INK}">HEAD OFFICE</text>')
reads = sum(1 for a in ACTIONS.values() if a['actionVerb'] == 'GET')
out.append(f'<text x="40" y="{H-28}" font-size="13" fill="{MUTED}">Drawn from manifest.yml: {reads} actions only read, {len(ACTIONS)-reads} change something and show a "Please review" card first, {len(MCP)} are also MCP tools.</text>')
out.append('</svg>')
open(OUT, 'w').write('\n'.join(out) + '\n'); print('Wrote', OUT, H)
