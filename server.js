const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA = path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });

// ═══════════════════════════════════════════
// Đọc/ghi JSON an toàn
// ═══════════════════════════════════════════
function readJSON(name, def) {
  const f = path.join(DATA, name + '.json');
  try {
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) { console.error('readJSON', name, e.message); }
  return def;
}
function writeJSON(name, data) {
  const f = path.join(DATA, name + '.json');
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, f);
}

// ═══════════════════════════════════════════
// API CRUD
// ═══════════════════════════════════════════
['games','phones','proxies','history','info','promos','promoHistory'].forEach(k => {
  const def = (k === 'info') ? {} : [];
  app.get(`/api/${k}`, (req, res) => res.json(readJSON(k, def)));
  app.post(`/api/${k}`, (req, res) => {
    writeJSON(k, req.body);
    res.json({ ok: true });
  });
});

app.post('/api/games/import', (req, res) => {
  const list = req.body.games || [];
  writeJSON('games', list);
  res.json({ ok: true, count: list.length });
});

app.post('/api/release-proxies', (req, res) => {
  const proxies = readJSON('proxies', []);
  proxies.forEach(p => { p.assigned = false; });
  writeJSON('proxies', proxies);
  res.json({ ok: true });
});

// ═══════════════════════════════════════════
// WebSocket
// ═══════════════════════════════════════════
const sessions = new Map();

wss.on('connection', (ws) => {
  const sid = crypto.randomBytes(8).toString('hex');
  sessions.set(sid, { ws, browser: null, page: null });
  ws.send(JSON.stringify({ type: 'hello', sid }));

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const s = sessions.get(sid);
    if (!s) return;

    if (msg.type === 'start') {
      if (s.browser) {
        ws.send(JSON.stringify({ type: 'log', text: '⚠️ Đang có phiên chạy khác.' }));
        return;
      }
      runAutoRegistration(s, msg.data).catch(err => {
        ws.send(JSON.stringify({ type: 'log', text: '❌ ' + err.message }));
        ws.send(JSON.stringify({ type: 'status', status: 'error', message: err.message }));
      });
    }

    if (msg.type === 'stop') {
      try { if (s.browser) await s.browser.close(); } catch {}
      s.browser = null; s.page = null;
      ws.send(JSON.stringify({ type: 'status', status: 'stopped' }));
    }
  });

  ws.on('close', async () => {
    const s = sessions.get(sid);
    if (s && s.browser) { try { await s.browser.close(); } catch {} }
    sessions.delete(sid);
  });
});

function send(ws, obj) {
  try { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch {}
}

// ═══════════════════════════════════════════
// Hàm chạy Playwright
// ═══════════════════════════════════════════
async function runAutoRegistration(s, data) {
  const { gameName, gameUrl, group, name, bankAcc, bankName, pin } = data;
  let { phone, proxy } = data;

  if (!gameUrl) throw new Error('Thiếu URL game');

  // Lấy phone & proxy từ kho nếu client không truyền
  if (!phone) {
    const phones = readJSON('phones', []);
    if (phones.length === 0) throw new Error('Kho SĐT trống');
    phone = phones.shift();
    writeJSON('phones', phones);
  }
  if (!proxy) {
    const proxies = readJSON('proxies', []);
    const free = proxies.find(p => !p.assigned && (p.used || 0) < (p.maxUses || 10));
    if (free) {
      free.assigned = true;
      free.used = (free.used || 0) + 1;
      writeJSON('proxies', proxies);
      proxy = free.server;
    }
  }

  send(s.ws, { type: 'log', text: `📱 SĐT: ${phone}` });
  send(s.ws, { type: 'log', text: `🌐 Proxy: ${proxy || 'Direct IP'}` });
  send(s.ws, { type: 'status', status: 'running' });

  const proxyCfg = proxy ? parseProxy(proxy) : undefined;

  // ⭐ headless=true vì chạy trên server không có màn hình
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
  });
  s.browser = browser;

  try {
    const ctx = await browser.newContext({
      proxy: proxyCfg,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    });

    await ctx.addInitScript(
      "Object.defineProperty(navigator,'webdriver',{get:()=>undefined});" +
      "window.chrome={runtime:{}};"
    );

    await ctx.addInitScript(`
      window.BOT_DATA = ${JSON.stringify({ name, phone, bank_acc: bankAcc, bank_name: bankName, pin })};
    `);
    await ctx.addInitScript({ path: path.join(__dirname, 'tool.js') });

    const page = await ctx.newPage();
    s.page = page;

    page.on('console', (m) => {
      const t = m.text();
      if (t.startsWith('[AutoTool]')) send(s.ws, { type: 'log', text: t });
    });
    page.on('pageerror', (err) => send(s.ws, { type: 'log', text: '⚠️ ' + err.message }));

    send(s.ws, { type: 'log', text: '🌐 Đang mở ' + gameUrl });
    await page.goto(gameUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Chờ OTP
    let otpReady = false;
    try {
      await page.waitForFunction(() => {
        if (/verify|otp|xac-thuc|register-success/i.test(location.href)) return true;
        return Array.from(document.querySelectorAll('input'))
          .some(e => e.maxLength >= 4 && e.maxLength <= 6 && e.offsetParent !== null);
      }, { timeout: 30000 });
      otpReady = true;
    } catch {}

    if (!otpReady) {
      const txt = (await page.content()).toLowerCase();
      if (/đã được sử dụng|đã tồn tại|trùng|số điện thoại này/.test(txt)) {
        send(s.ws, { type: 'status', status: 'error', message: 'SĐT đã được sử dụng' });
      } else {
        send(s.ws, { type: 'status', status: 'error', message: 'Không thấy trang OTP (có thể bị chặn IP)' });
      }
      return;
    }

    send(s.ws, { type: 'log', text: '✅ Đã tới trang OTP.' });
    send(s.ws, { type: 'status', status: 'otp_wait' });

    // ⚠️ Trên server headless KHÔNG THỂ nhập OTP thủ công.
    // Nếu game yêu cầu OTP → sẽ timeout. Cần API nhận SMS tự động.
    try {
      await page.waitForFunction(() => {
        const t = document.body.innerText.toLowerCase();
        return t.includes('thành công') || /\/(home|dashboard|profile)/.test(location.pathname);
      }, { timeout: 120000 });
    } catch {
      send(s.ws, { type: 'status', status: 'timeout', message: 'Quá 2 phút không thấy thành công (OTP?)' });
      return;
    }

    const username = await page.evaluate(() => window.__AF_USERNAME__ || '');
    const password = await page.evaluate(() => window.__AF_PASSWORD__ || '');

    const hist = readJSON('history', []);
    hist.push({
      user: username, pass: password, phone,
      pin: pin || '', proxy: proxy || '',
      game_group: group || '', game_name: gameName,
      time: Date.now(),
    });
    writeJSON('history', hist);

    send(s.ws, { type: 'success', data: { user: username, pass: password, phone, proxy: proxy || '' } });
    send(s.ws, { type: 'status', status: 'success' });
  } finally {
    try { await browser.close(); } catch {}
    s.browser = null; s.page = null;
  }
}

function parseProxy(str) {
  try {
    const u = new URL(str);
    const cfg = { server: `${u.protocol}//${u.hostname}:${u.port}` };
    if (u.username) cfg.username = decodeURIComponent(u.username);
    if (u.password) cfg.password = decodeURIComponent(u.password);
    return cfg;
  } catch { return undefined; }
}

// ═══════════════════════════════════════════
// Khởi động
// ═══════════════════════════════════════════
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server: http://0.0.0.0:${PORT}`);
  console.log(`📁 Data:  ${DATA}`);
});