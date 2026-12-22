/**
 * Builds the head office page as a browser-only live demo and puts it in dist/demo.
 * It is the same React app as in Jira, with the in-memory bridge from static/dashboard/dev:
 * the real services run on the sample chain in the visitor's browser. Nothing is sent anywhere.
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dashboard = resolve(here, '../../static/dashboard');
const out = resolve(here, '../dist/demo');

const run = (command, cwd) => execSync(command, { cwd, stdio: 'inherit' });

if (!existsSync(join(dashboard, 'node_modules'))) run('npm ci --no-audit --no-fund', dashboard);
run('npm run preview:build', dashboard);

rmSync(out, { recursive: true, force: true });
cpSync(join(dashboard, 'preview'), out, { recursive: true });

// A small bar so a visitor knows this is a demo and can go back to the site.
const bar = `
<style>
  #ss-demo-bar{position:fixed;left:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:10px;
    padding:8px 10px 8px 12px;border-radius:999px;background:#18181b;color:#fafafa;font:500 12.5px/1.2 system-ui,sans-serif;
    box-shadow:0 8px 30px rgba(0,0,0,.25);max-width:calc(100vw - 24px)}
  #ss-demo-bar b{color:#fb923c;font-weight:600}
  #ss-demo-bar a{color:#fafafa;text-decoration:none;border:1px solid #3f3f46;border-radius:999px;padding:4px 10px;white-space:nowrap}
  #ss-demo-bar a:hover{border-color:#f97316}
  #ss-demo-bar button{all:unset;cursor:pointer;color:#a1a1aa;padding:0 4px}
  @media (max-width:520px){#ss-demo-bar span{display:none}}
</style>
<div id="ss-demo-bar" role="note">
  <b>Live demo</b><span>Invented chain, runs in your browser. No AI and no Jira here.</span>
  <a href="/">← Store Signal</a>
  <button type="button" aria-label="Hide this bar" onclick="this.parentElement.remove()">✕</button>
</div>`;

const index = join(out, 'index.html');
const html = readFileSync(index, 'utf8')
  .replace('<title>', '<meta name="robots" content="noindex" /><link rel="icon" type="image/svg+xml" href="/logo.svg" /><title>')
  .replace('</body>', `${bar}\n</body>`);
writeFileSync(index, html);
console.log(`Live demo written to ${out}`);
