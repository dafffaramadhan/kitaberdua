'use strict';
/* Kita Berdua — sync berdua lewat Supabase (akun milik kalian sendiri).
   Data dikirim langsung dari HP ke project Supabase kalian; aturan akses di database
   (lihat supabase.sql) memastikan hanya 2 akun dalam satu pasangan yang bisa baca/ubah. */

const KBSync = window.KBSync = (() => {
  const CFG = window.KB_CONFIG || {};
  const URL_ = (CFG.supabaseUrl || '').replace(/\/+$/, '');
  const KEY_ = CFG.supabaseKey || '';
  const AUTH_K = 'kitaberdua.auth', COUPLE_K = 'kitaberdua.couple';
  const COLS = ['weights', 'meals', 'activities', 'budget', 'savings', 'tasks'];
  const PAIRS = [['nameMe', 'namePartner'], ['heightMe', 'heightPartner'], ['targetMe', 'targetPartner'], ['calMe', 'calPartner']];

  let auth = load(AUTH_K), couple = load(COUPLE_K);
  let busy = false, again = false, timer = null, lastSync = null, lastError = '';
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); }
  const configured = () => !!(URL_ && KEY_);
  const active = () => configured() && auth && couple;

  /* ---------- HTTP ---------- */
  async function refresh() {
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: KEY_, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: auth.refresh_token }) });
    if (!r.ok) { auth = null; store(AUTH_K, null); throw new Error('Sesi habis, silakan masuk lagi.'); }
    setSession(await r.json());
  }
  function setSession(j) {
    auth = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: { id: j.user?.id, email: j.user?.email } };
    store(AUTH_K, auth);
  }
  async function api(path, opt = {}, retry = true) {
    if (auth && auth.expires_at - Date.now() < 60000) await refresh();
    const headers = Object.assign({ apikey: KEY_, 'Content-Type': 'application/json' }, auth ? { Authorization: `Bearer ${auth.access_token}` } : {}, opt.headers || {});
    const r = await fetch(URL_ + path, Object.assign({}, opt, { headers }));
    if (r.status === 401 && auth && retry) { await refresh(); return api(path, opt, false); }
    const txt = await r.text(); let body = null; try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
    if (!r.ok) throw new Error(errMsg(body) || `Gagal (${r.status})`);
    return body;
  }
  function errMsg(b) {
    const m = b && (b.msg || b.message || b.error_description || b.error) || '';
    if (/Invalid login credentials/i.test(m)) return 'Email atau password salah.';
    if (/already registered/i.test(m)) return 'Email ini sudah terdaftar. Pakai tombol Masuk.';
    if (/Password should be/i.test(m)) return 'Password minimal 6 karakter.';
    if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Cek inbox, atau matikan "Confirm email" di Supabase.';
    return m;
  }

  /* ---------- perspektif: data bersama pakai peran tetap a (pembuat) & b (yang gabung) ---------- */
  function swap(st) {
    const o = JSON.parse(JSON.stringify(st));
    for (const c of COLS) for (const it of o[c] || []) if (it.person === 'me') it.person = 'partner'; else if (it.person === 'partner') it.person = 'me';
    if (o.settings) for (const [x, y] of PAIRS) { const t = o.settings[x]; o.settings[x] = o.settings[y]; o.settings[y] = t; }
    return o;
  }
  const toShared = (st) => (couple?.role === 'b' ? swap(st) : JSON.parse(JSON.stringify(st)));
  const fromShared = toShared; // swap kebalikan dirinya sendiri

  /* ---------- gabung data: per item, yang paling baru menang; hapus pakai penanda ---------- */
  function merge(local, remote) {
    if (!remote || !remote.settings) return local;
    const out = JSON.parse(JSON.stringify(local));
    const del = Object.assign({}, local.deleted || {});
    for (const [id, t] of Object.entries(remote.deleted || {})) del[id] = Math.max(del[id] || 0, t);
    for (const c of COLS) {
      const map = new Map((out[c] || []).map((x) => [x.id, x]));
      for (const r of remote[c] || []) { const l = map.get(r.id); if (!l || (r.u || 0) > (l.u || 0)) map.set(r.id, r); }
      out[c] = [...map.values()].filter((x) => !(del[x.id] && del[x.id] >= (x.u || 0)));
    }
    out.deleted = del;
    if ((remote.settings.u || 0) > (local.settings.u || 0)) out.settings = Object.assign({}, local.settings, remote.settings);
    out.members = Object.assign({}, remote.members || {}, local.members || {});
    return out;
  }

  /* ---------- siklus sync ---------- */
  function schedule(ms = 1200) { if (!active()) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }
  async function syncNow() {
    if (!active() || !navigator.onLine) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const rows = await api(`/rest/v1/couples?id=eq.${couple.id}&select=data,updated_at`);
        if (!rows || !rows.length) throw new Error('Data pasangan tidak ditemukan.');
        const remote = rows[0];
        const members = remote.data.members || {};
        if (members.a && members.a !== auth.user.id && couple.role !== 'b') { couple.role = 'b'; store(COUPLE_K, couple); }
        if (members.a === auth.user.id && couple.role !== 'a') { couple.role = 'a'; store(COUPLE_K, couple); }
        const local = JSON.parse(JSON.stringify(S));
        local.members = Object.assign({}, members, { [couple.role]: auth.user.id });
        const merged = merge(local, fromShared(remote.data));
        merged.members = Object.assign({}, members, { [couple.role]: auth.user.id });
        const changedLocal = JSON.stringify(merged) !== JSON.stringify(S);
        if (changedLocal) { S = merged; localStorage.setItem('kitaberdua.v1', JSON.stringify(S)); if (typeof render === 'function') render(); }
        const shared = toShared(merged);
        if (JSON.stringify(shared) === JSON.stringify(remote.data)) break;
        const now = new Date().toISOString();
        const upd = await api(`/rest/v1/couples?id=eq.${couple.id}&updated_at=eq.${encodeURIComponent(remote.updated_at)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data: shared, updated_at: now }) });
        if (upd && upd.length) break; // sukses; kalau 0 baris berarti pasangan baru saja ubah, ulangi
      }
      lastSync = new Date(); lastError = '';
    } catch (e) { lastError = e.message || String(e); }
    finally { busy = false; updateChip(); if (again) { again = false; schedule(300); } }
  }

  /* ---------- akun & pasangan ---------- */
  async function signIn(email, password, isNew) {
    const path = isNew ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password';
    const j = await api(path, { method: 'POST', body: JSON.stringify({ email, password }) });
    if (!j.access_token) throw new Error('Akun dibuat, tapi perlu konfirmasi email dulu. Matikan "Confirm email" di Supabase atau cek inbox.');
    setSession(j);
    // sudah punya pasangan sebelumnya (mis. ganti HP)?
    const mem = await api(`/rest/v1/couple_members?user_id=eq.${auth.user.id}&select=couple_id`);
    if (mem && mem.length) { couple = { id: mem[0].couple_id, role: 'a' }; store(COUPLE_K, couple); await syncNow(); }
  }
  async function createCouple() {
    const id = await api('/rest/v1/rpc/create_couple', { method: 'POST', body: JSON.stringify({ initial: {} }) });
    couple = { id, role: 'a' }; store(COUPLE_K, couple);
    await syncNow();
  }
  async function joinCouple(code) {
    code = String(code).trim();
    const id = await api('/rest/v1/rpc/join_couple', { method: 'POST', body: JSON.stringify({ code }) });
    couple = { id, role: 'b' }; store(COUPLE_K, couple);
    // checklist bawaan di HP ini dibuang biar nggak dobel dengan punya pasangan
    S.tasks = S.tasks.filter((t) => !(t.seed && !t.u));
    await syncNow();
  }
  function signOut() { auth = null; couple = null; store(AUTH_K, null); store(COUPLE_K, null); updateChip(); }

  /* ---------- UI ---------- */
  function statusText() {
    if (!configured()) return 'Data tersimpan di HP ini';
    if (!auth) return 'Data di HP ini · tap buat sambungkan pasangan';
    if (!couple) return 'Belum tersambung · tap buat undang pasangan';
    if (lastError) return 'Sync gagal · ' + lastError;
    const n = S.members && S.members.a && S.members.b;
    return (n ? `Tersambung dengan ${S.settings.namePartner}` : 'Menunggu pasangan gabung') + (lastSync ? ' · sync ' + lastSync.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '');
  }
  function updateChip() { const c = document.getElementById('sync-chip'); if (c) { c.textContent = statusText(); c.classList.toggle('ok', !!(active() && !lastError && S.members?.b)); } }

  function openSheet(msg = '') {
    const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const joinCode = new URLSearchParams(location.search).get('join') || '';
    let html;
    if (!configured()) {
      html = `<h2>Sambungkan pasangan</h2><p class="note">Sync belum diaktifkan di app ini (kunci Supabase belum dipasang).</p><div class="actions"><button type="button" class="btn ghost" data-close>Tutup</button></div>`;
    } else if (!auth) {
      html = `<h2>Masuk buat sync berdua</h2>
        <p class="note">Bikin akun sekali di HP masing-masing. Data dikirim ke database Supabase milik kalian sendiri, dan cuma kalian berdua yang bisa buka.</p>
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Password (min. 6 karakter)<input name="password" type="password" autocomplete="current-password" minlength="6" required></label>
        <div class="actions"><button class="btn ghost" value="signup">Daftar</button><button class="btn" value="signin">Masuk</button></div>`;
    } else if (!couple) {
      html = `<h2>Sambungkan pasangan</h2>
        <p class="note">Masuk sebagai ${e(auth.user.email)}. Salah satu dari kalian bikin kode undangan, yang satu lagi masukin kodenya.</p>
        <div class="actions"><button class="btn" value="create">Bikin kode undangan</button></div>
        <label>Atau punya kode dari pasangan?<input name="code" placeholder="Tempel kode undangan" value="${e(joinCode)}"></label>
        <div class="actions"><button class="btn ghost" value="join">Gabung pakai kode</button></div>
        <div class="actions"><button type="button" class="btn ghost" data-close>Tutup</button></div>
        <button class="link" value="signout" style="align-self:center">Keluar akun</button>`;
    } else {
      const joined = S.members && S.members.b;
      const link = `${location.origin}${location.pathname}?join=${couple.id}`;
      html = `<h2>${joined ? 'Kalian udah tersambung' : 'Undang pasangan'}</h2>
        <p class="note">${joined ? 'Semua catatan otomatis sinkron di dua HP.' : 'Kirim link ini ke pasangan. Dia buka di Safari, daftar akun, terus tap Gabung.'}</p>
        <label>Kode undangan<input readonly value="${e(couple.id)}" onclick="this.select()"></label>
        <div class="actions"><button type="button" class="btn" id="share-inv">Kirim undangan</button></div>
        <div class="actions"><button class="btn ghost" value="sync">Sync sekarang</button><button type="button" class="btn ghost" data-close>Tutup</button></div>
        <p class="note">Masuk sebagai ${e(auth.user.email)}${lastSync ? ' · sync terakhir ' + lastSync.toLocaleTimeString('id-ID') : ''}</p>
        <button class="link" value="signout" style="align-self:center">Keluar akun di HP ini</button>`;
      setTimeout(() => { const b = document.getElementById('share-inv'); if (b) b.onclick = async () => { const text = `Yuk pakai Kita Berdua bareng aku. Buka di Safari, daftar, lalu tap Gabung:\n${link}`; if (navigator.share) { try { await navigator.share({ text }); } catch (err) { /* batal */ } } else { await navigator.clipboard?.writeText(link); b.textContent = 'Link disalin'; } }; }, 0);
    }
    if (msg) html += `<p class="note" style="color:#A12626">${e(msg)}</p>`;
    const sh = document.getElementById('sheet');
    sh.innerHTML = `<div class="grab"></div><form class="f">${html}</form>`;
    sh.hidden = false; document.getElementById('sheet-backdrop').hidden = false;
    sh.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
    const f = sh.querySelector('form');
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const act = ev.submitter?.value; const d = Object.fromEntries(new FormData(f));
      if (ev.submitter) { ev.submitter.disabled = true; ev.submitter.textContent = 'Tunggu…'; }
      try {
        if (act === 'signin' || act === 'signup') await signIn(d.email.trim(), d.password, act === 'signup');
        else if (act === 'create') await createCouple();
        else if (act === 'join') { if (!d.code) throw new Error('Masukkan kode undangan dulu.'); await joinCouple(d.code); }
        else if (act === 'sync') await syncNow();
        else if (act === 'signout') { if (!confirm('Keluar akun? Data di HP ini tetap ada, tapi berhenti sync.')) { openSheet(); return; } signOut(); }
        if (lastError && act !== 'signout') throw new Error(lastError);
        if (typeof render === 'function') render();
        openSheet();
      } catch (err) { openSheet(err.message || String(err)); }
    });
  }

  /* ---------- pemicu ---------- */
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(100); });
  window.addEventListener('online', () => schedule(100));
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 20000);
  setTimeout(() => { if (new URLSearchParams(location.search).get('join') && configured() && !couple) openSheet(); schedule(200); }, 300);

  return { schedule, syncNow, statusText, updateChip, openSheet, merge, swap, active, signOut };
})();
