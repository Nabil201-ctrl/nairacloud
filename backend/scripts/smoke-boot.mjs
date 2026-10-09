#!/usr/bin/env node
/**
 * Smoke-boot a built Nest entrypoint and assert it survives startup.
 *
 * The control plane has three separate entrypoints (api, worker, ws-gateway)
 * compiled to `dist/apps/<app>/main.js`. A plain `nest build` only proves the
 * code compiles; it does NOT prove the Nest module graph resolves or that the
 * logger wiring is sane. Both classes of failure we've hit (an unresolved
 * provider, and an infinite logger recursion) only surface when the process is
 * actually instantiated.
 *
 * This script spawns the entrypoint, watches it for a grace window, and treats:
 *   - exit code 0 within the window            -> success (clean shutdown)
 *   - non-zero exit within the window          -> FAILURE (startup crash)
 *   - still running when the window elapses    -> success (kill it)
 *
 * Usage: node scripts/smoke-boot.mjs <dist/.../main.js> [seconds]
 */
import { spawn } from 'node:child_process';

const entry = process.argv[2];
const seconds = Number(process.argv[3] ?? process.env.SMOKE_BOOT_SECONDS ?? 20);

if (!entry) {
  console.error('usage: node scripts/smoke-boot.mjs <entry.js> [seconds]');
  process.exit(2);
}

console.log(`[smoke-boot] booting ${entry} (grace ${seconds}s)`);

const child = spawn(process.execPath, [entry], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env },
});

let output = '';
child.stdout.on('data', (d) => {
  output += d;
  process.stdout.write(d);
});
child.stderr.on('data', (d) => {
  output += d;
  process.stderr.write(d);
});

let settled = false;
let killing = false;
let timer;

function finish(code, note) {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  if (note) console.error(note);
  process.exit(code);
}

child.on('error', (err) => {
  finish(1, `\n[smoke-boot] failed to spawn ${entry}: ${err.message}`);
});

child.on('exit', (code, signal) => {
  if (killing) {
    // We terminated it on purpose after the grace window — that's a pass.
    finish(0);
    return;
  }
  if (code === 0) {
    finish(0, `\n[smoke-boot] ${entry} exited cleanly (code=0)`);
  } else {
    const tail = output.split('\n').slice(-25).join('\n');
    finish(
      1,
      `\n[smoke-boot] ${entry} crashed during startup (code=${code}, signal=${signal}).\n--- last output ---\n${tail}\n-------------------`,
    );
  }
});

timer = setTimeout(() => {
  console.log(`\n[smoke-boot] ${entry} alive after ${seconds}s — startup OK`);
  killing = true;
  child.kill('SIGTERM');
  setTimeout(() => child.kill('SIGKILL'), 3000).unref();
  // If SIGTERM isn't handled the exit event above resolves this anyway.
  finish(0);
}, seconds * 1000);
timer.unref();
