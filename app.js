'use strict';
/* Kita Berdua — web app pelacak berdua. Data tersimpan di perangkat (localStorage). */

const KEY = 'kitaberdua.v1';
const WEDDING_SEED = [
  ['Dokumen KUA', 'Fotokopi KTP, KK, akta lahir'],
  ['Dokumen KUA', 'Surat pengantar RT/RW & kelurahan (N1–N4)'],
  ['Dokumen KUA', 'Pas foto latar biru'],
  ['Dokumen KUA', 'Daftar nikah di KUA'],
  ['Dokumen KUA', 'Bimbingan perkawinan & cek kesehatan pranikah'],
  ['Lamaran', 'Tentukan tanggal lamaran'],
  ['Lamaran', 'Siapkan seserahan'],
  ['Lamaran', 'Tentukan mahar'],
  ['Lamaran', 'Beli cincin nikah'],
  ['Acara', 'Tentukan konsep & jumlah tamu'],
  ['Acara', 'Susun daftar tamu'],
  ['Acara', 'Cetak / kirim undangan'],
  ['Acara', 'Siapkan souvenir'],
  ['Acara', 'Susun rundown acara'],
  ['Vendor', 'Booking gedung / venue'],
  ['Vendor', 'Katering'],
  ['Vendor', 'MUA / rias'],
  ['Vendor', 'Dekorasi'],
  ['Vendor', 'Foto & video'],
  ['Vendor', 'MC & hiburan'],
  ['Busana', 'Baju akad'],
  ['Busana', 'Baju resepsi'],
  ['Busana', 'Seragam keluarga'],
  ['Setelah nikah', 'Rencana bulan madu'],
  ['Setelah nikah', 'Rencana tempat tinggal'],
];
const TASK_CATS = ['Dokumen KUA', 'Lamaran', 'Acara', 'Vendor', 'Busana', 'Setelah nikah', 'Lainnya'];
const MEAL_TYPES = { sarapan: 'Sarapan', siang: 'Makan siang', malam: 'Makan malam', camilan: 'Camilan' };
const QUALITY = { healthy: 'Sehat', okay: 'Lumayan', cheat: 'Cheat' };
const ACT_CATS = ['Olahraga', 'Kerja', 'Ibadah', 'Belajar', 'Rumah', 'Kencan', 'Lainnya'];

/* ---------- penyimpanan ---------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function defaultState() {
  return {
    settings: {
      nameMe: 'Aku', namePartner: 'Pacar',
      heightMe: 0, heightPartner: 0,
      targetMe: 0, targetPartner: 0,
      calMe: 2000, calPartner: 1800,
      weddingDate: '', savingsTarget: 0,
    },
    weights: [], meals: [], activities: [], budget: [], savings: [], deleted: {}, members: {},
    tasks: WEDDING_SEED.map(([cat, title]) => ({ id: uid(), cat, title, due: '', person: 'both', done: false, seed: true })),
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || defaultState(); } catch (e) { S = defaultState(); }
const D = defaultState();
for (const k of Object.keys(D)) if (S[k] === undefined) S[k] = D[k];
S.settings = Object.assign({}, D.settings, S.settings);
{ const seedTitles = new Set(WEDDING_SEED.map((x) => x[1])); for (const t of S.tasks) if (!t.u && !t.done && seedTitles.has(t.title)) t.seed = true; }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); if (window.KBSync) KBSync.schedule(); }

/* ---------- utilitas ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtNum = (n, dec = 1) => Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: dec });
const fmtRp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const fmtRpShort = (n) => { n = Number(n) || 0; if (Math.abs(n) >= 1e9) return 'Rp ' + fmtNum(n / 1e9) + ' M'; if (Math.abs(n) >= 1e6) return 'Rp ' + fmtNum(n / 1e6) + ' jt'; return fmtRp(n); };
const fmtDate = (s, opt = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) => s ? parseDay(s).toLocaleDateString('id-ID', opt) : '';
const DAYNAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const name = (p) => p === 'me' ? S.settings.nameMe : p === 'partner' ? S.settings.namePartner : 'Berdua';
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };
const pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0;
const checkSvg = '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function daysUntil(s) { if (!s) return null; const t = parseDay(s); const n = parseDay(isoDay()); return Math.round((t - n) / 86400000); }
function personOptions(sel, withBoth) {
  const ps = withBoth ? ['me', 'partner', 'both'] : ['me', 'partner'];
  return ps.map((p) => `<option value="${p}" ${p === sel ? 'selected' : ''}>${esc(name(p))}</option>`).join('');
}

/* ---------- state UI ---------- */
const UI = { tab: 'home', beratFilter: 'all', day: isoDay(), actDay: isoDay(), actView: 'jadwal', nikahTab: 'checklist' };

/* ---------- data turunan ---------- */
function weightsOf(p) { return S.weights.filter((w) => w.person === p).sort((a, b) => a.date.localeCompare(b.date)); }
function latestWeight(p) { const w = weightsOf(p); return w.length ? w[w.length - 1] : null; }
function weightProgress(p) {
  const ws = weightsOf(p); const target = num(S.settings[p === 'me' ? 'targetMe' : 'targetPartner']);
  if (!ws.length) return { latest: null, target, start: null, left: null, pct: 0 };
  const start = ws[0].kg, latest = ws[ws.length - 1].kg;
  const total = start - target, done = start - latest;
  return { latest, target, start, left: target ? latest - target : null, pct: target && total !== 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0 };
}
function bmi(p) {
  const h = num(S.settings[p === 'me' ? 'heightMe' : 'heightPartner']) / 100; const w = latestWeight(p);
  if (!h || !w) return null; const v = w.kg / (h * h);
  const label = v < 18.5 ? 'Kurang' : v < 25 ? 'Normal' : v < 30 ? 'Berlebih' : 'Obesitas';
  return `BMI ${fmtNum(v)} · ${label}`;
}
function kcalOn(day, p) {
  return S.meals.filter((m) => m.date === day && (m.person === p || m.person === 'both')).reduce((s, m) => s + num(m.kcal), 0);
}
function savingsTotal() { return S.savings.reduce((s, x) => s + num(x.amount), 0); }

/* ---------- render ---------- */
function render() {
  document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.tab));
  const v = $('#view');
  const oldCal = $('#cal'); const keep = oldCal && oldCal.dataset.date === UI.actDay ? oldCal.scrollTop : null;
  v.innerHTML = ({ home: viewHome, berat: viewBerat, makan: viewMakan, nikah: viewNikah, aktivitas: viewAktivitas }[UI.tab])();
  const cal = $('#cal'); if (cal) cal.scrollTop = keep ?? calStart(UI.actDay);
}

function header(title, addAction, addLabel) {
  return `<div class="row"><h1>${title}</h1>${addAction ? `<button class="fab" data-act="${addAction}" aria-label="${addLabel}">+</button>` : ''}</div>`;
}

function viewHome() {
  const s = S.settings; const today = isoDay();
  const d = daysUntil(s.weddingDate);
  const tasksDone = S.tasks.filter((t) => t.done).length;
  const sav = savingsTotal();
  const meIni = esc((s.nameMe || 'A').charAt(0).toUpperCase()), paIni = esc((s.namePartner || 'P').charAt(0).toUpperCase());
  const acts = S.activities.filter((a) => a.date === today);
  const nextAct = acts.filter((a) => !a.done).sort((a, b) => (a.time || '').localeCompare(b.time || ''))[0];
  const mealsToday = S.meals.filter((m) => m.date === today);
  const healthy = mealsToday.filter((m) => m.quality === 'healthy').length;
  const wcard = (p) => {
    const w = weightProgress(p); const cls = p === 'me' ? 'me' : 'partner';
    return `<div class="col"><span class="small ${cls}" style="font-weight:700">${esc(name(p))}</span>
      <span class="big">${w.latest != null ? fmtNum(w.latest) + ' kg' : '–'}</span>
      <span class="small sub">${w.target ? `Target ${fmtNum(w.target)} kg${w.left != null ? ' · ' + (w.left > 0 ? fmtNum(w.left) + ' lagi' : 'tercapai!') : ''}` : 'Atur target di Setelan'}</span>
      <div class="bar ${cls}"><i style="width:${w.pct}%"></i></div></div>`;
  };
  return `
  <div class="row">
    <div class="col" style="gap:2px"><span class="sub">${esc(new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }))}</span>
    <h1>Halo, ${esc(s.nameMe)} &amp; ${esc(s.namePartner)}</h1></div>
    <button class="avatars" data-act="settings" aria-label="Buka setelan"><span class="av me">${meIni}</span><span class="av partner">${paIni}</span></button>
  </div>
  <button class="chip" id="sync-chip" data-act="sync">${esc(window.KBSync ? KBSync.statusText() : 'Data tersimpan di HP ini')}</button>
  <div class="card dark">
    <span class="sub">Menuju hari H</span>
    ${d == null ? `<span class="big">Tanggal belum diatur</span><button class="link" style="align-self:flex-start;color:#F2B33D;padding:0" data-act="settings">Atur tanggal nikah</button>`
      : `<div class="row" style="justify-content:flex-start;align-items:baseline;gap:8px"><span class="huge">${Math.abs(d)}</span><span style="font-weight:600">${d >= 0 ? 'hari lagi' : 'hari sejak nikah'}</span></div>
      <span class="sub">${esc(fmtDate(s.weddingDate))}</span>`}
    <div class="grid2">
      <div class="col" style="background:#2C2A35;border-radius:14px;padding:10px 12px;gap:6px"><span class="small sub">Checklist</span><b>${tasksDone} / ${S.tasks.length} tugas</b><div class="bar gold"><i style="width:${pct(tasksDone, S.tasks.length)}%"></i></div></div>
      <div class="col" style="background:#2C2A35;border-radius:14px;padding:10px 12px;gap:6px"><span class="small sub">Tabungan</span><b>${fmtRpShort(sav)}${s.savingsTarget ? ' / ' + fmtRpShort(s.savingsTarget).replace('Rp ', '') : ''}</b><div class="bar gold"><i style="width:${pct(sav, num(s.savingsTarget))}%"></i></div></div>
    </div>
  </div>
  <div class="card">
    <div class="row"><h2>Target berat</h2><button class="link" data-tab-go="berat">Lihat</button></div>
    <div class="grid2">${wcard('me')}${wcard('partner')}</div>
  </div>
  <div class="grid2">
    <button class="card" data-tab-go="makan" style="border:none;text-align:left;gap:6px">
      <b style="font-size:14px">Makan hari ini</b>
      <span class="small sub">${esc(s.nameMe)} ${fmtNum(kcalOn(today, 'me'), 0)} / ${fmtNum(s.calMe, 0)} kkal</span>
      <span class="small sub">${esc(s.namePartner)} ${fmtNum(kcalOn(today, 'partner'), 0)} / ${fmtNum(s.calPartner, 0)} kkal</span>
      <span class="small" style="color:var(--ok);font-weight:600">${mealsToday.length ? `${healthy} dari ${mealsToday.length} makanan sehat` : 'Belum ada catatan'}</span>
    </button>
    <button class="card" data-tab-go="aktivitas" style="border:none;text-align:left;gap:6px">
      <b style="font-size:14px">Aktivitas</b>
      <span class="big">${acts.filter((a) => a.done).length} / ${acts.length}</span>
      <span class="small sub">selesai hari ini</span>
      ${nextAct ? `<span class="small both" style="font-weight:600">${esc(nextAct.title)}${nextAct.time ? ' ' + esc(nextAct.time) : ''}</span>` : ''}
    </button>
  </div>`;
}

function weightChart() {
  const people = UI.beratFilter === 'all' ? ['me', 'partner'] : [UI.beratFilter];
  const pts = S.weights.filter((w) => people.includes(w.person));
  if (pts.length < 2) return `<div class="empty">Catat minimal 2 kali untuk lihat grafik.</div>`;
  const targets = people.map((p) => num(S.settings[p === 'me' ? 'targetMe' : 'targetPartner'])).filter(Boolean);
  const vals = pts.map((p) => p.kg).concat(targets);
  let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
  const times = pts.map((p) => parseDay(p.date).getTime());
  const t0 = Math.min(...times), t1 = Math.max(...times) || t0 + 1;
  const W = 320, H = 190, L = 30, R = 8, T = 10, B = 22;
  const x = (t) => L + (t1 === t0 ? (W - L - R) / 2 : ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = lo + ((hi - lo) * i) / 3; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#EEEDF3"/><text x="0" y="${y(v) + 4}" font-size="10" fill="#6E6B7A">${fmtNum(v, 0)}</text>`; }
  g += `<text x="${L}" y="${H - 4}" font-size="10" fill="#6E6B7A">${esc(fmtDate(isoDay(new Date(t0)), { day: 'numeric', month: 'short' }))}</text>`;
  g += `<text x="${W - R}" y="${H - 4}" font-size="10" fill="#6E6B7A" text-anchor="end">${esc(fmtDate(isoDay(new Date(t1)), { day: 'numeric', month: 'short' }))}</text>`;
  for (const p of people) {
    const col = p === 'me' ? '#2F5BD3' : '#E0567A';
    const tg = num(S.settings[p === 'me' ? 'targetMe' : 'targetPartner']);
    if (tg) g += `<line x1="${L}" x2="${W - R}" y1="${y(tg)}" y2="${y(tg)}" stroke="${col}" stroke-dasharray="4 4" opacity=".55"/><text x="${W - R}" y="${y(tg) - 4}" font-size="10" fill="${col}" text-anchor="end">target ${fmtNum(tg)}</text>`;
    const ws = weightsOf(p); if (!ws.length) continue;
    const poly = ws.map((w) => `${x(parseDay(w.date).getTime()).toFixed(1)},${y(w.kg).toFixed(1)}`).join(' ');
    g += `<polyline points="${poly}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    const last = ws[ws.length - 1]; g += `<circle cx="${x(parseDay(last.date).getTime())}" cy="${y(last.kg)}" r="4.5" fill="${col}"/>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik berat badan">${g}</svg>`;
}

function viewBerat() {
  const f = UI.beratFilter;
  const list = S.weights.filter((w) => f === 'all' || w.person === f).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const stat = (p) => {
    const w = weightProgress(p); const cls = p === 'me' ? 'me' : 'partner';
    const diff = w.start != null ? w.start - w.latest : null;
    return `<div class="card" style="gap:4px;padding:14px"><span class="small ${cls}" style="font-weight:700">${esc(name(p))}</span>
      <span class="sub">${diff == null ? 'Belum ada data' : diff >= 0 ? 'Turun ' + fmtNum(diff) + ' kg' : 'Naik ' + fmtNum(-diff) + ' kg'}</span>
      <span class="sub">${esc(bmi(p) || 'Isi tinggi badan di Setelan')}</span></div>`;
  };
  return `${header('Berat badan', 'add-weight', 'Catat berat')}
  <div class="seg">${[['all', 'Berdua'], ['me', name('me')], ['partner', name('partner')]].map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-berat="${k}">${esc(l)}</button>`).join('')}</div>
  <div class="card">${weightChart()}</div>
  <div class="grid2">${stat('me')}${stat('partner')}</div>
  <div class="list"><div class="sect">Catatan</div>
  ${list.length ? list.map((w) => `<div class="item"><div class="grow" data-edit="weights:${w.id}"><span class="t">${fmtNum(w.kg)} kg</span><span class="small ${w.person === 'me' ? 'me' : 'partner'}" style="font-weight:600">${esc(name(w.person))} · ${esc(fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></div><button class="del" data-del="weights:${w.id}" aria-label="Hapus">×</button></div>`).join('') : '<div class="empty">Belum ada catatan. Tap + buat mulai.</div>'}
  </div>`;
}

function dayStrip(sel, attr) {
  const base = parseDay(sel); const out = [];
  for (let i = -3; i <= 3; i++) { const d = new Date(base); d.setDate(base.getDate() + i); const iso = isoDay(d); out.push(`<button class="${iso === sel ? 'on' : ''}" data-${attr}="${iso}">${DAYNAMES[d.getDay()]}<b>${d.getDate()}</b></button>`); }
  return `<div class="days">${out.join('')}</div>`;
}

function viewMakan() {
  const day = UI.day; const s = S.settings;
  const meals = S.meals.filter((m) => m.date === day);
  const kc = (p) => { const k = kcalOn(day, p), t = num(p === 'me' ? s.calMe : s.calPartner), cls = p === 'me' ? 'me' : 'partner';
    return `<div class="card" style="gap:6px;padding:14px"><span class="small ${cls}" style="font-weight:700">${esc(name(p))}</span><span style="font-size:20px;font-weight:800">${fmtNum(k, 0)} <span class="small sub" style="font-weight:500">/ ${fmtNum(t, 0)} kkal</span></span><div class="bar ${cls}"><i style="width:${pct(k, t)}%"></i></div></div>`; };
  let body = '';
  for (const [k, l] of Object.entries(MEAL_TYPES)) {
    const ms = meals.filter((m) => m.type === k);
    body += `<div class="sect">${l}</div>`;
    body += ms.length ? ms.map((m) => `<div class="item"><div class="grow" data-edit="meals:${m.id}"><span class="t">${esc(m.title)}</span><span class="small ${m.person}" style="font-weight:600">${esc(name(m.person))}${num(m.kcal) ? ' · ' + fmtNum(m.kcal, 0) + ' kkal' + (m.person === 'both' ? '/orang' : '') : ''}</span></div><span class="pill ${m.quality}">${QUALITY[m.quality] || ''}</span><button class="del" data-del="meals:${m.id}" aria-label="Hapus">×</button></div>`).join('')
      : `<div class="item"><span class="grow sub">Belum dicatat</span><button class="link" data-act="add-meal" data-type="${k}">+ Tambah</button></div>`;
  }
  return `${header('Pola makan', 'add-meal', 'Catat makanan')}
  ${dayStrip(day, 'day')}
  <div class="grid2">${kc('me')}${kc('partner')}</div>
  <div class="list">${body}</div>`;
}

function viewNikah() {
  const s = S.settings; const d = daysUntil(s.weddingDate);
  const tasksDone = S.tasks.filter((t) => t.done).length;
  const tab = UI.nikahTab;
  let content = '';
  if (tab === 'checklist') {
    for (const cat of TASK_CATS) {
      const ts = S.tasks.filter((t) => t.cat === cat); if (!ts.length) continue;
      content += `<div class="sect row"><span>${esc(cat)}</span><span>${ts.filter((t) => t.done).length}/${ts.length}</span></div>`;
      content += ts.map((t) => `<div class="item ${t.done ? 'done' : ''}"><button class="check ${t.done ? 'on' : ''}" data-toggle="tasks:${t.id}" aria-label="Tandai selesai">${t.done ? checkSvg : ''}</button><div class="grow" data-edit="tasks:${t.id}"><span class="t">${esc(t.title)}</span>${(t.due || t.person !== 'both') && !t.done ? `<span class="small ${t.person}" style="font-weight:600">${t.due ? 'Tenggat ' + esc(fmtDate(t.due, { day: 'numeric', month: 'short' })) + ' · ' : ''}${esc(name(t.person))}</span>` : ''}</div><button class="del" data-del="tasks:${t.id}" aria-label="Hapus">×</button></div>`).join('');
    }
    if (!S.tasks.length) content = '<div class="empty">Checklist kosong. Tap + buat nambah.</div>';
  } else if (tab === 'budget') {
    const est = S.budget.reduce((a, b) => a + num(b.est), 0), act = S.budget.reduce((a, b) => a + num(b.actual), 0);
    content = `<div class="sect">Total: rencana ${fmtRpShort(est)} · terpakai ${fmtRpShort(act)}</div>` + (S.budget.length ? S.budget.map((b) => `<div class="item ${b.paid ? 'done' : ''}"><button class="check ${b.paid ? 'on' : ''}" data-toggle="budget:${b.id}" aria-label="Tandai lunas">${b.paid ? checkSvg : ''}</button><div class="grow" data-edit="budget:${b.id}"><span class="t">${esc(b.name)}</span><span class="small sub">Rencana ${fmtRp(b.est)}${num(b.actual) ? ' · Real ' + fmtRp(b.actual) : ''}${b.paid ? ' · Lunas' : ''}</span></div><button class="del" data-del="budget:${b.id}" aria-label="Hapus">×</button></div>`).join('') : '<div class="empty">Belum ada pos budget. Tap + buat nambah.</div>');
  } else {
    const tot = savingsTotal(), tg = num(s.savingsTarget);
    content = `<div class="sect">Terkumpul ${fmtRp(tot)}${tg ? ' dari ' + fmtRp(tg) : ''}</div>${tg ? `<div class="bar" style="margin:6px 0 8px"><i style="width:${pct(tot, tg)}%;background:var(--gold)"></i></div>` : ''}` +
      (S.savings.length ? S.savings.slice().sort((a, b) => b.date.localeCompare(a.date)).map((x) => `<div class="item"><div class="grow" data-edit="savings:${x.id}"><span class="t">${num(x.amount) < 0 ? '−' : '+'}${fmtRp(Math.abs(num(x.amount)))}</span><span class="small ${x.person}" style="font-weight:600">${esc(name(x.person))} · ${esc(fmtDate(x.date, { day: 'numeric', month: 'short', year: 'numeric' }))}${x.note ? ' · ' + esc(x.note) : ''}</span></div><button class="del" data-del="savings:${x.id}" aria-label="Hapus">×</button></div>`).join('') : '<div class="empty">Belum ada setoran. Tap + buat nambah.</div>');
  }
  const addAct = { checklist: 'add-task', budget: 'add-budget', tabungan: 'add-saving' }[tab];
  return `${header('Persiapan nikah', addAct, 'Tambah')}
  <div class="banner row"><div class="col" style="gap:2px"><span class="small sub">${s.weddingDate ? esc(fmtDate(s.weddingDate)) : 'Tanggal belum diatur'}</span><span class="big">${d == null ? '–' : d >= 0 ? d + ' hari lagi' : 'Sudah menikah'}</span></div>
  <div class="col" style="gap:2px;text-align:right"><span class="small sub">Progres</span><span class="big">${Math.round(pct(tasksDone, S.tasks.length))}%</span></div></div>
  <div class="seg">${[['checklist', 'Checklist'], ['budget', 'Budget'], ['tabungan', 'Tabungan']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-nikah="${k}">${l}</button>`).join('')}</div>
  <div class="list">${content}</div>`;
}

/* ---------- jadwal per jam ---------- */
const HOUR_H = 60; // tinggi 1 jam (px), jadi 1 menit = 1px
const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); if (!m) return null; const v = m[1] * 60 + +m[2]; return v < 1440 ? v : null; };
const toJam = (v) => `${pad(Math.floor(v / 60) % 24)}.${pad(v % 60)}`;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const whoCls = (p) => (p === 'me' || p === 'partner' ? p : 'both');
function calStart(day) { // posisi scroll awal: jam sekarang, atau aktivitas pertama di hari lain
  const first = S.activities.filter((a) => a.date === day).map((a) => toMin(a.time)).filter((v) => v != null).sort((a, b) => a - b)[0];
  const at = day === isoDay() ? nowMin() : first ?? 420;
  return Math.max(0, (at - 60) / 60 * HOUR_H);
}
function layoutDay(acts) { // yang jamnya bentrok dibagi jadi kolom sebelahan
  const evs = acts.map((a) => { const start = toMin(a.time), dur = num(a.minutes); const top = Math.min(start, 1410); return { a, start, dur, top, end: Math.min(1440, top + Math.max(30, dur || 60)) }; })
    .sort((x, y) => x.top - y.top || y.end - x.end);
  let group = [], cols = [], groupEnd = -1;
  const flush = () => { group.forEach((e) => { e.cols = cols.length; }); group = []; cols = []; };
  for (const e of evs) {
    if (e.top >= groupEnd) { flush(); groupEnd = -1; }
    let c = cols.findIndex((end) => end <= e.top); if (c < 0) c = cols.length;
    cols[c] = e.end; e.col = c; group.push(e); groupEnd = Math.max(groupEnd, e.end);
  }
  flush();
  return evs;
}
function viewJadwal(day, acts) {
  const check = (a) => `<button class="check ${a.done ? 'on' : ''}" data-toggle="activities:${a.id}" aria-label="Tandai selesai: ${esc(a.title)}" aria-pressed="${!!a.done}">${a.done ? checkSvg : ''}</button>`;
  const untimed = acts.filter((a) => toMin(a.time) == null);
  const hours = Array.from({ length: 24 }, (_, h) => `<button class="slot" style="top:${h * HOUR_H}px;height:${HOUR_H}px" data-act="add-activity" data-time="${pad(h)}:00" aria-label="Tambah aktivitas jam ${pad(h)}.00"><span>${pad(h)}.00</span></button>`).join('');
  const evs = layoutDay(acts.filter((a) => toMin(a.time) != null)).map((e) => {
    const { a } = e, h = (e.end - e.top) / 60 * HOUR_H;
    const jam = toJam(e.start) + (e.dur ? '–' + toJam(e.start + e.dur) : '');
    return `<div class="ev ${whoCls(a.person)} ${a.done ? 'done' : ''} ${h < 45 ? 'short' : ''}" style="top:${e.top / 60 * HOUR_H}px;height:${h - 2}px;left:${e.col / e.cols * 100}%;width:calc(${100 / e.cols}% - 3px)">${check(a)}<button class="body" data-edit="activities:${a.id}"><span class="t">${esc(a.title)}</span><span class="m">${jam} · ${esc(name(a.person))}</span></button></div>`;
  }).join('');
  return `${untimed.length ? `<div class="list untimed"><div class="sect">Tanpa jam</div>${untimed.map((a) => `<div class="item ${a.done ? 'done' : ''}">${check(a)}<div class="grow" data-edit="activities:${a.id}"><span class="t">${esc(a.title)}</span><span class="small ${whoCls(a.person)}" style="font-weight:600">${esc(name(a.person))} · ${esc(a.cat)}</span></div></div>`).join('')}</div>` : ''}
  <div id="cal" data-date="${day}"><div class="grid" style="height:${24 * HOUR_H}px">${hours}<div class="evs">${evs}</div>${day === isoDay() ? `<div class="now" style="top:${nowMin() / 60 * HOUR_H}px"></div>` : ''}</div></div>`;
}
setInterval(() => { const n = $('#cal .now'); if (n) n.style.top = nowMin() / 60 * HOUR_H + 'px'; }, 30000);

function viewAktivitas() {
  const day = UI.actDay;
  const acts = S.activities.filter((a) => a.date === day).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const sport = acts.filter((a) => a.cat === 'Olahraga' && a.done).reduce((s, a) => s + num(a.minutes), 0);
  const total = acts.filter((a) => a.done).reduce((s, a) => s + num(a.minutes), 0);
  // streak: hari berturut-turut (sampai hari ini) dengan minimal 1 aktivitas selesai
  let streak = 0; const dd = new Date();
  while (S.activities.some((a) => a.date === isoDay(dd) && a.done)) { streak++; dd.setDate(dd.getDate() - 1); }
  return `${header('Aktivitas harian', 'add-activity', 'Tambah aktivitas')}
  <div class="row" style="margin-top:-8px;min-height:27px"><span class="sub">${esc(fmtDate(day))}</span>${day !== isoDay() ? `<button class="link" data-actday="${isoDay()}">Hari ini</button>` : ''}</div>
  ${dayStrip(day, 'actday')}
  <div class="seg">${[['jadwal', 'Jadwal'], ['daftar', 'Daftar']].map(([k, l]) => `<button class="${UI.actView === k ? 'on' : ''}" data-actview="${k}">${l}</button>`).join('')}</div>
  ${UI.actView === 'jadwal' ? viewJadwal(day, acts) : `<div class="grid3">
    <div class="card" style="padding:12px;gap:2px"><span class="small sub">Olahraga</span><b style="font-size:18px">${fmtNum(sport, 0)} mnt</b></div>
    <div class="card" style="padding:12px;gap:2px"><span class="small sub">Total aktif</span><b style="font-size:18px">${fmtNum(total, 0)} mnt</b></div>
    <div class="card" style="padding:12px;gap:2px"><span class="small sub">Streak</span><b style="font-size:18px">${streak} hari</b></div>
  </div>
  <div class="list">${acts.length ? acts.map((a) => `<div class="item ${a.done ? 'done' : ''}"><span class="small sub" style="width:40px;flex-shrink:0">${esc(a.time || '')}</span><button class="check ${a.done ? 'on' : ''}" data-toggle="activities:${a.id}" aria-label="Tandai selesai">${a.done ? checkSvg : ''}</button><div class="grow" data-edit="activities:${a.id}"><span class="t">${esc(a.title)}</span><span class="small ${a.person}" style="font-weight:600">${esc(name(a.person))} · ${esc(a.cat)}${num(a.minutes) ? ' · ' + fmtNum(a.minutes, 0) + ' mnt' : ''}</span></div><button class="del" data-del="activities:${a.id}" aria-label="Hapus">×</button></div>`).join('') : '<div class="empty">Belum ada aktivitas di hari ini.</div>'}</div>`}`;
}

/* ---------- sheet (form) ---------- */
function openSheet(html, onSubmit) {
  const sh = $('#sheet'); sh.innerHTML = `<div class="grab"></div>${html}`;
  sh.hidden = false; $('#sheet-backdrop').hidden = false;
  const f = $('form', sh);
  f.addEventListener('submit', (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(f)); if (onSubmit(data, e.submitter) !== false) { closeSheet(); save(); render(); } });
  sh.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; $('#sheet').innerHTML = ''; }
const actions = (label = 'Simpan') => `<div class="actions"><button type="button" class="btn ghost" data-close>Batal</button><button class="btn">${label}</button></div>`;

const val = (it, k) => it ? esc(it[k] ?? '') : '';
const rp = (v) => num(String(v ?? '').replace(/\./g, ''));
function opts(src, sel) { const ents = Array.isArray(src) ? src.map((c) => [c, c]) : Object.entries(src); return ents.map(([k, l]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(l)}</option>`).join(''); }
function upsert(col, it, data, extra = {}) { const u = Date.now(); if (it) Object.assign(it, data, { u }); else S[col].push(Object.assign({ id: uid() }, extra, data, { u })); }
const EDIT_FORM = { weights: 'add-weight', meals: 'add-meal', tasks: 'add-task', budget: 'add-budget', savings: 'add-saving', activities: 'add-activity' };

function removeItem(col, id) {
  if (!confirm('Hapus item ini?')) return false;
  S[col] = S[col].filter((x) => x.id !== id); S.deleted = S.deleted || {}; S.deleted[id] = Date.now(); save(); render(); return true;
}

const FORMS = {
  'add-weight'(btn, it) {
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Catat'} berat</h2>
      <label>Siapa<select name="person">${personOptions(it ? it.person : UI.beratFilter === 'partner' ? 'partner' : 'me')}</select></label>
      <label>Berat (kg)<input name="kg" inputmode="decimal" required placeholder="cth. 72,5" value="${it ? esc(String(it.kg).replace('.', ',')) : ''}"></label>
      <label>Tanggal<input type="date" name="date" value="${it ? esc(it.date) : isoDay()}" required></label>${actions()}</form>`,
    (d) => { const kg = num(d.kg); if (!kg) return false; upsert('weights', it, { person: d.person, kg, date: d.date }); });
  },
  'add-meal'(btn, it) {
    const type = it?.type || btn?.dataset.type || (() => { const h = new Date().getHours(); return h < 10 ? 'sarapan' : h < 15 ? 'siang' : h < 21 ? 'malam' : 'camilan'; })();
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Catat'} makanan</h2>
      <label>Makan apa<input name="title" required placeholder="cth. Nasi merah + ayam bakar" value="${val(it, 'title')}"></label>
      <label>Siapa<select name="person">${personOptions(it ? it.person : 'me', true)}</select></label>
      <label>Waktu makan<select name="type">${opts(MEAL_TYPES, type)}</select></label>
      <label>Kalori (kkal, opsional)<input name="kcal" inputmode="numeric" placeholder="cth. 450" value="${it && num(it.kcal) ? esc(it.kcal) : ''}"></label>
      <label>Kategori<select name="quality">${opts(QUALITY, it?.quality)}</select></label>
      <label>Tanggal<input type="date" name="date" value="${it ? esc(it.date) : UI.day}" required></label>${actions()}</form>`,
    (d) => { upsert('meals', it, { date: d.date, title: d.title.trim(), person: d.person, type: d.type, kcal: num(d.kcal), quality: d.quality }); });
  },
  'add-task'(btn, it) {
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Tambah'} tugas nikah</h2>
      <label>Tugas<input name="title" required placeholder="cth. Fitting baju akad" value="${val(it, 'title')}"></label>
      <label>Kategori<select name="cat">${opts(TASK_CATS, it?.cat)}</select></label>
      <label>Penanggung jawab<select name="person">${personOptions(it ? it.person : 'both', true)}</select></label>
      <label>Tenggat (opsional)<input type="date" name="due" value="${val(it, 'due')}"></label>${actions()}</form>`,
    (d) => { upsert('tasks', it, { title: d.title.trim(), cat: d.cat, person: d.person, due: d.due }, { done: false }); });
  },
  'add-budget'(btn, it) {
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Tambah'} pos budget</h2>
      <label>Nama pos<input name="name" required placeholder="cth. Katering 300 pax" value="${val(it, 'name')}"></label>
      <label>Rencana biaya (Rp)<input name="est" inputmode="numeric" placeholder="cth. 30000000" value="${it && num(it.est) ? esc(it.est) : ''}"></label>
      <label>Biaya real (Rp, opsional)<input name="actual" inputmode="numeric" value="${it && num(it.actual) ? esc(it.actual) : ''}"></label>${actions()}</form>`,
    (d) => { upsert('budget', it, { name: d.name.trim(), est: rp(d.est), actual: rp(d.actual) }, { paid: false }); });
  },
  'add-saving'(btn, it) {
    const out = it && num(it.amount) < 0;
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Catat'} tabungan</h2>
      <label>Jumlah (Rp)<input name="amount" inputmode="numeric" required placeholder="cth. 1500000" value="${it ? esc(Math.abs(num(it.amount))) : ''}"></label>
      <label>Jenis<select name="kind"><option value="in">Setor</option><option value="out" ${out ? 'selected' : ''}>Ambil</option></select></label>
      <label>Dari siapa<select name="person">${personOptions(it ? it.person : 'both', true)}</select></label>
      <label>Catatan (opsional)<input name="note" value="${val(it, 'note')}"></label>
      <label>Tanggal<input type="date" name="date" value="${it ? esc(it.date) : isoDay()}" required></label>${actions()}</form>`,
    (d) => { const a = rp(d.amount); if (!a) return false; upsert('savings', it, { amount: d.kind === 'out' ? -a : a, person: d.person, note: d.note.trim(), date: d.date }); });
  },
  'add-activity'(btn, it) {
    openSheet(`<form class="f"><h2>${it ? 'Edit' : 'Tambah'} aktivitas</h2>
      <label>Aktivitas<input name="title" required placeholder="cth. Jogging bareng di taman" value="${val(it, 'title')}"></label>
      <label>Siapa<select name="person">${personOptions(it ? it.person : 'me', true)}</select></label>
      <label>Kategori<select name="cat">${opts(ACT_CATS, it?.cat)}</select></label>
      <label>Jam (opsional)<input type="time" name="time" value="${it ? val(it, 'time') : esc(btn?.dataset.time || '')}"></label>
      <label>Durasi (menit, opsional)<input name="minutes" inputmode="numeric" placeholder="cth. 30" value="${it && num(it.minutes) ? esc(it.minutes) : ''}"></label>
      <label>Tanggal<input type="date" name="date" value="${it ? esc(it.date) : UI.actDay}" required></label>${actions()}${it ? '<div class="actions"><button type="button" class="btn danger" id="del-act">Hapus aktivitas</button></div>' : ''}</form>`,
    (d) => { upsert('activities', it, { date: d.date, title: d.title.trim(), person: d.person, cat: d.cat, time: d.time, minutes: num(d.minutes) }, { done: false }); });
    if (it) $('#del-act').onclick = () => { if (removeItem('activities', it.id)) closeSheet(); };
  },
  'settings'() {
    const s = S.settings;
    const inp = (n, l, v, mode = 'decimal') => `<label>${l}<input name="${n}" inputmode="${mode}" value="${v ? esc(v) : ''}"></label>`;
    openSheet(`<form class="f"><h2>Setelan</h2>
      <div class="grid2"><label>Nama kamu<input name="nameMe" value="${esc(s.nameMe)}" required></label><label>Nama pacar<input name="namePartner" value="${esc(s.namePartner)}" required></label></div>
      <div class="grid2">${inp('heightMe', 'Tinggi kamu (cm)', s.heightMe)}${inp('heightPartner', 'Tinggi pacar (cm)', s.heightPartner)}</div>
      <div class="grid2">${inp('targetMe', 'Target berat kamu (kg)', s.targetMe)}${inp('targetPartner', 'Target berat pacar (kg)', s.targetPartner)}</div>
      <div class="grid2">${inp('calMe', 'Target kalori kamu', s.calMe, 'numeric')}${inp('calPartner', 'Target kalori pacar', s.calPartner, 'numeric')}</div>
      <label>Tanggal nikah<input type="date" name="weddingDate" value="${esc(s.weddingDate)}"></label>
      ${inp('savingsTarget', 'Target tabungan nikah (Rp)', s.savingsTarget, 'numeric')}
      ${actions()}
      <div class="actions"><button type="button" class="btn ghost" id="pair">Sambungkan pasangan</button></div>
      <p class="note">Data disimpan di HP ini (di browser), dan kalau sync aktif, juga di database Supabase kalian. Kalau "Website Data" Safari dihapus, data ikut hilang, jadi rutin bikin cadangan.</p>
      <div class="actions"><button type="button" class="btn ghost" id="exp">Cadangkan data</button><button type="button" class="btn ghost" id="imp">Pulihkan</button></div>
      <input type="file" id="impfile" accept="application/json" hidden>
      <div class="actions"><button type="button" class="btn danger" id="reset">Hapus semua data</button></div></form>`,
    (d) => {
      Object.assign(s, { nameMe: d.nameMe.trim() || 'Aku', namePartner: d.namePartner.trim() || 'Pacar', heightMe: num(d.heightMe), heightPartner: num(d.heightPartner), targetMe: num(d.targetMe), targetPartner: num(d.targetPartner), calMe: num(d.calMe), calPartner: num(d.calPartner), weddingDate: d.weddingDate, savingsTarget: num(String(d.savingsTarget).replace(/\./g, '')), u: Date.now() });
    });
    $('#pair').onclick = () => KBSync.openSheet();
    $('#exp').onclick = async () => {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      const file = new File([blob], `kitaberdua-${isoDay()}.json`, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Cadangan Kita Berdua' }); } catch (e) { /* dibatalkan */ } }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
    };
    $('#imp').onclick = () => $('#impfile').click();
    $('#impfile').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const data = JSON.parse(await f.text()); if (!data.settings) throw new Error('format'); if (confirm('Ganti semua data di HP ini dengan isi cadangan?')) { S = Object.assign(defaultState(), data); save(); closeSheet(); render(); } }
      catch (err) { alert('File cadangan tidak valid.'); }
    };
    $('#reset').onclick = () => { if (confirm('Yakin hapus semua data di HP ini? Ini nggak bisa dibatalkan. Sync juga dimatikan.')) { if (window.KBSync) KBSync.signOut?.(); S = defaultState(); save(); closeSheet(); render(); } };
  },
};

/* ---------- event ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-tab-go], [data-edit]'); if (!t) return;
  if (t.closest('#sheet')) return;
  const ds = t.dataset;
  if (ds.tab) { UI.tab = ds.tab; render(); window.scrollTo(0, 0); return; }
  if (ds.tabGo) { UI.tab = ds.tabGo; render(); window.scrollTo(0, 0); return; }
  if (ds.act === 'sync') { KBSync.openSheet(); return; }
  if (ds.act && FORMS[ds.act]) { FORMS[ds.act](t); return; }
  if (ds.edit) { const [col, id] = ds.edit.split(':'); const it = S[col].find((x) => x.id === id); if (it) FORMS[EDIT_FORM[col]](null, it); return; }
  if (ds.berat) { UI.beratFilter = ds.berat; render(); return; }
  if (ds.nikah) { UI.nikahTab = ds.nikah; render(); return; }
  if (ds.day) { UI.day = ds.day; render(); return; }
  if (ds.actview) { UI.actView = ds.actview; render(); return; }
  if (ds.actday) { UI.actDay = ds.actday; render(); return; }
  if (ds.toggle) { const [col, id] = ds.toggle.split(':'); const it = S[col].find((x) => x.id === id); if (it) { if (col === 'budget') it.paid = !it.paid; else it.done = !it.done; it.u = Date.now(); save(); render(); } return; }
  if (ds.del) { const [col, id] = ds.del.split(':'); removeItem(col, id); return; }
});
$('#sheet-backdrop').addEventListener('click', closeSheet);

render();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
