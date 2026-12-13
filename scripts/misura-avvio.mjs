#!/usr/bin/env node
// Misure d'avvio di US su un telefono Android vero (piano D, 13/12/2026).
//
//   node scripts/misura-avvio.mjs [--serial ID] [--package com.usapp.us.staging]
//        [--runs 10] [--modes freddo,tiepido,caldo,rientro] [--video] [--label prima] [--out file.json]
//
// Quattro aperture, ognuna --runs volte più una di riscaldamento che non conta:
//   freddo   am force-stop, poi am start -W (processo nuovo);
//   tiepido  US aperta su Oggi, tasto Indietro (l'attività si chiude, il processo resta), poi am start -W;
//   caldo    US aperta, tasto Home, poi am start -W (la pagina resta: solo il primo fotogramma);
//   rientro  US aperta, tasto Home, am kill (Android la chiude in background), poi am start -W.
// Per ogni prova legge:
//   TotalTime         da am start -W: fino al primo fotogramma (per freddo e tiepido è la splash);
//   Fully drawn       da logcat (ActivityTaskManager), quando US chiama reportFullyDrawn():
//                     Oggi in vista, a partire dall'intent. Solo APK con l'aggancio UsBoot;
//   UsBoot            la riga che l'app scrive in logcat (tappe della pagina, compiti lunghi);
//   video (--video)   solo freddo: adb screenrecord e ffmpeg, dall'ultimo fotogramma della Home
//                     al momento in cui lo schermo smette di cambiare. Serve per gli APK senza
//                     aggancio ed è un controllo, non la misura principale.
// Stampa mediana e p90 (rango più vicino). Non inventa nulla: un valore che manca resta «—».
// Il telefono va lasciato acceso, sbloccato, con US già entrata nella coppia, e fermo.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };

const ADB = process.env.ADB || [path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk', 'platform-tools', 'adb.exe')].find(existsSync) || 'adb';
const SERIAL = opt('serial', process.env.ANDROID_SERIAL || '');
const PKG = opt('package', 'com.usapp.us.staging');
const RUNS = Math.max(1, Number(opt('runs', '10')) || 10);
const MODES = opt('modes', 'freddo,tiepido,caldo,rientro').split(',').map((m) => m.trim()).filter(Boolean);
const LABEL = opt('label', '');
const OUT = opt('out', '');
const VIDEO = flag('video');
const SETTLE_MS = Number(opt('settle', '2500')) || 2500;
const FULLY_WAIT_MS = Number(opt('wait', '12000')) || 12000;

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
async function adb(...rest) {
  const { stdout } = await run(ADB, [...(SERIAL ? ['-s', SERIAL] : []), ...rest], { maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  return stdout.replace(/\r\n/g, '\n');
}
const shell = (cmd) => adb('shell', cmd);

export function stats(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length >> 1;
  return { n: v.length, median: Math.round(v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2), p90: Math.round(v[Math.ceil(v.length * 0.9) - 1]) };
}

// «+2s345ms», «+845ms», «+1m2s3ms» → ms
export function parseDuration(text) {
  const m = /\+(?:(\d+)m)?(?:(\d+)s)?(\d+)ms/.exec(String(text || ''));
  return m ? (Number(m[1] || 0) * 60000) + (Number(m[2] || 0) * 1000) + Number(m[3]) : null;
}

export function parseAmStart(out) {
  const num = (key) => { const m = new RegExp(`^${key}: (\\d+)`, 'm').exec(out); return m ? Number(m[1]) : null; };
  const state = /^LaunchState: (\w+)/m.exec(out)?.[1] || '';
  return { totalTime: num('TotalTime'), waitTime: num('WaitTime'), launchState: state, ok: /^Status: ok/m.test(out) };
}

// One «UsBoot» line: resumed=0 reason=oggi page=180 ... long=2/200/120 process=3400 activity=3100 vc=...
export function parseBootLine(line) {
  const body = String(line || '').replace(/^.*?UsBoot\s*:\s*/, '');
  const out = {};
  for (const [, key, value] of body.matchAll(/(\w+)=([^\s]+)/g)) out[key] = value;
  const num = (k) => (out[k] !== undefined && /^-?\d+$/.test(out[k]) ? Number(out[k]) : undefined);
  const [n, ms, max] = String(out.long || '').split('/').map(Number);
  return {
    resumed: out.resumed === '1', reason: out.reason || '', page: num('page'), script: num('script'), session: num('session'),
    couple: num('couple'), oggi: num('oggi'), shown: num('shown'), process: num('process'), activity: num('activity'),
    longN: Number.isFinite(n) ? n : undefined, longMs: Number.isFinite(ms) ? ms : undefined, longMax: Number.isFinite(max) ? max : undefined, vc: out.vc || ''
  };
}

export function parseFullyDrawn(logcat, pkg) {
  const line = String(logcat).split('\n').find((l) => l.includes('Fully drawn') && l.includes(pkg));
  return line ? parseDuration(line.slice(line.indexOf('Fully drawn'))) : null;
}

async function component() {
  const out = await shell(`cmd package resolve-activity --brief ${PKG}`);
  const line = out.trim().split('\n').pop().trim();
  if (!line.startsWith(`${PKG}/`)) throw new Error(`US non è installata (${PKG}) o non ha un'attività di avvio: ${out.trim()}`);
  return line;
}

async function pid() { return (await shell(`pidof ${PKG}`).catch(() => '')).trim(); }
async function waitForBoot(timeoutMs) {
  const until = Date.now() + timeoutMs;
  let boot = null, fully = null;
  while (Date.now() < until) {
    const log = await adb('logcat', '-d', '-v', 'brief', '-s', 'UsBoot:I', 'ActivityTaskManager:I', 'ActivityManager:I');
    const bootLine = log.split('\n').find((l) => /UsBoot\s*:/.test(l));
    boot = bootLine ? parseBootLine(bootLine) : null;
    fully = parseFullyDrawn(log, PKG);
    if (boot && fully !== null) break;
    await sleep(400);
  }
  return { boot, fully };
}

async function launch(comp, { expectBoot }) {
  await adb('logcat', '-c');
  const am = parseAmStart(await shell(`am start -W -n ${comp}`));
  const { boot, fully } = expectBoot ? await waitForBoot(FULLY_WAIT_MS) : { boot: null, fully: null };
  return { ...am, fully, boot };
}

// The app on Oggi, open and measured: the start of tiepido, caldo and rientro.
async function openAndSettle(comp) {
  if (!(await pid())) await shell(`am start -W -n ${comp}`);
  else await shell(`am start -n ${comp}`);
  await sleep(SETTLE_MS + 2500);
}

// Video of a cold start: from the last frame of the Home to the screen at rest.
async function videoColdStart(comp, dir, index) {
  const remote = `/sdcard/us-avvio-${index}.mp4`;
  const local = path.join(dir, `freddo-${index}.mp4`);
  const rec = execFile(ADB, [...(SERIAL ? ['-s', SERIAL] : []), 'shell', `screenrecord --time-limit 9 --bit-rate 12000000 ${remote}`], { windowsHide: true });
  await sleep(1200);
  await shell(`am start -n ${comp}`);
  await new Promise((resolve) => rec.on('exit', resolve));
  await sleep(500);
  await adb('pull', remote, local);
  await shell(`rm -f ${remote}`);
  return analyseVideo(local);
}

export function videoTimes(frames) {
  // frames: [{ t, diff }] with diff = mean absolute change from the frame before (0..255).
  const START = 6, MOVE = 1.2, REST_MS = 1200;
  const start = frames.find((f) => f.diff > START);
  if (!start) return null;
  let lastMove = start;
  for (const f of frames) {
    if (f.t <= start.t) continue;
    if (f.t - lastMove.t >= REST_MS) break;
    if (f.diff > MOVE) lastMove = f;
  }
  return { tapToRestMs: Math.round((lastMove.t - start.t) * 1000) };
}

async function analyseVideo(file) {
  const W = 36, H = 80, size = W * H;
  const probe = await run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', file], { maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  const times = probe.stdout.split(/\r?\n/).map(Number).filter(Number.isFinite);
  const raw = await run('ffmpeg', ['-v', 'error', '-i', file, '-fps_mode', 'passthrough', '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const buf = raw.stdout;
  const frames = [];
  for (let i = 0; i * size < buf.length && i < times.length; i += 1) {
    let diff = 0;
    if (i) for (let p = 0; p < size; p += 1) diff += Math.abs(buf[i * size + p] - buf[(i - 1) * size + p]);
    frames.push({ t: times[i], diff: i ? diff / size : 0 });
  }
  return videoTimes(frames);
}

async function main() {
  const devices = (await run(ADB, ['devices'], { windowsHide: true })).stdout;
  if (!/\tdevice\b/.test(devices)) throw new Error(`Nessun telefono pronto per adb:\n${devices}`);
  const comp = await component();
  const device = {
    model: (await shell('getprop ro.product.model')).trim(),
    android: (await shell('getprop ro.build.version.release')).trim(),
    versionCode: /versionCode=(\d+)/.exec(await shell(`dumpsys package ${PKG}`))?.[1] || ''
  };
  console.log(`US ${PKG} ${device.versionCode} su ${device.model} (Android ${device.android}) · ${comp}`);
  console.log(`${RUNS} prove per apertura, più una di riscaldamento che non conta.${LABEL ? ` Etichetta: ${LABEL}.` : ''}\n`);
  const dir = path.resolve('misure-avvio', `${new Date().toISOString().replace(/[:.]/g, '-')}${LABEL ? `-${LABEL}` : ''}`);
  if (VIDEO) mkdirSync(dir, { recursive: true });
  const results = {};
  for (const mode of MODES) {
    if (!['freddo', 'tiepido', 'caldo', 'rientro'].includes(mode)) throw new Error(`Apertura sconosciuta: ${mode}`);
    results[mode] = [];
    for (let i = 0; i <= RUNS; i += 1) {
      let r;
      if (mode === 'freddo') {
        await shell(`am force-stop ${PKG}`);
        await sleep(SETTLE_MS);
        r = await launch(comp, { expectBoot: true });
        if (VIDEO && i > 0) {
          await sleep(SETTLE_MS);
          await shell(`am force-stop ${PKG}`);
          await shell('input keyevent KEYCODE_HOME');
          await sleep(SETTLE_MS);
          r.video = await videoColdStart(comp, dir, i).catch((error) => ({ error: String(error.message || error) }));
        }
      } else if (mode === 'tiepido') {
        await openAndSettle(comp);
        // Indietro on Oggi closes US (navigation.js → exitApp); a second one covers a sheet or another tab.
        await shell('input keyevent KEYCODE_BACK');
        await sleep(700);
        if (await shell('dumpsys window | grep -E "mCurrentFocus|mFocusedApp"').then((o) => o.includes(PKG)).catch(() => false)) await shell('input keyevent KEYCODE_BACK');
        await sleep(SETTLE_MS);
        r = await launch(comp, { expectBoot: true });
      } else if (mode === 'caldo') {
        await openAndSettle(comp);
        await shell('input keyevent KEYCODE_HOME');
        await sleep(SETTLE_MS);
        r = await launch(comp, { expectBoot: false });
      } else {
        await openAndSettle(comp);
        await shell('input keyevent KEYCODE_HOME');
        await sleep(SETTLE_MS);
        await shell(`am kill ${PKG}`);
        await sleep(800);
        r = { killed: !(await pid()) };
        Object.assign(r, await launch(comp, { expectBoot: true }));
      }
      r.warmup = i === 0;
      results[mode].push(r);
      const b = r.boot;
      console.log(`${mode.padEnd(8)} ${i === 0 ? 'riscaldamento' : `prova ${String(i).padStart(2)}`}  ${r.launchState || '?'}  TotalTime ${r.totalTime ?? '—'}  Fully drawn ${r.fully ?? '—'}${b ? `  oggi ${b.oggi ?? '—'} shown ${b.shown ?? '—'} long ${b.longN ?? '—'}/${b.longMs ?? '—'}` : ''}${r.video ? `  video ${r.video.tapToRestMs ?? r.video.error ?? '—'}` : ''}${r.killed === false ? '  (am kill non ha chiuso US)' : ''}`);
      await sleep(1000);
    }
  }
  console.log('\nMediana e p90 in ms (senza il riscaldamento):');
  const summary = {};
  for (const [mode, list] of Object.entries(results)) {
    const real = list.filter((r) => !r.warmup);
    const row = {
      launchState: [...new Set(real.map((r) => r.launchState))].join('/'),
      totalTime: stats(real.map((r) => r.totalTime)),
      fullyDrawn: stats(real.map((r) => r.fully)),
      shown: stats(real.map((r) => r.boot?.shown)),
      oggi: stats(real.map((r) => r.boot?.oggi)),
      process: stats(real.map((r) => r.boot?.process)),
      longMs: stats(real.map((r) => r.boot?.longMs)),
      video: stats(real.map((r) => r.video?.tapToRestMs))
    };
    summary[mode] = row;
    const f = (s) => (s ? `${s.median} / ${s.p90} (n=${s.n})` : '—');
    console.log(`${mode.padEnd(8)} [${row.launchState}]  TotalTime ${f(row.totalTime)}  Fully drawn ${f(row.fullyDrawn)}  Oggi in vista (pagina) ${f(row.shown)}  compiti lunghi ${f(row.longMs)}${VIDEO && mode === 'freddo' ? `  video ${f(row.video)}` : ''}`);
  }
  if (OUT) {
    writeFileSync(OUT, `${JSON.stringify({ at: new Date().toISOString(), label: LABEL, pkg: PKG, device, runs: RUNS, summary, results }, null, 2)}\n`);
    console.log(`\nDettagli in ${OUT}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(`misura-avvio: ${error.message || error}`); process.exitCode = 1; });
}
