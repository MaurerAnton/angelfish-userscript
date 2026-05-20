// cdp-injector.js — inject userscripts into angelfish via CDP
// Usage: node cdp-injector.js [--script FILE] [--dir DIR] [--url URL] [--port PORT]
//   Launches angelfish with CDP, waits for page, injects scripts, prints URL.
//   Press Ctrl+C to exit.

import { spawn } from 'child_process';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { resolve, extname } from 'path';

const PORT = parseInt(process.env.CDP_PORT || '9222');
const URL = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'https://copilot.microsoft.com';
const ANGELFISH = process.env.ANGELFISH_BIN || '/usr/bin/angelfish';

// Collect scripts
const scripts = [];
let scriptPath = null;
let dirPath = null;
for (let i = 0; i < process.argv.length; i++) {
  if (process.argv[i] === '--script') scriptPath = process.argv[++i];
  if (process.argv[i] === '--dir') dirPath = process.argv[++i];
}
if (scriptPath) scripts.push({ name: 'user', path: scriptPath });
if (dirPath) {
  for (const f of readdirSync(dirPath)) {
    if (extname(f) === '.js') scripts.push({ name: f.replace('.js',''), path: resolve(dirPath, f) });
  }
}
// Default: try ~/.local/share/userscript-browser/userscripts/
if (scripts.length === 0) {
  const home = process.env.HOME || process.env.USERPROFILE || '/home/' + (process.env.USER || 'user');
  const defDir = resolve(home, '.local/share/userscript-browser/userscripts');
  if (existsSync(defDir)) {
    for (const f of readdirSync(defDir)) {
      if (extname(f) === '.js') scripts.push({ name: f.replace('.js',''), path: resolve(defDir, f) });
    }
  }
}

// Read and process scripts into injection-ready JS
const injections = [];
for (const s of scripts) {
  const source = readFileSync(s.path, 'utf8');
  if (!source.trim()) continue;

  // Parse @match rules
  const matches = [];
  for (const line of source.split('\n')) {
    const t = line.trim();
    if (t.startsWith('// @match')) matches.push(t.slice(9).trim());
    else if (t.startsWith('// @include')) matches.push(t.slice(11).trim());
  }
  if (matches.length === 0) matches.push('*://*/*');

  // Generate URL guard
  const guardJs = `(function(){var _cm=${JSON.stringify(matches)};var _u=location.href;var _ok=false;for(var i=0;i<_cm.length;i++){var r=_cm[i];r='^'+r.replace(/[.+?^$\x7b\x7d()|[\\]\\\\]/g,'\\\\$&').replace(/\\*/g,'.*').replace(/http\\*s/,'https?')+'$';if(new RegExp(r,'i').test(_u)){_ok=true;break;}}if(!_ok)return;\n`;

  // Polyfills
  const polyfill = `
var GM_addStyle=function(c){var s=document.createElement('style');
s.setAttribute('data-gm','1');(document.head||document.documentElement).appendChild(s);
s.textContent=c;};
var GM_setValue=function(k,v){try{localStorage.setItem('gm_'+k,JSON.stringify(v));}catch(e){}};
var GM_getValue=function(k,d){try{var v=localStorage.getItem('gm_'+k);return v!==null?JSON.parse(v):d;}catch(e){return d;}};
`;

  injections.push(guardJs + polyfill + source + '\n}());');
}

if (injections.length === 0) {
  console.error('No scripts to inject. Use --script FILE or --dir DIR, or create ~/.local/share/userscript-browser/userscripts/');
  process.exit(1);
}
console.log(`Loaded ${injections.length} script(s)`);

// Launch angelfish
console.log(`Launching angelfish on port ${PORT}...`);
const proc = spawn(ANGELFISH, [
  `--remote-debugging-port=${PORT}`,
  URL
], {
  stdio: 'ignore',
  detached: false,
  env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' }
});

proc.on('error', (err) => {
  console.error(`Failed to launch angelfish: ${err.message}`);
  process.exit(1);
});

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function getTargets() {
  const resp = await fetch(`http://localhost:${PORT}/json`);
  return await resp.json();
}

async function evalOnTarget(wsUrl, js) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const id = Math.floor(Math.random() * 1e9);
    let done = false;

    ws.onopen = () => {
      ws.send(JSON.stringify({
        id, method: 'Runtime.evaluate',
        params: { expression: js, awaitPromise: false, returnByValue: true }
      }));
    };

    ws.onmessage = (event) => {
      const resp = JSON.parse(event.data);
      if (resp.id === id) {
        done = true;
        if (resp.result?.exceptionDetails) {
          console.warn(`  CDP warning: ${resp.result.exceptionDetails.text}`);
        }
        resolve(resp.result);
        ws.close();
      }
    };

    ws.onerror = (err) => { if (!done) { done = true; reject(err); } };
    setTimeout(() => { if (!done) { done = true; reject(new Error('timeout')); } }, 5000);
  });
}

async function injectPageScripts(target) {
  for (const js of injections) {
    try {
      await evalOnTarget(target.webSocketDebuggerUrl, js);
    } catch (e) {
      console.warn(`  CDP inject failed: ${e.message}`);
    }
  }
}

// Wait for angelfish to start and pages to appear
let attempts = 0;
while (attempts < 30) {
  await sleep(1000);
  attempts++;
  try {
    const targets = await getTargets();
    if (targets.length > 0) {
      console.log(`Found ${targets.length} CDP target(s):`);
      for (const t of targets) {
        console.log(`  ${t.type}: ${t.title || t.url}`);
        if (t.type === 'page') {
          await injectPageScripts(t);
          console.log(`  → injected ${injections.length} script(s)`);
        }
      }
      break;
    }
  } catch (e) {
    // angelfish not up yet
  }
}

if (attempts >= 30) {
  console.error('Timed out waiting for angelfish to start');
  proc.kill();
  process.exit(1);
}

console.log(`\nReady. Open ${URL} in angelfish (PID ${proc.pid})`);
console.log('Press Ctrl+C to stop.\n');

process.on('SIGINT', () => { console.log('\nShutting down...'); proc.kill(); process.exit(0); });
process.on('SIGTERM', () => { proc.kill(); process.exit(0); });

// Monitor for new pages (SPA navigation can create new targets)
setInterval(async () => {
  try {
    const targets = await getTargets();
    for (const t of targets) {
      if (t.type === 'page') await injectPageScripts(t);
    }
  } catch (e) { /* CDP not ready */ }
}, 2000);
