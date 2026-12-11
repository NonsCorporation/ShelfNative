// Runs the app on a connected Android phone.
//
//   npm run android:dev          against the production API (api.someshelf.com)
//   npm run android:dev:local    against a backend on this machine (localhost:8081),
//                                started here if nothing is listening yet
//
// The phone is usually on USB only, so it can't reach this machine by its LAN IP.
// `adb reverse` forwards the phone's localhost ports to this machine instead:
// the dev server (1420/1421) and, in local mode, the backend. That also makes
// Google sign-in work against a local backend, since the backend's callback URL
// (GOOGLE_REDIRECT_URL=http://localhost:8081/...) opens in the phone's browser.
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const serverDir = resolve(root, process.env.SHELF_SERVER_DIR ?? '../someshelf-server');
const local = process.argv.includes('--local');
const BACKEND_PORT = Number(process.env.SHELF_BACKEND_PORT ?? 8081);
const isWindows = process.platform === 'win32';

const log = (msg) => console.log(`\x1b[36m[android-dev]\x1b[0m ${msg}`);

const listening = (port) =>
  new Promise((ok) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), ok(true)));
    s.once('error', () => ok(false));
  });

async function waitFor(port, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await listening(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function killTree(child) {
  if (!child?.pid || child.exitCode !== null) return;
  if (isWindows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
}

const adb = spawnSync('adb', ['devices'], { encoding: 'utf8' });
if (adb.error || !/\tdevice\b/.test(adb.stdout)) {
  console.error('No Android device found. Connect the phone with USB debugging enabled (adb devices).');
  process.exit(1);
}

const children = [];
const cleanup = () => children.forEach(killTree);
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));

const env = { ...process.env };
const ports = [1420, 1421];

if (local) {
  ports.push(BACKEND_PORT);
  env.SHELF_API_URL = `http://localhost:${BACKEND_PORT}`;

  if (await listening(BACKEND_PORT)) {
    log(`backend already running on :${BACKEND_PORT}`);
  } else {
    log(`starting the backend: go run ./cmd/server (in ${serverDir})`);
    const server = spawn('go', ['run', './cmd/server'], { cwd: serverDir, stdio: 'inherit', shell: isWindows });
    children.push(server);
    server.once('exit', (code) => {
      if (code) {
        console.error(`backend exited with code ${code}`);
        process.exit(1);
      }
    });
    if (!(await waitFor(BACKEND_PORT, 120_000))) {
      console.error(`backend did not start listening on :${BACKEND_PORT} (is the database up and .env set?)`);
      process.exit(1);
    }
  }
}

for (const p of ports) spawnSync('adb', ['reverse', `tcp:${p}`, `tcp:${p}`], { stdio: 'inherit' });
log(`API: ${env.SHELF_API_URL ?? 'https://api.someshelf.com (production)'}`);

// 127.0.0.1 is what the phone reaches through `adb reverse`.
const tauri = spawn('npx', ['tauri', 'android', 'dev', '--no-watch', '--host', '127.0.0.1'], {
  cwd: root,
  env,
  stdio: 'inherit',
  shell: isWindows,
});
children.push(tauri);
tauri.once('exit', (code) => process.exit(code ?? 0));
