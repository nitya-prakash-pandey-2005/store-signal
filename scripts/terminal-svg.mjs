/**
 * Draws docs/images/redteam.svg: a terminal that runs `npm run redteam`.
 * The lines come from the real run, so the picture cannot drift from the
 * numbers. test/terminal-svg.test.js checks that.
 *
 *   node scripts/terminal-svg.mjs
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { report, runAttacks } from './attacks.mjs';

const CYCLE = 14; // seconds for one loop
const TYPE_END = 1.6;
const FIRST_LINE = 2.1;
const STEP = 0.32;
const LINE = 23;
const TOP = 74;
const LEFT = 28;
const WIDTH = 920;

const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (seconds) => `${((100 * seconds) / CYCLE).toFixed(2)}%`;

function styled(line) {
  const row = line.match(/^(\s+)(.+?)(\s+\d+ attacks\s+\d+ runs\s+)(0 got through)$/);
  if (row) {
    return `<tspan class="kind">${esc(row[1] + row[2])}</tspan><tspan class="dim">${esc(row[3])}</tspan><tspan class="ok">${esc(row[4])}</tspan>`;
  }
  const total = line.match(/^(Got the app to do something it must not: )(.+)$/);
  if (total) return `<tspan class="strong">${esc(total[1])}</tspan><tspan class="ok big">${esc(total[2])}</tspan>`;
  if (line.startsWith('Filed')) return `<tspan class="dim">${esc(line)}</tspan>`;
  return `<tspan class="head">${esc(line)}</tspan>`;
}

export function terminalSvg(lines) {
  const height = TOP + lines.length * LINE + 26;
  const keyframes = [];
  const rows = lines.map((line, i) => {
    const show = FIRST_LINE + i * STEP;
    keyframes.push(`@keyframes l${i}{0%,${pct(show)}{opacity:0;transform:translateY(4px)}${pct(show + 0.25)},${pct(CYCLE - 0.6)}{opacity:1;transform:none}100%{opacity:0}}`);
    const y = TOP + (i + 1) * LINE;
    return `<text x="${LEFT}" y="${y}" class="t" style="animation:l${i} ${CYCLE}s infinite">${styled(line)}</text>`;
  });
  const end = FIRST_LINE + lines.length * STEP;
  const promptWidth = 135;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="Terminal running npm run redteam. ${esc(lines.filter(Boolean).join(' '))}">
<style>
.t{font:14px ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;white-space:pre;fill:#1f2937}
.head{fill:#1f2937}.kind{fill:#374151}.dim{fill:#6b7280}.ok{fill:#15803d;font-weight:700}.strong{font-weight:700}.big{font-size:15px}
.prompt{fill:#9a3412;font-weight:700}
@keyframes type{0%{transform:translateX(0)}${pct(TYPE_END)},100%{transform:translateX(${promptWidth}px)}}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes hide{0%,${pct(FIRST_LINE)}{opacity:1}${pct(FIRST_LINE + 0.01)},${pct(CYCLE - 0.3)}{opacity:0}100%{opacity:1}}
@keyframes badge{0%,${pct(end)}{opacity:0}${pct(end + 0.4)},${pct(CYCLE - 0.6)}{opacity:1}100%{opacity:0}}
${keyframes.join('\n')}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="12" fill="#fbfaf8" stroke="#e5e1da"/>
<path d="M12.5 0.5h${WIDTH - 25}a12 12 0 0 1 12 12v27.5h-${WIDTH - 1}v-27.5a12 12 0 0 1 12-12z" fill="#f1ede7"/>
<circle cx="24" cy="20" r="6" fill="#f87171"/><circle cx="44" cy="20" r="6" fill="#fbbf24"/><circle cx="64" cy="20" r="6" fill="#34d399"/>
<text x="${WIDTH / 2}" y="25" text-anchor="middle" class="t" style="font-size:13px;fill:#6b7280">store-signal — npm run redteam</text>
<g style="animation:badge ${CYCLE}s infinite"><rect x="${WIDTH - 190}" y="54" width="162" height="28" rx="14" fill="#dcfce7" stroke="#86efac"/><text x="${WIDTH - 109}" y="73" text-anchor="middle" class="t" style="font-size:13px;font-weight:700;fill:#15803d">0 of 90 got through</text></g>
<text x="${LEFT}" y="${TOP}" class="t"><tspan class="prompt">$ </tspan>npm run redteam</text>
<rect x="${LEFT + 16}" y="${TOP - 16}" width="${promptWidth}" height="22" fill="#fbfaf8" style="animation:type ${CYCLE}s steps(15,end) infinite"/>
<g style="animation:hide ${CYCLE}s infinite"><g style="animation:type ${CYCLE}s steps(15,end) infinite"><rect x="${LEFT + 17}" y="${TOP - 14}" width="9" height="18" fill="#9a3412" style="animation:blink 1s steps(1) infinite"/></g></g>
${rows.join('\n')}
</svg>
`;
}

async function main() {
  const svg = terminalSvg(report(await runAttacks()));
  writeFileSync(new URL('../docs/images/redteam.svg', import.meta.url), svg);
  console.log('Wrote docs/images/redteam.svg');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
