const express = require('express');
const { execFile } = require('child_process');
const net = require('net');
const si = require('systeminformation');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const INTERVAL_MS = 5000;
const MAX_POINTS = 60;
const LATENCY_ALERT_MS = 150;
const isWin = process.platform === 'win32';

// Targets: type "ping" (ICMP) or "tcp" (port check, e.g. HTTP/HTTPS/DNS)
let targets = [
  { id: 1, name: 'Google DNS', host: '8.8.8.8', type: 'ping' },
  { id: 2, name: 'Cloudflare DNS', host: '1.1.1.1', type: 'ping' },
  { id: 3, name: 'Google HTTPS', host: 'google.com', port: 443, type: 'tcp' },
  { id: 4, name: 'Localhost Web', host: '127.0.0.1', port: 3000, type: 'tcp' },
];
let nextId = 5;

const history = {};   // id -> [{t, latency, up}]
const traffic = [];   // [{t, rx, tx}] in KB/s
const alerts = [];    // newest first
const lastState = {}; // id -> 'up' | 'down'

const validHost = (h) => /^[a-zA-Z0-9.\-:]+$/.test(h);

function ping(host) {
  return new Promise((resolve) => {
    const args = isWin ? ['-n', '1', '-w', '2000', host] : ['-c', '1', '-W', '2', host];
    execFile('ping', args, { timeout: 4000 }, (err, stdout) => {
      const m = /time[=<]\s*([\d.]+)/i.exec(stdout || '');
      if (err || !m) return resolve({ up: false, latency: null });
      resolve({ up: true, latency: parseFloat(m[1]) });
    });
  });
}

function tcpCheck(host, port) {
  return new Promise((resolve) => {
    const start = Date.now();
    const sock = net.connect({ host, port, timeout: 2000 });
    sock.on('connect', () => { sock.destroy(); resolve({ up: true, latency: Date.now() - start }); });
    sock.on('timeout', () => { sock.destroy(); resolve({ up: false, latency: null }); });
    sock.on('error', () => resolve({ up: false, latency: null }));
  });
}

function addAlert(level, message) {
  alerts.unshift({ t: Date.now(), level, message });
  if (alerts.length > 50) alerts.pop();
}

async function checkAll() {
  const t = Date.now();
  await Promise.all(targets.map(async (tg) => {
    const r = tg.type === 'tcp' ? await tcpCheck(tg.host, tg.port) : await ping(tg.host);
    (history[tg.id] ||= []).push({ t, ...r });
    if (history[tg.id].length > MAX_POINTS) history[tg.id].shift();

    const state = r.up ? 'up' : 'down';
    if (lastState[tg.id] && lastState[tg.id] !== state) {
      addAlert(r.up ? 'info' : 'critical', `${tg.name} is ${state.toUpperCase()}`);
    } else if (r.up && r.latency > LATENCY_ALERT_MS) {
      addAlert('warning', `${tg.name} high latency: ${r.latency} ms`);
    }
    lastState[tg.id] = state;
  }));

  try {
    const stats = await si.networkStats();
    const rx = stats.reduce((a, s) => a + (s.rx_sec || 0), 0) / 1024;
    const tx = stats.reduce((a, s) => a + (s.tx_sec || 0), 0) / 1024;
    traffic.push({ t, rx: +rx.toFixed(1), tx: +tx.toFixed(1) });
    if (traffic.length > MAX_POINTS) traffic.shift();
  } catch (e) { /* ignore */ }
}

function summary(tg) {
  const h = history[tg.id] || [];
  const last = h[h.length - 1];
  const ups = h.filter((p) => p.up);
  const lat = ups.map((p) => p.latency);
  return {
    ...tg,
    up: last ? last.up : null,
    latency: last ? last.latency : null,
    avg: lat.length ? +(lat.reduce((a, b) => a + b, 0) / lat.length).toFixed(1) : null,
    min: lat.length ? Math.min(...lat) : null,
    max: lat.length ? Math.max(...lat) : null,
    loss: h.length ? +(((h.length - ups.length) / h.length) * 100).toFixed(1) : 0,
    history: h,
  };
}

app.get('/api/status', (req, res) => {
  res.json({ targets: targets.map(summary), traffic, alerts, interval: INTERVAL_MS });
});

app.post('/api/targets', (req, res) => {
  const { name, host, port, type } = req.body;
  if (!name || !host || !validHost(host)) return res.status(400).json({ error: 'Invalid name/host' });
  const tg = { id: nextId++, name, host, type: type === 'tcp' ? 'tcp' : 'ping' };
  if (tg.type === 'tcp') tg.port = parseInt(port, 10) || 80;
  targets.push(tg);
  res.json(tg);
});

app.delete('/api/targets/:id', (req, res) => {
  targets = targets.filter((t) => t.id !== +req.params.id);
  delete history[req.params.id];
  res.json({ ok: true });
});

setInterval(checkAll, INTERVAL_MS);
checkAll();

const PORT = 3000;
app.listen(PORT, () => console.log(`Network Monitor running at http://localhost:${PORT}`));
