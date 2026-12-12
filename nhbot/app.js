// ═══════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════
const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'className') n.className = v;
    else if (k === 'onClick') n.addEventListener('click', v);
    else if (k === 'style') Object.assign(n.style, v);
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else n.setAttribute(k, v);
  });
  (Array.isArray(children) ? children : [children]).forEach(c => {
    if (c == null) return;
    n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return n;
}

function toast(msg, isErr) {
  const t = el('div', { className: 'toast' + (isErr ? ' error' : '') }, msg);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

async function api(path, opt) {
  const r = await fetch('/api/' + path, opt);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

// ═══════════════════════════════════════════
// State
// ═══════════════════════════════════════════
const State = {
  games: [], phones: [], proxies: [], history: [], info: {},
  activeTab: 'main',
  ws: null,
  logLines: [],
};

async function refresh() {
  State.games   = await api('games');
  State.phones  = await api('phones');
  State.proxies = await api('proxies');
  State.history = await api('history');
  State.info    = await api('info') || {};
}

const TABS = [
  { id: 'main',    label: '🏠 Trang Chủ' },
  { id: 'games',   label: '🎮 Quản Lý Game' },
  { id: 'phones',  label: '📱 SĐT' },
  { id: 'proxies', label: '🌐 Proxy' },
  { id: 'info',    label: '👤 Thông Tin' },
  { id: 'history', label: '📜 Lịch Sử' },
  { id: 'create',  label: '🚀 Tạo Tài Khoản' },
];

function render() {
  const root = $('#app');
  root.innerHTML = '';
  root.appendChild(el('div', { className: 'app' }, [
    el('div', { className: 'topbar' }, [
      el('h1', {}, '🤖 Auto Tool Web'),
      el('button', { className: 'btn gray', onClick: refreshAndRender }, '🔄 Refresh')
    ]),
    el('div', { className: 'tabs' },
      TABS.map(t => el('button', {
        className: 'tab' + (State.activeTab === t.id ? ' active' : ''),
        onClick: () => { State.activeTab = t.id; render(); }
      }, t.label))
    ),
    renderTab()
  ]));
}

async function refreshAndRender() {
  await refresh();
  render();
}

function renderTab() {
  switch (State.activeTab) {
    case 'games':   return renderGames();
    case 'phones':  return renderPhones();
    case 'proxies': return renderProxies();
    case 'info':    return renderInfo();
    case 'history': return renderHistory();
    case 'create':  return renderCreate();
    default:        return renderMain();
  }
}

// ═══════════════════════════════════════════
// Tab Trang Chủ
// ═══════════════════════════════════════════
function renderMain() {
  return el('div', { className: 'panel' }, [
    el('h2', {}, '👋 Chào mừng!'),
    el('p', { style: { color: '#94a3b8', marginTop: '8px' } },
      `Bạn đang có ${State.games.length} game, ${State.phones.length} SĐT, ${State.proxies.length} proxy.`),
    el('p', { style: { color: '#64748b', marginTop: '8px', fontSize: '13px' } },
      'Chọn tab "Tạo Tài Khoản" để bắt đầu chạy Playwright tự động.')
  ]);
}

// ═══════════════════════════════════════════
// Tab Quản Lý Game
// ═══════════════════════════════════════════
function renderGames() {
  const list = el('div', {});
  if (State.games.length === 0) {
    list.appendChild(el('div', { className: 'empty' }, 'Chưa có game nào.'));
  } else {
    State.games.forEach((g, i) => {
      list.appendChild(el('div', { className: 'list-item' }, [
        el('div', { className: 'info' }, [
          el('div', { className: 'title' }, `[${g.group}] ${g.name}`),
          el('div', { className: 'sub' }, g.url)
        ]),
        el('button', { className: 'btn danger', onClick: async () => {
          State.games.splice(i, 1);
          await api('games', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.games) });
          render();
        }}, '🗑️')
      ]));
    });
  }

  return el('div', { className: 'panel' }, [
    el('h2', {}, `🎮 Quản Lý Game (${State.games.length})`),
    el('div', { style: { marginBottom: '12px' } }, [
      el('button', { className: 'btn', onClick: showAddGame, style: { marginRight: '8px' } }, '➕ Thêm'),
      el('button', { className: 'btn gray', onClick: importGames }, '📥 Import JSON')
    ]),
    list
  ]);
}

function showAddGame() {
  const group = el('input', { placeholder: 'Nhóm (VD: OKVIP)' });
  const name  = el('input', { placeholder: 'Tên game' });
  const url   = el('input', { placeholder: 'https://...' });
  const btn = el('button', { className: 'btn success', onClick: async () => {
    if (!group.value || !name.value || !url.value) return toast('Điền đủ!', true);
    State.games.push({ group: group.value, name: name.value, url: url.value });
    await api('games', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.games) });
    dialog.remove();
    render();
  }}, 'Lưu');

  const dialog = el('div', { className: 'panel', style: { position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 100, width: '90%', maxWidth: '400px', background: '#1e293b', boxShadow: '0 0 40px rgba(0,0,0,0.8)' } }, [
    el('h2', {}, 'Thêm Game'),
    el('div', { className: 'field' }, [el('label', {}, 'Nhóm'), group]),
    el('div', { className: 'field' }, [el('label', {}, 'Tên'), name]),
    el('div', { className: 'field' }, [el('label', {}, 'URL'), url]),
    el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } }, [
      el('button', { className: 'btn gray', onClick: () => dialog.remove() }, 'Hủy'),
      btn
    ])
  ]);
  document.body.appendChild(dialog);
}

function importGames() {
  const inp = el('input', { type: 'file', accept: '.json,.txt' });
  inp.addEventListener('change', () => {
    const file = inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const txt = reader.result.trim();
        const arr = JSON.parse(txt);
        if (!Array.isArray(arr)) throw new Error('Phải là JSON array');
        State.games = arr.map(o => ({ group: o.group, name: o.name, url: o.url }));
        await api('games', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.games) });
        toast(`Import ${arr.length} game!`);
        render();
      } catch (e) { toast('Lỗi: ' + e.message, true); }
    };
    reader.readAsText(file);
  });
  inp.click();
}

// ═══════════════════════════════════════════
// Tab SĐT
// ═══════════════════════════════════════════
function renderPhones() {
  const list = el('div', {});
  if (State.phones.length === 0) list.appendChild(el('div', { className: 'empty' }, 'Chưa có SĐT.'));
  else State.phones.forEach((p, i) => {
    list.appendChild(el('div', { className: 'list-item' }, [
      el('div', { className: 'info' }, [el('div', { className: 'title' }, `[${i+1}] ${p}`)]),
      el('button', { className: 'btn danger', onClick: async () => {
        State.phones.splice(i, 1);
        await api('phones', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.phones) });
        render();
      }}, '🗑️')
    ]));
  });
  return el('div', { className: 'panel' }, [
    el('h2', {}, `📱 SĐT (${State.phones.length})`),
    el('button', { className: 'btn', onClick: showAddPhone, style: { marginBottom: '12px' } }, '➕ Thêm'),
    list
  ]);
}

function showAddPhone() {
  const inp = el('textarea', { placeholder: 'Mỗi dòng một SĐT' });
  const dialog = el('div', { className: 'panel', style: { position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 100, width: '90%', maxWidth: '400px', background: '#1e293b' } }, [
    el('h2', {}, 'Thêm SĐT'),
    el('div', { className: 'field' }, [inp]),
    el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } }, [
      el('button', { className: 'btn gray', onClick: () => dialog.remove() }, 'Hủy'),
      el('button', { className: 'btn success', onClick: async () => {
        const parts = inp.value.split('\n').map(s => s.trim()).filter(Boolean);
        State.phones.push(...parts);
        await api('phones', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.phones) });
        dialog.remove(); render();
        toast(`Đã thêm ${parts.length} SĐT!`);
      }}, 'Lưu')
    ])
  ]);
  document.body.appendChild(dialog);
}

// ═══════════════════════════════════════════
// Tab Proxy
// ═══════════════════════════════════════════
function renderProxies() {
  const list = el('div', {});
  if (State.proxies.length === 0) list.appendChild(el('div', { className: 'empty' }, 'Chưa có proxy.'));
  else State.proxies.forEach((p, i) => {
    list.appendChild(el('div', { className: 'list-item' }, [
      el('div', { className: 'info' }, [
        el('div', { className: 'title' }, `[${i+1}] ${p.server}`),
        el('div', { className: 'sub' }, `Đã dùng: ${p.used||0}/${p.maxUses||10} ${p.assigned ? '| Đang gán' : ''}`)
      ]),
      el('button', { className: 'btn danger', onClick: async () => {
        State.proxies.splice(i, 1);
        await api('proxies', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.proxies) });
        render();
      }}, '🗑️')
    ]));
  });
  return el('div', { className: 'panel' }, [
    el('h2', {}, `🌐 Proxy (${State.proxies.length})`),
    el('div', { style: { marginBottom: '12px' } }, [
      el('button', { className: 'btn', onClick: showAddProxy, style: { marginRight: '8px' } }, '➕ Thêm'),
      el('button', { className: 'btn gray', onClick: async () => {
        await api('release-proxies', { method: 'POST' });
        await refresh();
        render();
        toast('Đã giải phóng proxy');
      }}, '🔓 Release All')
    ]),
    list
  ]);
}

function showAddProxy() {
  const inp = el('textarea', { placeholder: 'http://user:pass@1.2.3.4:8080\nMỗi dòng một proxy' });
  const dialog = el('div', { className: 'panel', style: { position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', zIndex: 100, width: '90%', maxWidth: '400px', background: '#1e293b' } }, [
    el('h2', {}, 'Thêm Proxy'),
    el('div', { className: 'field' }, [inp]),
    el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } }, [
      el('button', { className: 'btn gray', onClick: () => dialog.remove() }, 'Hủy'),
      el('button', { className: 'btn success', onClick: async () => {
        const lines = inp.value.split('\n').map(s => s.trim()).filter(Boolean);
        lines.forEach(server => {
          State.proxies.push({ server, used: 0, maxUses: 10, assigned: false });
        });
        await api('proxies', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.proxies) });
        dialog.remove(); render();
        toast(`Đã thêm ${lines.length} proxy!`);
      }}, 'Lưu')
    ])
  ]);
  document.body.appendChild(dialog);
}

// ═══════════════════════════════════════════
// Tab Thông Tin
// ═══════════════════════════════════════════
function renderInfo() {
  const name     = el('input', { value: State.info.name || '' });
  const bankAcc  = el('input', { value: State.info.bankAcc || '' });
  const bankName = el('input', { value: State.info.bankName || '' });
  const pin      = el('input', { value: State.info.pin || '', type: 'password' });

  return el('div', { className: 'panel' }, [
    el('h2', {}, '👤 Thông Tin Cá Nhân'),
    el('div', { className: 'field' }, [el('label', {}, 'Họ tên'), name]),
    el('div', { className: 'field' }, [el('label', {}, 'Số TK ngân hàng'), bankAcc]),
    el('div', { className: 'field' }, [el('label', {}, 'Ngân hàng'), bankName]),
    el('div', { className: 'field' }, [el('label', {}, 'PIN (mật khẩu rút tiền)'), pin]),
    el('button', { className: 'btn success', onClick: async () => {
      State.info = { name: name.value.trim(), bankAcc: bankAcc.value.trim(), bankName: bankName.value.trim(), pin: pin.value.trim() };
      await api('info', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(State.info) });
      toast('Đã lưu!');
    }}, '💾 Lưu')
  ]);
}

// ═══════════════════════════════════════════
// Tab Lịch Sử
// ═══════════════════════════════════════════
function renderHistory() {
  const list = el('div', {});
  if (State.history.length === 0) list.appendChild(el('div', { className: 'empty' }, 'Chưa có lịch sử.'));
  else [...State.history].reverse().forEach(h => {
    list.appendChild(el('div', { className: 'card' }, [
      el('div', { style: { color: '#fbbf24', fontWeight: 600, marginBottom: '6px' } },
        `🎮 ${h.game_name || h.game_group || 'Khác'}`),
      el('div', { style: { fontSize: '13px', color: '#94a3b8' } }, `👤 ${h.user || 'None'}`),
      el('div', { style: { fontSize: '13px', color: '#94a3b8' } }, `🔑 ${h.pass || 'None'}`),
      el('div', { style: { fontSize: '13px', color: '#94a3b8' } }, `📱 ${h.phone || 'None'}`),
      el('div', { style: { fontSize: '13px', color: '#94a3b8' } }, `🌐 ${h.proxy || 'Direct IP'}`)
    ]));
  });
  return el('div', { className: 'panel' }, [
    el('h2', {}, `📜 Lịch Sử (${State.history.length})`),
    list
  ]);
}

// ═══════════════════════════════════════════
// Tab Tạo Tài Khoản (WebSocket)
// ═══════════════════════════════════════════
function renderCreate() {
  const gameOpts = State.games.map(g => el('option', { value: g.name }, `${g.name} [${g.group}]`));
  const selGame  = el('select', {}, gameOpts);
  const inpPhone = el('input', { placeholder: 'Trống = lấy từ kho' });
  const inpName  = el('input', { value: State.info.name || '' });
  const inpBank  = el('input', { value: State.info.bankAcc || '' });
  const inpBankName = el('input', { value: State.info.bankName || '' });
  const inpPin   = el('input', { value: State.info.pin || '' });
  const logBox   = el('div', { className: 'log-box', id: 'logBox' });
  const statusDot = el('div', { className: 'dot', id: 'statusDot' });
  const statusTxt = el('span', { id: 'statusText' }, 'Chưa chạy');

  const btnStart = el('button', { className: 'btn success', id: 'btnStart', onClick: () => {
    if (!State.ws || State.ws.readyState !== 1) return toast('Chưa kết nối server', true);
    const gameName = selGame.value;
    const game = State.games.find(g => g.name === gameName);
    if (!game) return toast('Chọn game!', true);
    State.logLines = [];
    logBox.innerHTML = '';
    btnStart.disabled = true;
    btnStop.disabled = false;
    State.ws.send(JSON.stringify({ type: 'start', data: {
      gameName: game.name, gameUrl: game.url, group: game.group,
      name: inpName.value.trim(), bankAcc: inpBank.value.trim(),
      bankName: inpBankName.value.trim(), pin: inpPin.value.trim(),
      phone: inpPhone.value.trim() || null,
    }}));
  }}, '▶ Bắt đầu');

  const btnStop = el('button', { className: 'btn danger', id: 'btnStop', disabled: 'true', onClick: () => {
    if (State.ws) State.ws.send(JSON.stringify({ type: 'stop' }));
    btnStart.disabled = false;
    btnStop.disabled = true;
  }}, '⏹ Dừng');

  return el('div', { className: 'panel' }, [
    el('h2', {}, '🚀 Tạo Tài Khoản Tự Động'),
    el('div', { className: 'row2' }, [
      el('div', { className: 'field' }, [el('label', {}, 'Game'), selGame]),
      el('div', { className: 'field' }, [el('label', {}, 'SĐT'), inpPhone]),
    ]),
    el('div', { className: 'row2' }, [
      el('div', { className: 'field' }, [el('label', {}, 'Họ tên'), inpName]),
      el('div', { className: 'field' }, [el('label', {}, 'Số TK'), inpBank]),
    ]),
    el('div', { className: 'row2' }, [
      el('div', { className: 'field' }, [el('label', {}, 'Ngân hàng'), inpBankName]),
      el('div', { className: 'field' }, [el('label', {}, 'PIN'), inpPin]),
    ]),
    el('div', { className: 'row2', style: { marginTop: '12px' } }, [btnStart, btnStop]),
    el('div', { className: 'status-bar', style: { marginTop: '16px' } }, [statusDot, statusTxt]),
    logBox
  ]);
}

// ═══════════════════════════════════════════
// WebSocket
// ═══════════════════════════════════════════
function connectWS() {
  if (State.ws && State.ws.readyState <= 1) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);
  State.ws = ws;

  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'log') addLog(msg.text);
    if (msg.type === 'status') updateStatus(msg.status, msg.message);
    if (msg.type === 'success') {
      addLog(`✅ Tạo xong! User: ${msg.data.user} | Pass: ${msg.data.pass}`, 'ok');
      refresh().then(render);
      document.getElementById('btnStart').disabled = false;
      document.getElementById('btnStop').disabled = true;
    }
  };
  ws.onclose = () => setTimeout(connectWS, 2000);
}

function addLog(text, cls) {
  State.logLines.push(text);
  const box = document.getElementById('logBox');
  if (!box) return;
  box.appendChild(el('div', { className: 'line-' + (cls || 'info') }, text));
  box.scrollTop = box.scrollHeight;
}

function updateStatus(status, message) {
  const dot = document.getElementById('statusDot');
  const txt = document.getElementById('statusText');
  if (!dot) return;
  dot.className = 'dot ' + status;
  txt.textContent = message || ({
    idle: 'Chưa chạy', running: 'Đang chạy...',
    otp_wait: 'Chờ OTP...', success: 'Thành công!',
    error: 'Lỗi', timeout: 'Quá thời gian', stopped: 'Đã dừng'
  }[status] || status);

  if (['success','error','timeout','stopped'].includes(status)) {
    const bs = document.getElementById('btnStart');
    const bt = document.getElementById('btnStop');
    if (bs) bs.disabled = false;
    if (bt) bt.disabled = true;
  }
}

// ═══════════════════════════════════════════
// Khởi động
// ═══════════════════════════════════════════
window.addEventListener('DOMContentLoaded', async () => {
  await refresh();
  render();
  connectWS();
});