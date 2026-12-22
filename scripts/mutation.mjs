#!/usr/bin/env node
// Mutation testing for src/domain/*.js with no extra dependencies.
//
// How it works:
//   1. Copy the repo (minus node_modules, .git and website/) into a fresh temp
//      dir under os.tmpdir(); node_modules is linked (junction), not copied.
//   2. For every src/domain/*.js file, blank out comments, strings, template
//      text and regex literals, then generate mutants by simple deterministic
//      rewrites of the remaining code (relational/equality/logical/arithmetic
//      operator swaps, boolean literal flips, negated boolean returns, dropped
//      `!`, numeric literal n -> n+1).
//   3. Take an even, deterministic sample (--max, spread across files).
//   4. For each mutant: write it into the temp copy, reject it if
//      `node --check` fails (invalid, excluded from the score), then run only
//      the test files that import the module directly or transitively.
//      Non-zero exit = killed, zero exit = survived, over --timeout = timeout
//      (counted as killed, like Stryker). The file is restored afterwards.
//   5. Print a summary and write docs/mutation.md in the real repo.
//
// The real src/ and test/ are never written to.
//
// Usage: node scripts/mutation.mjs [--max 300] [--timeout 10000]
//        [--only trace,recall | --files trace.js,recall.js] [--concurrency 4]
//        [--report docs/mutation.md] [--survivors out.json] [--keep]
//
// --files is an alias of --only (names with or without .js).
// --report sets where the Markdown report goes (relative to the repo root);
//   pass --report none to skip writing it (useful for targeted runs).
// --survivors writes every surviving mutant (not just the 20 listed) as JSON.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : dflt;
};
const MAX = Number(opt('max', 300));
const TIMEOUT = Number(opt('timeout', 10000));
const CONCURRENCY = Number(opt('concurrency', 4));
const ONLY_RAW = opt('only', '') || opt('files', '');
const ONLY = ONLY_RAW ? ONLY_RAW.split(',').map((s) => path.basename(s.trim()).replace(/\.js$/, '')).filter(Boolean) : null;
const REPORT = opt('report', path.join('docs', 'mutation.md'));
const SURVIVORS_JSON = opt('survivors', '');
const KEEP = args.includes('--keep');

const started = Date.now();
const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- copy repo
const SKIP_DIRS = new Set(['node_modules', '.git', 'website', '.check', 'dist', 'coverage']);
function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'store-signal-mutation-'));
copyTree(ROOT, TMP);
fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(TMP, 'node_modules'), 'junction');
const dashModules = path.join(ROOT, 'static', 'dashboard', 'node_modules');
if (fs.existsSync(dashModules) && fs.existsSync(path.join(TMP, 'static', 'dashboard'))) {
  fs.symlinkSync(dashModules, path.join(TMP, 'static', 'dashboard', 'node_modules'), 'junction');
}

function cleanup() {
  if (KEEP) return;
  try {
    // Remove junctions first so rmSync never follows them into the real repo.
    for (const j of [path.join(TMP, 'node_modules'), path.join(TMP, 'static', 'dashboard', 'node_modules')]) {
      try { fs.unlinkSync(j); } catch { try { fs.rmdirSync(j); } catch { /* not there */ } }
    }
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch { /* best effort */ }
}
process.on('SIGINT', () => { cleanup(); process.exit(130); });

// ------------------------------------------------------------ import graph
const IMPORT_RE = /(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g;
const graph = new Map(); // abs file -> Set(abs deps)
function depsOf(file) {
  if (graph.has(file)) return graph.get(file);
  const set = new Set();
  graph.set(file, set);
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return set; }
  for (const m of text.matchAll(IMPORT_RE)) {
    const dep = path.resolve(path.dirname(file), m[1]);
    if (/\.(m?js|jsx)$/.test(dep) && fs.existsSync(dep)) set.add(dep);
  }
  return set;
}
function closure(file) {
  const seen = new Set();
  const stack = [file];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const d of depsOf(f)) stack.push(d);
  }
  return seen;
}
const testDir = path.join(TMP, 'test');
const testFiles = fs.readdirSync(testDir).filter((f) => f.endsWith('.test.js')).sort()
  .map((f) => path.join(testDir, f));
const testClosure = new Map(testFiles.map((t) => [t, closure(t)]));
const testsFor = (abs) => testFiles.filter((t) => testClosure.get(t).has(abs));

// ------------------------------------------------------------------ masking
// Returns a copy of src where comments, string bodies, template text and
// regex bodies are blanked with spaces (newlines kept), so operator searches
// only see code. Offsets stay identical to the original.
const REGEX_PREV = new Set('(,=:[!&|?{};+-*%<>~^'.split(''));
const REGEX_KW = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else', 'do', 'yield', 'await', 'instanceof']);
function mask(src) {
  const out = src.split('');
  const n = src.length;
  const blank = (a, b) => { for (let k = a; k < b && k < n; k++) if (out[k] !== '\n') out[k] = ' '; };
  const tplStack = [];
  let depth = 0;
  let lastSig = '';
  let lastWord = '';
  let i = 0;
  const scanTemplate = (j) => {
    while (j < n) {
      const ch = src[j];
      if (ch === '\\') { blank(j, j + 2); j += 2; continue; }
      if (ch === '`') return j + 1;
      if (ch === '$' && src[j + 1] === '{') { tplStack.push(depth); return j + 2; }
      blank(j, j + 1);
      j++;
    }
    return j;
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; blank(i, j); i = j; continue; }
    if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; blank(i, j); i = j; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      blank(i + 1, j); i = j + 1; lastSig = c; continue;
    }
    if (c === '`') { i = scanTemplate(i + 1); lastSig = '`'; continue; }
    if (c === '/' && (lastSig === '' || REGEX_PREV.has(lastSig) || (lastSig === 'a' && REGEX_KW.has(lastWord)))) {
      let j = i + 1;
      let inClass = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) break;
        j++;
      }
      blank(i + 1, j);
      j++;
      while (j < n && /[a-z]/i.test(src[j])) j++;
      i = j; lastSig = ')'; continue;
    }
    if (/[A-Za-z0-9_$]/.test(c)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
      lastWord = src.slice(i, j); lastSig = 'a'; i = j; continue;
    }
    if (c === '{') depth++;
    if (c === '}') {
      if (tplStack.length && tplStack[tplStack.length - 1] === depth) {
        tplStack.pop(); i = scanTemplate(i + 1); lastSig = '`'; continue;
      }
      depth--;
    }
    if (!/\s/.test(c)) lastSig = c;
    i++;
  }
  return out.join('');
}

// ---------------------------------------------------------------- mutators
const KEYWORDS = new Set([...REGEX_KW, 'if', 'while', 'for', 'switch', 'const', 'let', 'var']);
function prevNonSpace(m, i) { let k = i - 1; while (k >= 0 && /\s/.test(m[k])) k--; return k; }
function nextNonSpace(m, i) { let k = i; while (k < m.length && /\s/.test(m[k])) k++; return k; }
function wordBefore(m, k) { let s = k; while (s >= 0 && /[A-Za-z0-9_$]/.test(m[s])) s--; return m.slice(s + 1, k + 1); }

function isBinaryOperand(src, m, start, end) {
  const p = prevNonSpace(m, start);
  const q = nextNonSpace(m, end);
  if (p < 0 || q >= m.length) return false;
  const pc = src[p];
  const qc = src[q];
  if (!/[A-Za-z0-9_$)\]]/.test(pc)) return false;
  if (/[A-Za-z_$]/.test(pc) && KEYWORDS.has(wordBefore(m, p))) return false;
  if (/['"`]/.test(qc) || /['"`]/.test(pc)) return false; // string concatenation
  if (/[eE]/.test(pc) && /\d/.test(src[p - 1] || '')) return false; // 1e+5
  return true;
}

function generate(src) {
  const m = mask(src);
  const muts = [];
  const add = (start, end, repl, op) => muts.push({ start, end, orig: src.slice(start, end), repl, op });
  const each = (re, fn) => { for (const x of m.matchAll(re)) fn(x.index, x[0]); };

  each(/===|!==/g, (i, t) => add(i, i + 3, t === '===' ? '!==' : '===', 'equality'));
  each(/(?<![=!<>])(==|!=)(?!=)/g, (i, t) => add(i, i + 2, t === '==' ? '!=' : '==', 'equality'));
  each(/(?<![<])<=(?!=)/g, (i) => add(i, i + 2, '<', 'relational'));
  each(/(?<![<])<(?![<=])/g, (i) => add(i, i + 1, '<=', 'relational'));
  each(/(?<![>=])>=/g, (i) => add(i, i + 2, '>', 'relational'));
  each(/(?<![=>])>(?![>=])/g, (i) => add(i, i + 1, '>=', 'relational'));
  each(/(?<![&])&&(?![&=])/g, (i) => add(i, i + 2, '||', 'logical'));
  each(/(?<![|])\|\|(?![|=])/g, (i) => add(i, i + 2, '&&', 'logical'));
  each(/(?<![+])\+(?![+=])/g, (i) => { if (isBinaryOperand(src, m, i, i + 1)) add(i, i + 1, '-', 'arithmetic'); });
  each(/(?<![-])-(?![-=>])/g, (i) => { if (isBinaryOperand(src, m, i, i + 1)) add(i, i + 1, '+', 'arithmetic'); });
  each(/(?<![.\w$])(true|false)(?![\w$])/g, (i, t) => add(i, i + t.length, t === 'true' ? 'false' : 'true', 'boolean'));
  each(/!(?!=)/g, (i) => add(i, i + 1, '', 'negation'));
  each(/(?<![\w.$])\d+(?:\.\d+)?(?![\w.$])/g, (i, t) => add(i, i + t.length, String(Number(t) + 1), 'number'));
  // return <boolean expression>  ->  return !(<expression>)
  each(/\breturn\s+/g, (i, t) => {
    const s = i + t.length;
    let j = s;
    let dp = 0;
    while (j < m.length) {
      const ch = m[j];
      if ('([{'.includes(ch)) dp++;
      else if (')]}'.includes(ch)) { if (dp === 0) break; dp--; }
      else if ((ch === ';' || ch === '\n') && dp === 0) break;
      j++;
    }
    const expr = m.slice(s, j).trim();
    if (!expr || expr.includes('=>') || expr.includes('?') || /^(true|false)$/.test(expr)) return;
    if (!/===|!==|[<>]=?|&&|\|\||^!/.test(expr)) return;
    const e = s + src.slice(s, j).trimEnd().length;
    add(s, e, `!(${src.slice(s, e)})`, 'return-negation');
  });
  muts.sort((a, b) => a.start - b.start || a.op.localeCompare(b.op));
  return muts;
}

const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

// ----------------------------------------------------------------- sampling
const domainDir = path.join(TMP, 'src', 'domain');
let domainFiles = fs.readdirSync(domainDir).filter((f) => f.endsWith('.js')).sort();
if (ONLY) domainFiles = domainFiles.filter((f) => ONLY.includes(f.replace(/\.js$/, '')));

const perFile = domainFiles.map((f) => {
  const abs = path.join(domainDir, f);
  const src = fs.readFileSync(abs, 'utf8');
  return { file: f, abs, src, all: generate(src), tests: testsFor(abs) };
});
const totalCandidates = perFile.reduce((s, x) => s + x.all.length, 0);

// Even quota per file; surplus from small files is redistributed.
const quota = new Map(perFile.map((x) => [x.file, 0]));
let left = Math.min(MAX, totalCandidates);
while (left > 0) {
  const open = perFile.filter((x) => quota.get(x.file) < x.all.length);
  if (!open.length) break;
  const share = Math.max(1, Math.floor(left / open.length));
  for (const x of open) {
    if (left <= 0) break;
    const add = Math.min(share, x.all.length - quota.get(x.file), left);
    quota.set(x.file, quota.get(x.file) + add);
    left -= add;
  }
}
for (const x of perFile) {
  const q = quota.get(x.file);
  x.sample = [];
  for (let k = 0; k < q; k++) x.sample.push(x.all[Math.floor(((k + 0.5) * x.all.length) / q)]);
}

// ---------------------------------------------------------------- execution
const runTests = (files) => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--test', `--test-concurrency=${CONCURRENCY}`, ...files.map((f) => path.relative(TMP, f))], {
    cwd: TMP, timeout: TIMEOUT, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  const ms = Date.now() - t0;
  if (r.error && r.error.code === 'ETIMEDOUT') return { status: 'timeout', ms };
  return { status: r.status === 0 ? 'pass' : 'fail', ms, out: (r.stdout || '') + (r.stderr || '') };
};
const syntaxOk = (abs) => spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8', windowsHide: true }).status === 0;

log(`Mutation run: ${domainFiles.length} domain files, ${totalCandidates} candidate mutants, sampling ${perFile.reduce((s, x) => s + x.sample.length, 0)}`);
log(`Temp copy: ${TMP}`);

const baselineCache = new Map();
const baselineOk = (t) => {
  if (!baselineCache.has(t)) baselineCache.set(t, runTests([t]).status === 'pass');
  return baselineCache.get(t);
};
const excludedAll = [];

const results = [];
for (const x of perFile) {
  const st = { file: x.file, tests: x.tests.length, candidates: x.all.length, killed: 0, survived: 0, timeout: 0, invalid: 0, noTests: 0, baseline: 'ok', survivors: [] };
  results.push(st);
  if (!x.sample.length) continue;
  if (!x.tests.length) {
    st.noTests = x.sample.length;
    st.survived = x.sample.length;
    for (const mu of x.sample) st.survivors.push({ ...mu, line: lineOf(x.src, mu.start), why: 'no test imports this module' });
    log(`${x.file}: no test imports it; ${x.sample.length} mutants count as survived`);
    continue;
  }
  // Baseline: drop test files that already fail on unmutated code (another
  // change may be in progress), so a mutant is never "killed" by them.
  const failing = x.tests.filter((t) => !baselineOk(t));
  if (failing.length) {
    st.excludedTests = failing.map((t) => path.basename(t));
    excludedAll.push(...st.excludedTests);
    x.tests = x.tests.filter((t) => !failing.includes(t));
    st.tests = x.tests.length;
    log(`${x.file}: excluded ${failing.length} test file(s) failing on unmutated code: ${st.excludedTests.join(', ')}`);
  }
  if (!x.tests.length) {
    st.baseline = 'fail';
    log(`${x.file}: no passing test file imports it, skipped`);
    continue;
  }
  const base = runTests(x.tests);
  if (base.status !== 'pass') {
    st.baseline = base.status;
    log(`${x.file}: baseline ${base.status} on unmutated code, skipped (${x.tests.length} test files)`);
    continue;
  }
  for (const mu of x.sample) {
    const mutated = x.src.slice(0, mu.start) + mu.repl + x.src.slice(mu.end);
    fs.writeFileSync(x.abs, mutated);
    try {
      if (!syntaxOk(x.abs)) { st.invalid++; continue; }
      const r = runTests(x.tests);
      if (r.status === 'fail') st.killed++;
      else if (r.status === 'timeout') st.timeout++;
      else { st.survived++; st.survivors.push({ ...mu, line: lineOf(x.src, mu.start) }); }
    } finally {
      fs.writeFileSync(x.abs, x.src);
    }
  }
  const valid = st.killed + st.timeout + st.survived;
  log(`${x.file}: ${st.killed + st.timeout}/${valid} killed (${valid ? Math.round((100 * (st.killed + st.timeout)) / valid) : 0}%), ${st.invalid} invalid, ${x.tests.length} test files, base ${base.ms} ms`);
}

// ------------------------------------------------------------------ report
const sum = (k) => results.reduce((s, r) => s + r[k], 0);
const killed = sum('killed') + sum('timeout');
const scored = killed + sum('survived');
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) : '-');
const runtime = ((Date.now() - started) / 1000).toFixed(0);
const survivors = results.flatMap((r) => r.survivors.map((s) => ({ file: r.file, ...s })));
// Spread the listed survivors across files instead of taking the first 20.
const listed = [];
for (let round = 0; listed.length < 20 && listed.length < survivors.length; round++) {
  let added = false;
  for (const r of results) {
    const s = r.survivors[round];
    if (s && listed.length < 20) { listed.push({ file: r.file, ...s }); added = true; }
  }
  if (!added) break;
}
const cmd = `node scripts/mutation.mjs --max ${MAX}${TIMEOUT !== 10000 ? ` --timeout ${TIMEOUT}` : ''}${ONLY ? ` --only ${ONLY.join(',')}` : ''}`;
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/`/g, "'");

const md = [
  '# Mutation testing',
  '',
  `Run on ${new Date().toISOString().slice(0, 10)} with \`${cmd}\` (Node ${process.version}, runtime ${runtime} s).`,
  '',
  `**Mutation score: ${killed}/${scored} = ${pct(killed, scored)}%** of valid sampled mutants in \`src/domain/*.js\` were killed by the test suite.`,
  `${totalCandidates} candidate mutants were found; ${sum('killed') + sum('timeout') + sum('survived') + sum('invalid')} were sampled and run, ${sum('invalid')} of them did not parse and are excluded, ${sum('timeout')} timed out (counted as killed).`,
  '',
  '| File | Test files | Candidates | Sampled | Killed | Survived | Invalid | Score |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...results.map((r) => {
    const k = r.killed + r.timeout;
    const v = k + r.survived;
    const note = r.baseline !== 'ok' ? ` (baseline ${r.baseline}, skipped)` : r.noTests ? ' (no tests import it)' : '';
    return `| \`${r.file}\`${note} | ${r.tests} | ${r.candidates} | ${v + r.invalid} | ${k} | ${r.survived} | ${r.invalid} | ${pct(k, v)}% |`;
  }),
  `| **Total** | | ${totalCandidates} | ${scored + sum('invalid')} | ${killed} | ${sum('survived')} | ${sum('invalid')} | **${pct(killed, scored)}%** |`,
  '',
  `## Surviving mutants (${listed.length} of ${survivors.length}, spread across files)`,
  '',
  'Each one is a code change the tests did not notice. Some may be equivalent mutants (the change does not alter behaviour), so not every survivor is a missing test.',
  '',
  '| Location | Operator | Original | Mutant |',
  '| --- | --- | --- | --- |',
  ...listed.map((s) => `| \`src/domain/${s.file}:${s.line}\` | ${s.op} | \`${esc(s.orig) || ' '}\` | \`${esc(s.repl) || '(removed)'}\` |`),
  '',
  '## Method',
  '',
  '- Home-grown, dependency-free mutation tester (`scripts/mutation.mjs`), not Stryker. It uses a sampled set of operators, so the score is an estimate, not an exhaustive result.',
  '- Operators: `===`/`!==` (and `==`/`!=`) swap, `<`/`<=` and `>`/`>=` swap, `&&`/`||` swap, binary `+`/`-` swap (string concatenation skipped), `true`/`false` flip, `return <boolean expression>` negated, unary `!` dropped, numeric literal `n` to `n+1`.',
  '- Comments, string bodies, template text and regex literals are masked before searching, so mutants only touch code.',
  `- Sampling is deterministic: an even quota per file, then evenly spaced mutants by source position within each file (cap ${MAX}).`,
  '- Each mutant runs in a fresh temp copy of the repo; the real `src/` and `test/` are never modified. A mutant that fails `node --check` is invalid and excluded. Only test files that import the mutated module directly or transitively are run. Non-zero exit = killed; zero exit = survived; over the timeout = counted as killed.',
  `- Per-mutant timeout ${TIMEOUT / 1000} s; mutants run one at a time with \`--test-concurrency=${CONCURRENCY}\`.`,
  '- Each test file is first run on unmutated code; a test file that already fails is excluded (it would "kill" every mutant). If the remaining set still fails, the module is skipped rather than reported as killed.',
  `- Test files excluded in this run because they failed on unmutated code: ${[...new Set(excludedAll)].sort().map((f) => `\`${f}\``).join(', ') || 'none'}.`,
  '',
].join('\n');

if (REPORT !== 'none') {
  const reportPath = path.resolve(ROOT, REPORT);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, md);
}
if (SURVIVORS_JSON) {
  const all = survivors.map((s) => ({ file: s.file, line: s.line, op: s.op, orig: s.orig, repl: s.repl, start: s.start, why: s.why }));
  fs.writeFileSync(path.resolve(ROOT, SURVIVORS_JSON), JSON.stringify({ results: results.map(({ survivors: _s, ...r }) => r), survivors: all }, null, 2));
}

log('');
log(`Mutation score: ${killed}/${scored} = ${pct(killed, scored)}%  (invalid ${sum('invalid')}, timeout ${sum('timeout')}, runtime ${runtime} s)`);
log('Top survivors:');
for (const s of listed) log(`  src/domain/${s.file}:${s.line}  [${s.op}]  ${s.orig || "''"} -> ${s.repl || '(removed)'}`);
if (survivors.length > listed.length) {
  log(`All survivors (${survivors.length}):`);
  for (const s of survivors) log(`  src/domain/${s.file}:${s.line}  [${s.op}]  ${s.orig || "''"} -> ${s.repl || '(removed)'}`);
}
log(REPORT === 'none' ? 'Report not written (--report none)' : `Report written to ${REPORT}`);
cleanup();
