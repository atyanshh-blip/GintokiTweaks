/* ═══════════════════════════════════════════════════════════════════════
   Gintoki Tweaks — suite module: Network Monitor (live ping + adapters)
   and the CleanPC tab bodies (cleaner, games, startup, storage, services,
   scheduled tasks). Ported from the v1 frontend and wired into the rebuilt
   core through the factory `window.GintokiSuite(core)`.
   Loaded BEFORE app.js; app.js calls the factory during boot.
   ═══════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';

window.GintokiSuite = function GintokiSuite(core) {
  const { $, $$, esc, ic, I, S, api, toast, modal, loading, fmtBytes, fmtTime, reloadState, recordClean, applyDrives } = core;
  const cleanTab = () => (core.cleanTab ? core.cleanTab() : 'cleaner');
  const onClean = (tab) => (core.onClean ? core.onClean(tab) : false);
  const onNetDash = () => S.route && S.route.view === 'net' && !S.route.cat;

// ── Network dashboard + live ping ──────────────────────────
const PING_HOSTS = [['1.1.1.1', 'Cloudflare · 1.1.1.1'], ['1.0.0.1', 'Cloudflare · 1.0.0.1'], ['8.8.8.8', 'Google · 8.8.8.8'], ['9.9.9.9', 'Quad9 · 9.9.9.9']];
const PING = { timer: null, samples: [], host: '1.1.1.1', inflight: false };

function adaptersHTML() {
  if (!S.netinfo) return loading('Reading network adapters…');
  if (!S.netinfo.length) return `<div class="empty" style="padding:22px">No active network adapters were detected.</div>`;
  return S.netinfo.map(a => `<div class="adapter-row">
    <div class="adapter-name">${esc(a.alias)} <span title="${esc(a.desc || '')}">${esc(a.desc || '')}</span></div>
    <dl class="kv">
      <dt>IPv4</dt><dd>${esc((a.ipv4 || []).join(', ') || '—')}</dd>
      <dt>Gateway</dt><dd>${esc((a.gateway || []).join(', ') || '—')}</dd>
      <dt>DNS</dt><dd>${esc((a.dns || []).join(', ') || 'Automatic (DHCP)')}</dd>
      <dt>Link</dt><dd>${esc(a.speed || '—')}</dd>
    </dl>
  </div>`).join('');
}

function netDashHTML() {
  const sel = `<select class="select sm" id="ping-host" title="Ping target">${PING_HOSTS.map(([h, l]) => `<option value="${h}" ${PING.host === h ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="panel">
    <div class="panel-head"><h3 class="panel-title">${I.activity} Live ping</h3><div style="display:flex;align-items:center;gap:8px"><span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)"><i id="ping-dot" class="ping-dot idle"></i><span id="ping-status-text">Waiting</span></span>${sel}</div></div>
    <canvas id="ping-canvas" class="ping-canvas"></canvas>
    <div class="ping-stats" id="ping-stats"></div>
  </div>
  <div class="panel">
    <div class="panel-head"><h3 class="panel-title">${I.wifi} Your connection</h3><button class="btn xs ghost" data-act="net-refresh">${I.refresh} Refresh</button></div>
    <div id="net-adapters">${adaptersHTML()}</div>
  </div>`;
}

function refreshNetDash() {
  const el = $('#net-dash');
  if (!el) return;
  el.innerHTML = netDashHTML();
  updatePingUI();
  requestAnimationFrame(drawPing);
}

async function ensureNetInfo(force) {
  if (S.netinfoLoading) return;
  if (S.netinfo && !force) return;
  S.netinfoLoading = true;
  const box = $('#net-adapters');
  if (box && force) box.innerHTML = loading('Refreshing network adapters…');
  try {
    const r = await api('/api/netinfo');
    S.netinfo = r.adapters || [];
  } catch (e) {
    if (!S.netinfo) S.netinfo = [];
    toast(e.message, 'error');
  } finally {
    S.netinfoLoading = false;
    if ($('#net-dash')) refreshNetDash();
    const b = $('#net-adapters');
    if (b) b.innerHTML = adaptersHTML();
  }
}

function startPing() {
  if (PING.timer) return;
  PING.timer = setInterval(pingTick, 1100);
  pingTick();
}
function stopPing() {
  if (PING.timer) { clearInterval(PING.timer); PING.timer = null; }
}
async function pingTick() {
  if (PING.inflight) return;
  PING.inflight = true;
  const host = PING.host;
  try {
    const r = await api('/api/ping?host=' + encodeURIComponent(host));
    if (host !== PING.host) return;
    const ms = r.ok && typeof r.ms === 'number' ? r.ms : null;
    PING.samples.push({ ms, t: Date.now() });
    if (PING.samples.length > 60) PING.samples.shift();
    if ($('#ping-canvas')) { updatePingUI(); drawPing(); }
  } catch (e) { /* transient — keep the graph going */ }
  finally { PING.inflight = false; }
}

function updatePingUI() {
  const smp = PING.samples;
  const good = smp.map(s => s.ms).filter(v => typeof v === 'number');
  const last = good.length ? good[good.length - 1] : null;
  const min = good.length ? Math.min(...good) : null;
  const max = good.length ? Math.max(...good) : null;
  const avg = good.length ? good.reduce((a, b) => a + b, 0) / good.length : null;
  let jit = null;
  if (good.length > 1) { let d = 0; for (let i = 1; i < good.length; i++) d += Math.abs(good[i] - good[i - 1]); jit = d / (good.length - 1); }
  const lossN = smp.filter(s => s.ms == null).length;
  const loss = smp.length ? Math.round(lossN / smp.length * 100) : null;
  const f = (v) => v == null ? '—' : (Math.round(v * 10) / 10) + ' ms';
  const stats = $('#ping-stats');
  if (stats) {
    stats.innerHTML = [['Last', f(last)], ['Min', f(min)], ['Avg', f(avg)], ['Max', f(max)], ['Jitter', f(jit)], ['Loss', loss == null ? '—' : loss + '%']]
      .map(([l, v]) => `<div class="pstat"><b>${v}</b><span>${l}</span></div>`).join('');
  }
  const dot = $('#ping-dot'), txt = $('#ping-status-text');
  if (dot) {
    const lastRaw = smp.length ? smp[smp.length - 1].ms : undefined;
    dot.className = 'ping-dot' + (lastRaw === undefined ? ' idle' : lastRaw == null ? ' bad' : '');
    if (txt) txt.textContent = lastRaw === undefined ? 'Measuring…' : lastRaw == null ? 'No reply' : 'Live';
  }
}

function drawPing() {
  const c = $('#ping-canvas');
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const pad = { l: 42, r: 12, t: 12, b: 18 };
  const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b;
  const good = PING.samples.map(s => s.ms).filter(v => typeof v === 'number');
  const peak = good.length ? Math.max(...good) : 50;
  const top = Math.max(40, Math.ceil((peak * 1.3) / 10) * 10);
  ctx.font = '10px "Segoe UI", sans-serif';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + plotH * i / 4;
    const v = Math.round(top * (1 - i / 4));
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
    ctx.fillStyle = 'rgba(141,151,169,.8)';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(v + ' ms', pad.l - 7, y);
  }
  if (!PING.samples.length) {
    ctx.fillStyle = 'rgba(141,151,169,.7)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.fillText('Measuring…', pad.l + plotW / 2, pad.t + plotH / 2);
    return;
  }
  const N = 60;
  const step = plotW / (N - 1);
  const off = N - PING.samples.length;
  const X = (i) => pad.l + (off + i) * step;
  const Y = (v) => pad.t + plotH * (1 - Math.min(v, top) / top);
  const pts = PING.samples.map((s, i) => ({ x: X(i), y: s.ms == null ? null : Y(s.ms) }));
  let run = [];
  const flush = () => {
    if (run.length >= 2) {
      const grd = ctx.createLinearGradient(0, pad.t, 0, pad.t + plotH);
      grd.addColorStop(0, 'rgba(255,95,46,.28)'); grd.addColorStop(1, 'rgba(255,95,46,0)');
      ctx.beginPath();
      ctx.moveTo(run[0].x, pad.t + plotH);
      run.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(run[run.length - 1].x, pad.t + plotH);
      ctx.closePath(); ctx.fillStyle = grd; ctx.fill();
      ctx.beginPath();
      run.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      const sg = ctx.createLinearGradient(pad.l, 0, w - pad.r, 0);
      sg.addColorStop(0, '#ff5f2e'); sg.addColorStop(1, '#ffb02e');
      ctx.strokeStyle = sg; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.stroke();
    } else if (run.length === 1) {
      ctx.beginPath(); ctx.arc(run[0].x, run[0].y, 2.5, 0, Math.PI * 2); ctx.fillStyle = '#ffb02e'; ctx.fill();
    }
    run = [];
  };
  pts.forEach(p => { if (p.y == null) flush(); else run.push(p); });
  flush();
  const last = pts[pts.length - 1];
  if (last && last.y != null) {
    ctx.beginPath(); ctx.arc(last.x, last.y, 4, 0, Math.PI * 2); ctx.fillStyle = '#ffb02e'; ctx.fill();
    ctx.beginPath(); ctx.arc(last.x, last.y, 7.5, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,176,46,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  pts.forEach(p => {
    if (p.y == null) { ctx.fillStyle = 'rgba(248,113,113,.85)'; ctx.fillRect(p.x - 1, pad.t + plotH - 7, 2, 7); }
  });
}

// ── CleanPC tab bodies ─────────────────────────────────────
function cleanBodyHTML() {
  switch (cleanTab()) {
    case 'cleaner': return cleanerBodyHTML();
    case 'games': return gamesBodyHTML();
    case 'startup': return startupBodyHTML();
    case 'storage': return storageBodyHTML();
    case 'services': return servicesBodyHTML();
    case 'tasks': return tasksBodyHTML();
  }
  return '';
}
function renderCleanBody() {
  if (S.route.view !== 'clean') return;
  const el = $('#clean-body');
  if (el) el.innerHTML = cleanBodyHTML();
}

function ensureCleanData(tab) {
  if (tab === 'cleaner') { if (!S.cleanTargets && !S.cleanScanning) scanCleaner(); }
  else if (tab === 'games') { if (!S.games && !S.gamesLoading) loadGames(); }
  else if (tab === 'startup') { if (!S.startup && !S.startupLoading) loadStartup(); }
  else if (tab === 'storage') {
    if (!S.storage && !S.storageLoading) {
      const p = S.pendingStoragePath || '';
      S.pendingStoragePath = null;
      loadStorage(p);
    }
  }
  else if (tab === 'services') { if (!S.services && !S.servicesLoading) loadServices(); }
  else if (tab === 'tasks') { if (!S.tasks && !S.tasksLoading) loadTasks(); }
}

// ── System Cleaner ─────────────────────────────────────────
function cleanerBodyHTML() {
  if (!S.cleanTargets) return loading('Measuring temporary files, caches and leftovers…');
  const targets = S.cleanTargets;
  const selBytes = targets.filter(t => S.cleanSel.has(t.id)).reduce((n, t) => n + t.bytes, 0);
  const selCount = S.cleanSel.size;
  const names = Object.fromEntries(targets.map(t => [t.id, t.name]));
  let html = '';
  if (S.cleanResult && !S.cleanBusy) {
    const r = S.cleanResult;
    const opt = Array.isArray(r.optimisations) ? r.optimisations : [];
    const driveTxt = (r.drives || []).map(d => {
      const dlt = typeof d.free_delta === 'number' && d.free_delta > 0 ? ` (+${esc(fmtBytes(d.free_delta))} after clean)` : '';
      return `${esc(d.letter)} ${esc(d.free_text)} free${dlt}`;
    }).join(' · ');
    html += `<div class="result-panel">
      <div class="rp-head">${I.check} Cleanup &amp; optimization complete — ${esc(r.freed_text)} freed · ${r.deleted} files removed</div>
      ${opt.length ? `<div class="rp-opt">${opt.map(o => `<span class="${o.ok ? '' : 'bad'}">${o.ok ? I.check : I.info} ${esc(o.label)}</span>`).join('')}</div>` : ''}
      ${driveTxt ? `<div class="rp-summary"><b>Drives after cleanup:</b> ${driveTxt}</div>` : ''}
      <ul>${r.results.map(x => `<li class="${x.ok ? '' : 'bad'}">${esc(names[x.id] || x.id)}: ${esc(x.message)}</li>`).join('')}</ul>
      ${r.drives && r.drives.length ? `<div class="rp-summary" style="color:var(--text3)">Dashboard and Storage Analyzer now show the updated drive usage. Use <b>Optimize</b> on the dashboard or in Storage Analyzer to run Windows Drive Optimiser (TRIM / defrag).</div>` : ''}
    </div>`;
  }
  html += `<div class="toolbar">
    <button class="btn sm" data-act="clean-scan" ${S.cleanScanning || S.cleanBusy ? 'disabled' : ''}>${I.refresh} ${S.cleanScanning ? 'Scanning…' : 'Scan again'}</button>
    <span class="total-pill">Selected: <b id="clean-total">${fmtBytes(selBytes)}</b>&nbsp;· ${selCount} ${selCount === 1 ? 'area' : 'areas'}</span>
    <span class="spacer"></span>
    <button class="btn primary" data-act="clean-run" id="clean-run-btn" ${(!selCount || S.cleanBusy || S.cleanScanning) ? 'disabled' : ''}>${S.cleanBusy ? '<span class="spin" style="width:13px;height:13px;border-width:2px"></span> Cleaning…' : I.trash + ` Clean Selected (${selCount})`}</button>
  </div>`;
  html += `<div class="target-list" style="${S.cleanScanning || S.cleanBusy ? 'opacity:.55;pointer-events:none' : ''}">`;
  for (const t of targets) {
    const checked = S.cleanSel.has(t.id);
    const isEmpty = !t.files && !t.bytes;
    const main = t.id === 'dns' ? (t.files ? `${t.files} entries` : 'Empty') : t.size;
    const sub = t.id === 'dns' ? 'DNS client cache' : t.detail;
    html += `<label class="target ${checked ? 'checked' : ''}">
      <input type="checkbox" class="cbx t-cbx" data-id="${esc(t.id)}" ${checked ? 'checked' : ''}>
      <div class="target-main">
        <div class="target-name">${esc(t.name)} <span class="badge b-${esc(t.risk)}">${esc(t.risk)} risk</span></div>
        <div class="target-desc">${esc(t.desc)}</div>
      </div>
      <div class="target-size"><b style="${isEmpty ? 'color:var(--dim)' : ''}">${esc(main)}</b><span>${esc(sub)}</span></div>
    </label>`;
  }
  html += `</div>`;
  return html;
}

async function scanCleaner(opts) {
  const keepResult = !!(opts && opts.keepResult);
  if (S.cleanScanning) return;
  S.cleanScanning = true;
  if (!keepResult) S.cleanResult = null;
  renderCleanBody();
  try {
    const r = await api('/api/clean/scan');
    S.cleanTargets = r.targets || [];
    const ids = new Set(S.cleanTargets.map(t => t.id));
    if (!S.cleanSelTouched) {
      S.cleanSel = new Set(S.cleanTargets.filter(t => t.risk === 'low' && (t.files > 0 || t.bytes > 0)).map(t => t.id));
    } else {
      S.cleanSel = new Set([...S.cleanSel].filter(id => ids.has(id)));
    }
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    S.cleanScanning = false;
    renderCleanBody();
  }
}

async function runClean() {
  if (S.cleanBusy || S.cleanScanning) return;
  const ids = [...S.cleanSel];
  if (!ids.length) return;
  const byId = Object.fromEntries(S.cleanTargets.map(t => [t.id, t]));
  const selected = ids.map(id => byId[id]).filter(Boolean);
  const risky = selected.filter(t => t.risk !== 'low');
  const rows = selected.map(t => {
    const size = t.id === 'dns' ? `${t.files} entries` : t.size;
    return `<div><span style="color:#cfd6e4">${esc(t.name)} <span class="badge b-${esc(t.risk)}">${esc(t.risk)}</span></span><span>${esc(size)}</span></div>`;
  }).join('');
  const ok = await modal({
    title: 'Clean the selected areas?',
    icon: I.trash, danger: selected.some(t => t.risk !== 'low'),
    confirmText: `Clean ${ids.length} ${ids.length === 1 ? 'area' : 'areas'}`,
    body: `<p>These files are <b>permanently removed</b>. Anything in use is skipped automatically.</p><div class="modal-list">${rows}</div>${risky.length ? `<p style="margin-top:10px;color:#fcd34d">Includes ${risky.length} medium-risk area${risky.length > 1 ? 's' : ''}: ${esc(risky.map(t => t.name).join(', '))}. Make sure you want these removed.</p>` : ''}`,
  });
  if (!ok) return;
  S.cleanBusy = true;
  S.cleanResult = null;
  renderCleanBody();
  try {
    const r = await api('/api/clean/run', { method: 'POST', body: { ids } });
    S.cleanResult = r;
    S.cleanBusy = false;
    if (recordClean) recordClean(r);
    S.cleanSelTouched = false;
    toast(`Cleanup & optimization complete — ${r.freed_text} freed, ${r.deleted} files removed${r.dns_flushed ? ', DNS flushed' : ''}`, 'ok', 5200);
    // Refresh app state (system drives, tweak counts, header) so every screen shows the new, more optimised state.
    try { if (reloadState) await reloadState(true); } catch (e) { /* state refresh is best-effort */ }
    await scanCleaner({ keepResult: true });
  } catch (e) {
    S.cleanBusy = false;
    toast(e.message, 'error');
    renderCleanBody();
  }
}

// ── Game Cleaner ───────────────────────────────────────────
function gamesBodyHTML() {
  if (!S.games) return loading('Scanning game folders for logs, caches and leftovers…');
  const all = S.games.flatMap(g => g.items);
  const sel = all.filter(i => S.gamesSel.has(i.id));
  const totalBytes = sel.reduce((n, i) => n + i.bytes, 0);
  let html = `<div class="toolbar">
    <span class="total-pill">Selected: <b>${fmtBytes(totalBytes)}</b>&nbsp;· ${sel.length} ${sel.length === 1 ? 'item' : 'items'}</span>
    <span class="spacer"></span>
    <button class="btn sm" data-act="games-scan" ${S.gamesLoading || S.gamesBusy ? 'disabled' : ''}>${I.refresh} ${S.gamesLoading ? 'Scanning…' : 'Rescan'}</button>
    <button class="btn primary" data-act="games-run" ${(!sel.length || S.gamesBusy || S.gamesLoading) ? 'disabled' : ''}>${S.gamesBusy ? '<span class="spin" style="width:13px;height:13px;border-width:2px"></span> Cleaning…' : I.trash + ` Clean Selected (${sel.length})`}</button>
  </div>`;
  for (const g of S.games) {
    const live = g.items.filter(i => i.exists);
    const gtotal = live.reduce((n, i) => n + i.bytes, 0);
    html += `<div class="game-card">
      <div class="game-head">
        <h3>${esc(g.name)}</h3>
        ${g.installed ? '<span class="badge b-ok">Detected</span>' : '<span class="badge b-off">Not installed</span>'}
        ${(live.length && !g.installed) ? '<span class="badge b-warn">Leftover files found</span>' : ''}
        <span style="flex:1"></span>
        <span class="panel-sub">${live.length ? fmtBytes(gtotal) + ' found' : 'Nothing found'}</span>
      </div>`;
    if (!live.length) {
      html += `<div class="game-empty">Nothing to clean here${g.installed ? '' : ' — the game does not appear to be installed on this PC'}.</div>`;
    } else {
      html += `<div class="game-items">` + live.map(it => {
        const checked = S.gamesSel.has(it.id);
        return `<label class="game-item ${checked ? 'checked' : ''}">
          <input type="checkbox" class="cbx g-cbx" data-id="${esc(it.id)}" ${checked ? 'checked' : ''}>
          <span class="gi-name">${esc(it.name)} <span class="badge b-${esc(it.risk)}">${esc(it.risk)} risk</span></span>
          <span class="gi-size">${esc(it.size)} · ${it.files} ${it.files === 1 ? 'file' : 'files'}</span>
        </label>`;
      }).join('') + `</div>`;
    }
    html += `</div>`;
  }
  html += `<div class="panel-sub" style="margin-top:6px">Steam libraries are discovered from Steam's own configuration. Only the selected caches, logs and temporary files are removed — game installs and settings stay untouched.</div>`;
  return html;
}

async function loadGames() {
  if (S.gamesLoading) return;
  S.gamesLoading = true;
  if (onClean('games')) renderCleanBody();
  try {
    const r = await api('/api/games/scan');
    S.games = r.games || [];
    S.gamesSel = new Set(S.games.flatMap(g => g.items).filter(i => i.exists && i.on).map(i => i.id));
  } catch (e) {
    toast(e.message, 'error');
    if (!S.games) S.games = [];
  } finally {
    S.gamesLoading = false;
    if (onClean('games')) renderCleanBody();
  }
}

async function runGames() {
  if (S.gamesBusy || S.gamesLoading) return;
  const ids = [...S.gamesSel];
  if (!ids.length) return;
  const byId = Object.fromEntries((S.games || []).flatMap(g => g.items).map(i => [i.id, i]));
  const sel = ids.map(id => byId[id]).filter(Boolean);
  const risky = sel.filter(i => i.risk !== 'low');
  const bytes = sel.reduce((n, i) => n + i.bytes, 0);
  const ok = await modal({
    title: 'Clean selected game files?',
    icon: I.trash, danger: risky.length > 0,
    confirmText: `Clean ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`,
    body: `<p>This permanently removes the selected caches, logs and temporary files (<b>${esc(fmtBytes(bytes))}</b>). Game installs, configs and saves are not touched.</p>
      <div class="modal-list">${sel.map(i => `<div><span style="color:#cfd6e4">${esc(i.name)} <span class="badge b-${esc(i.risk)}">${esc(i.risk)}</span></span><span>${esc(i.size)}</span></div>`).join('')}</div>
      ${risky.length ? `<p style="margin-top:10px;color:#fcd34d">Contains ${risky.length} medium-risk item${risky.length > 1 ? 's' : ''} such as demos, replays or crash dumps — these cannot be recovered.</p>` : ''}`,
  });
  if (!ok) return;
  S.gamesBusy = true;
  renderCleanBody();
  try {
    const r = await api('/api/games/run', { method: 'POST', body: { ids } });
    S.gamesBusy = false;
    if (r.drives && applyDrives) applyDrives(r.drives);
    try { if (reloadState) await reloadState(true); } catch (e) { /* best-effort refresh */ }
    toast(`Removed ${r.deleted} files — ${r.freed_text} freed${r.skipped ? ` (${r.skipped} in use skipped)` : ''}`, 'ok', 5000);
    await loadGames();
  } catch (e) {
    S.gamesBusy = false;
    toast(e.message, 'error');
    renderCleanBody();
  }
}

// ── Startup Manager ────────────────────────────────────────
function startupBodyHTML() {
  if (!S.startup) return loading('Reading startup entries from the registry and Startup folders…');
  const admin = S.data.system.admin;
  const items = S.startup;
  const enabledN = items.filter(i => i.enabled).length;
  let html = '';
  if (!admin) html += `<div class="notice info">${I.info}<div class="grow">Machine-wide (all users) entries need administrator rights to change. Current-user entries work in limited mode.</div></div>`;
  html += `<div class="toolbar">
    <span class="total-pill"><b>${items.length}</b>&nbsp;startup items · <b>${enabledN}</b> enabled</span>
    <span class="spacer"></span>
    <button class="btn sm" data-act="startup-refresh">${I.refresh} Refresh</button>
  </div>`;
  if (!items.length) return html + `<div class="empty"><b>No startup items found</b>Nothing is set to launch automatically when you sign in.</div>`;
  html += items.map(it => {
    const locked = it.needs_admin && !admin;
    return `<div class="lrow ${it.enabled ? '' : 'off'}">
      <div class="grow">
        <div class="ltitle">${esc(it.name)} <span class="badge ${it.needs_admin ? 'b-admin' : 'b-off'}">${esc(it.source)}</span>${it.enabled ? '' : '<span class="badge b-off">Disabled</span>'}</div>
        <div class="lsub mono" title="${esc(it.cmd)}">${esc(it.cmd)}</div>
      </div>
      <div class="actions">
        <button class="switch ${locked ? 'locked' : ''}" role="switch" aria-checked="${it.enabled ? 'true' : 'false'}" data-act="startup-toggle" data-id="${esc(it.id)}" data-enable="${it.enabled ? '0' : '1'}" title="${locked ? 'Requires administrator rights' : (it.enabled ? 'Disable at startup' : 'Enable at startup')}"></button>
        <button class="btn xs ghost" data-act="startup-delete" data-id="${esc(it.id)}" ${locked ? 'disabled' : ''} title="${locked ? 'Requires administrator rights' : 'Remove this startup entry'}">Remove</button>
      </div>
    </div>`;
  }).join('');
  return html;
}

async function loadStartup() {
  if (S.startupLoading) return;
  S.startupLoading = true;
  if (onClean('startup')) renderCleanBody();
  try {
    const r = await api('/api/startup');
    S.startup = r.items || [];
  } catch (e) {
    toast(e.message, 'error');
    if (!S.startup) S.startup = [];
  } finally {
    S.startupLoading = false;
    if (onClean('startup')) renderCleanBody();
  }
}

async function toggleStartup(id, enable) {
  if (S.startupBusy) return;
  S.startupBusy = true;
  try {
    const r = await api('/api/startup/toggle', { method: 'POST', body: { id, enable } });
    if (r.ok) {
      const it = (S.startup || []).find(x => x.id === id);
      if (it) it.enabled = enable;
      toast(r.message || 'Startup item updated', 'ok', 2600);
    } else {
      toast(r.message || 'Could not change this startup item', 'error', 6000);
    }
  } catch (e) { toast(e.message, 'error'); }
  finally {
    S.startupBusy = false;
    if (onClean('startup')) renderCleanBody();
  }
}

async function deleteStartup(id) {
  const it = (S.startup || []).find(x => x.id === id);
  if (!it) return;
  const ok = await modal({
    title: `Remove "${it.name}" from startup?`,
    icon: I.trash, danger: true, confirmText: 'Remove entry',
    body: `<p><b>${esc(it.name)}</b> will no longer launch when Windows starts.</p>
      <p style="margin-top:6px">Command: <code style="font-family:var(--mono);font-size:12px;color:#cfd6e4;word-break:break-all">${esc(it.cmd)}</code></p>
      <p style="margin-top:8px">${it.kind === 'folder' ? 'The shortcut file is deleted from the Startup folder.' : 'The value is removed from the registry Run key.'} The app itself stays installed.</p>`,
  });
  if (!ok) return;
  try {
    const r = await api('/api/startup/delete', { method: 'POST', body: { id } });
    if (r.ok) {
      S.startup = (S.startup || []).filter(x => x.id !== id);
      toast(r.message || 'Startup entry removed', 'ok', 2600);
    } else toast(r.message || 'Could not remove this entry', 'error', 6000);
  } catch (e) { toast(e.message, 'error'); }
  finally { if (onClean('startup')) renderCleanBody(); }
}

// ── Storage Analyzer ───────────────────────────────────────
function storageBodyHTML() {
  const st = S.storage;
  const drives = (st && st.drives && st.drives.length ? st.drives : null) || S.drivesCache || S.data.system.drives || [];
  let html = '';
  if (drives.length) {
    html += `<div class="drive-cards">` + drives.map(d => {
      const active = st && st.path && st.path.toUpperCase().startsWith(d.letter.toUpperCase());
      return `<button class="drive-card ${active ? 'active' : ''}" data-act="storage-open" data-path="${esc(d.path)}">
        <div class="dc-top"><b>${esc(d.letter)}</b><span>${d.pct}% used</span></div>
        <div class="progress"><i style="width:${Math.min(100, d.pct)}%"></i></div>
        <div class="dc-sub"><span>${esc(d.free_text)} free</span><span>${esc(d.total_text)}</span></div>
      </button>`;
    }).join('') + `</div>`;
  }
  const admin = S.data.system.admin;
  const activeLetter = st && st.path ? st.path.slice(0, 2).toUpperCase() : '';
  const optBusy = S.optimizing === 'all' || (!!activeLetter && S.optimizing === activeLetter);
  html += `<div class="drive-opt">
    <div class="drive-opt-txt"><b>${ic('zap')} Windows Drive Optimiser</b><span>Runs Windows' built-in <code style="font-family:var(--mono)">defrag /O</code> — TRIM / retrim on SSDs and classic defrag on hard drives. ${admin ? 'Keeps drives fast without touching your files.' : 'Requires administrator rights — relaunch elevated to use it.'}</span></div>
    <div class="drive-opt-btns">
      <button class="btn sm" data-act="drive-optimize-all" type="button" ${S.optimizing ? 'disabled' : ''}>${S.optimizing === 'all' ? '<span class="spin" style="width:12px;height:12px;border-width:2px"></span> Optimising…' : ic('zap') + ' Optimize all drives'}</button>
      ${activeLetter ? `<button class="btn sm primary" data-act="drive-optimize" data-letter="${esc(activeLetter)}" type="button" ${S.optimizing ? 'disabled' : ''}>${optBusy ? '<span class="spin" style="width:12px;height:12px;border-width:2px"></span> Optimising…' : ic('zap') + ' Optimize ' + esc(activeLetter)}</button>` : ''}
    </div>
  </div>`;
  if (!st) {
    return html + (S.storageLoading ? loading('Measuring folder sizes…') : '');
  }
  if (!st.path) {
    return html + `<div class="empty"><b>Pick a drive to analyse</b>Select a drive above to see which folders use the most space. Large folders are measured in the background without following junctions or symlinks.</div>`;
  }
  html += `<div class="crumbbar">
    <button class="btn sm" data-act="storage-up" ${st.parent ? '' : 'disabled'}>${I.up} Up</button>
    <span class="path-text">${esc(st.path)}</span>
    <span style="flex:1"></span>
    <button class="btn sm" data-act="storage-open" data-path="${esc(st.path)}" ${S.storageLoading ? 'disabled' : ''}>${I.refresh} ${S.storageLoading ? 'Measuring…' : 'Refresh'}</button>
  </div>`;
  if (S.storageLoading) return html + loading('Measuring folder sizes…');
  if (st.error) return html + `<div class="empty"><b>Could not read this folder</b>${esc(st.error)}</div>`;
  html += `<div class="list-meta"><span>${st.count} item${st.count === 1 ? '' : 's'} · ${esc(st.total_text)} total</span><span>Click a folder to look inside</span></div>`;
  if (!st.children || !st.children.length) return html + `<div class="empty"><b>This folder is empty</b>Nothing to measure here.</div>`;
  html += `<div class="panel" style="padding:8px">` + st.children.map(c => `<div class="storage-row ${c.is_dir ? '' : 'static'}" ${c.is_dir ? `data-act="storage-open" data-path="${esc(c.path)}"` : ''} title="${esc(c.path)}">
    ${c.is_dir ? I.folder : I.file}
    <span class="sname">${esc(c.name)}</span>
    <span class="sbar"><i style="width:${Math.max(1.5, Math.min(100, c.pct))}%"></i></span>
    <span class="ssize">${esc(c.size)}</span>
    <span class="sfiles">${c.is_dir ? Number(c.files || 0).toLocaleString() + ' files' : 'file'}</span>
  </div>`).join('') + `</div>`;
  if (st.count > st.children.length) html += `<div class="panel-sub" style="margin-top:8px">Showing the ${st.children.length} largest of ${st.count} items.</div>`;
  return html;
}

async function loadStorage(path) {
  if (S.storageLoading) return;
  S.storageLoading = true;
  if (onClean('storage')) renderCleanBody();
  try {
    const q = path ? '?path=' + encodeURIComponent(path) : '';
    const r = await api('/api/storage' + q);
    if (r.drives) S.drivesCache = r.drives;
    S.storage = r;
    if (r.error) toast(r.error, 'error');
  } catch (e) {
    toast(e.message, 'error');
    if (S.storage) S.storage = Object.assign({}, S.storage, { error: e.message });
  } finally {
    S.storageLoading = false;
    if (onClean('storage')) renderCleanBody();
  }
}

// ── Services ───────────────────────────────────────────────
const SVC_MODES = { Auto: 'auto', Manual: 'demand', Disabled: 'disabled', Boot: 'boot', System: 'system' };

function svcListHTML() {
  const admin = S.data.system.admin;
  const f = S.servicesFilter;
  const q = f.q.trim().toLowerCase();
  const list = (S.services || []).filter(s => {
    if (q && !((s.name + ' ' + s.display + ' ' + s.path).toLowerCase().includes(q))) return false;
    switch (f.mode) {
      case 'running': return s.state === 'Running';
      case 'stopped': return s.state !== 'Running';
      case 'auto': return s.start === 'Auto';
      case 'manual': return s.start === 'Manual';
      case 'disabled': return s.start === 'Disabled';
      case 'nonwin': return !s.system;
    }
    return true;
  });
  const total = list.length, LIMIT = 220, shown = list.slice(0, LIMIT);
  let html = `<div class="list-meta"><span>${total} of ${(S.services || []).length} services${total > LIMIT ? ` · showing first ${LIMIT} — refine your search` : ''}</span><span>${admin ? 'Changes apply immediately' : 'Read-only in limited mode'}</span></div>`;
  if (!total) return html + `<div class="empty"><b>No services match</b>Try a different filter or search term.</div>`;
  html += shown.map(s => {
    const running = s.state === 'Running';
    const cur = SVC_MODES[s.start] || 'demand';
    const opts = [['auto', 'Automatic'], ['demand', 'Manual'], ['disabled', 'Disabled']];
    if (!['auto', 'demand', 'disabled'].includes(cur)) opts.unshift([cur, s.start]);
    const busy = S.svcBusy.has(s.name);
    const sel = `<select class="select sm" data-act="svc-mode" data-name="${esc(s.name)}" ${admin ? '' : 'disabled'} title="${admin ? 'Startup type' : 'Requires administrator rights'}">${opts.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const dis = admin ? '' : 'disabled';
    const acts = running
      ? `<button class="btn xs ${busy ? 'busy' : ''}" data-act="svc" data-name="${esc(s.name)}" data-action="restart" ${dis}>Restart</button><button class="btn xs" data-act="svc" data-name="${esc(s.name)}" data-action="stop" ${dis}>Stop</button>`
      : `<button class="btn xs success ${busy ? 'busy' : ''}" data-act="svc" data-name="${esc(s.name)}" data-action="start" ${dis}>Start</button>`;
    return `<div class="lrow ${running ? '' : 'off'}">
      <span class="state-dot ${running ? 'run' : 'stop'}"></span>
      <div class="grow">
        <div class="ltitle">${esc(s.display)} ${s.system ? '' : '<span class="badge b-rec">Third-party</span>'} ${running ? '' : '<span class="badge b-off">Stopped</span>'}</div>
        <div class="lsub mono" title="${esc(s.path || '')}">${esc(s.name)}${s.path ? ' · ' + esc(s.path) : ''}</div>
      </div>
      <div class="actions">${sel}${acts}</div>
    </div>`;
  }).join('');
  return html;
}

function servicesBodyHTML() {
  if (!S.services) return loading('Querying Windows services…');
  const admin = S.data.system.admin;
  const f = S.servicesFilter;
  let html = '';
  if (!admin) html += `<div class="notice info">${I.info}<div class="grow">Starting, stopping and reconfiguring services needs administrator mode. You can still browse and search all ${S.services.length} services.</div></div>`;
  html += `<div class="toolbar">
    <div class="search">${I.scan}<input id="svc-q" type="text" spellcheck="false" placeholder="Search services by name, description or path…" value="${esc(f.q)}" autocomplete="off"></div>
    <select class="select sm" id="svc-mode" title="Filter services">${[['all', 'All services'], ['running', 'Running'], ['stopped', 'Stopped'], ['auto', 'Automatic start'], ['manual', 'Manual start'], ['disabled', 'Disabled'], ['nonwin', 'Non-Windows only']].map(([v, l]) => `<option value="${v}" ${f.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <span class="spacer"></span>
    <button class="btn sm" data-act="services-refresh" ${S.servicesLoading ? 'disabled' : ''}>${I.refresh} ${S.servicesLoading ? 'Refreshing…' : 'Refresh'}</button>
  </div>
  <div id="svc-list">${svcListHTML()}</div>`;
  return html;
}

async function loadServices() {
  if (S.servicesLoading) return;
  S.servicesLoading = true;
  if (onClean('services')) renderCleanBody();
  try {
    const r = await api('/api/services');
    if (!r.ok) throw new Error(r.error || 'Could not list services');
    S.services = r.services || [];
  } catch (e) {
    toast(e.message, 'error');
    if (!S.services) S.services = [];
  } finally {
    S.servicesLoading = false;
    if (onClean('services')) renderCleanBody();
  }
}

async function serviceAction(name, action, mode) {
  if (!name || S.svcBusy.has(name)) return;
  if (!S.data.system.admin) { toast('Administrator rights are required to control services', 'warn'); return; }
  S.svcBusy.add(name);
  if (onClean('services')) renderCleanBody();
  try {
    const r = await api('/api/services/action', { method: 'POST', body: { name, action, mode } });
    if (r.ok) {
      const s = (S.services || []).find(x => x.name === name);
      if (s) {
        if (action === 'start' || action === 'restart') s.state = 'Running';
        if (action === 'stop') s.state = 'Stopped';
        if (action === 'mode') s.start = { auto: 'Auto', demand: 'Manual', disabled: 'Disabled' }[mode] || s.start;
      }
      toast(r.message || 'Done', 'ok', 2800);
    } else toast(r.message || 'Service action failed', 'error', 6500);
  } catch (e) { toast(e.message, 'error'); }
  finally {
    S.svcBusy.delete(name);
    if (onClean('services')) renderCleanBody();
  }
}

// ── Scheduled Tasks ────────────────────────────────────────
function taskListHTML() {
  const admin = S.data.system.admin;
  const f = S.tasksFilter;
  const q = f.q.trim().toLowerCase();
  const list = (S.tasks || []).filter(t => {
    if (q && !((t.name + ' ' + t.path).toLowerCase().includes(q))) return false;
    switch (f.mode) {
      case 'nonwin': return !t.system;
      case 'ready': return t.state === 'Ready';
      case 'running': return t.state === 'Running';
      case 'disabled': return t.state === 'Disabled';
    }
    return true;
  });
  const total = list.length, LIMIT = 200, shown = list.slice(0, LIMIT);
  let html = `<div class="list-meta"><span>${total} of ${(S.tasks || []).length} tasks${total > LIMIT ? ` · showing first ${LIMIT} — refine your search` : ''}</span><span>${admin ? 'Changes apply immediately' : 'Read-only in limited mode'}</span></div>`;
  if (!total) return html + `<div class="empty"><b>No tasks match</b>Try a different filter or search term.</div>`;
  html += shown.map(t => {
    const dis = admin ? '' : 'disabled';
    const key = t.path + t.name;
    const busy = S.taskBusy.has(key);
    const running = t.state === 'Running', disabled = t.state === 'Disabled';
    const safe = `data-path="${esc(t.path)}" data-name="${esc(t.name)}"`;
    let acts = '';
    if (!disabled) acts += `<button class="btn xs ${busy ? 'busy' : ''}" data-act="task" ${safe} data-action="run" ${dis}>Run</button>`;
    if (running) acts += `<button class="btn xs" data-act="task" ${safe} data-action="stop" ${dis}>Stop</button>`;
    acts += disabled
      ? `<button class="btn xs success" data-act="task" ${safe} data-action="enable" ${dis}>Enable</button>`
      : `<button class="btn xs" data-act="task" ${safe} data-action="disable" ${dis}>Disable</button>`;
    const badge = running ? '<span class="badge b-ok">Running</span>' : disabled ? '<span class="badge b-off">Disabled</span>' : '';
    return `<div class="lrow ${disabled ? 'off' : ''}">
      <span class="state-dot ${running ? 'run' : 'stop'}"></span>
      <div class="grow">
        <div class="ltitle">${esc(t.name)} ${t.system ? '' : '<span class="badge b-rec">Third-party</span>'} ${badge}</div>
        <div class="lsub mono" title="${esc(t.path + t.name)}">${esc(t.path)}${esc(t.name)}</div>
      </div>
      <div class="actions">${acts}</div>
    </div>`;
  }).join('');
  return html;
}

function tasksBodyHTML() {
  if (!S.tasks) return loading('Reading scheduled tasks…');
  const admin = S.data.system.admin;
  const f = S.tasksFilter;
  let html = '';
  if (!admin) html += `<div class="notice info">${I.info}<div class="grow">Enabling, disabling and running scheduled tasks needs administrator mode.</div></div>`;
  html += `<div class="toolbar">
    <div class="search">${I.scan}<input id="task-q" type="text" spellcheck="false" placeholder="Search tasks by name or folder…" value="${esc(f.q)}" autocomplete="off"></div>
    <select class="select sm" id="task-mode" title="Filter tasks">${[['all', 'All tasks'], ['nonwin', 'Non-Microsoft only'], ['ready', 'Ready'], ['running', 'Running'], ['disabled', 'Disabled']].map(([v, l]) => `<option value="${v}" ${f.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <span class="spacer"></span>
    <button class="btn sm" data-act="tasks-refresh" ${S.tasksLoading ? 'disabled' : ''}>${I.refresh} ${S.tasksLoading ? 'Refreshing…' : 'Refresh'}</button>
  </div>
  <div id="task-list">${taskListHTML()}</div>`;
  return html;
}

async function loadTasks() {
  if (S.tasksLoading) return;
  S.tasksLoading = true;
  if (onClean('tasks')) renderCleanBody();
  try {
    const r = await api('/api/tasks');
    if (!r.ok) throw new Error(r.error || 'Could not list scheduled tasks');
    S.tasks = r.tasks || [];
  } catch (e) {
    toast(e.message, 'error');
    if (!S.tasks) S.tasks = [];
  } finally {
    S.tasksLoading = false;
    if (onClean('tasks')) renderCleanBody();
  }
}

async function taskAction(path, name, action) {
  const key = path + name;
  if (S.taskBusy.has(key)) return;
  if (!S.data.system.admin) { toast('Administrator rights are required to control scheduled tasks', 'warn'); return; }
  S.taskBusy.add(key);
  if (onClean('tasks')) renderCleanBody();
  try {
    const r = await api('/api/tasks/action', { method: 'POST', body: { path, name, action } });
    if (r.ok) {
      const t = (S.tasks || []).find(x => x.path === path && x.name === name);
      if (t) {
        if (action === 'enable' || action === 'stop') t.state = 'Ready';
        else if (action === 'disable') t.state = 'Disabled';
        else if (action === 'run') t.state = 'Running';
      }
      toast(r.message || 'Task updated', 'ok', 2600);
    } else toast(r.message || 'Task action failed', 'error', 6500);
  } catch (e) { toast(e.message, 'error'); }
  finally {
    S.taskBusy.delete(key);
    if (onClean('tasks')) renderCleanBody();
  }
}

  // ── event shims for the core dispatcher ──────────────────
  function handleClick(el, act) {
    switch (act) {
      case 'clean-scan': scanCleaner(); return true;
      case 'clean-run': runClean(); return true;
      case 'games-scan': loadGames(); return true;
      case 'games-run': runGames(); return true;
      case 'startup-toggle':
        if (el.classList.contains('locked')) { toast('Administrator rights are required to change machine-wide startup items', 'warn', 4600); return true; }
        toggleStartup(el.dataset.id, el.dataset.enable === '1');
        return true;
      case 'startup-delete': deleteStartup(el.dataset.id); return true;
      case 'startup-refresh': S.startup = null; loadStartup(); return true;
      case 'storage-open': loadStorage(el.dataset.path); return true;
      case 'storage-up': if (S.storage && S.storage.parent) loadStorage(S.storage.parent); return true;
      case 'services-refresh': loadServices(); return true;
      case 'svc': serviceAction(el.dataset.name, el.dataset.action); return true;
      case 'tasks-refresh': loadTasks(); return true;
      case 'task': taskAction(el.dataset.path, el.dataset.name, el.dataset.action); return true;
      case 'net-refresh': ensureNetInfo(true); return true;
    }
    return false;
  }

  function handleInput(t) {
    if (t.id === 'svc-q') {
      S.servicesFilter.q = t.value;
      const el = $('#svc-list'); if (el) el.innerHTML = svcListHTML();
      return true;
    }
    if (t.id === 'task-q') {
      S.tasksFilter.q = t.value;
      const el = $('#task-list'); if (el) el.innerHTML = taskListHTML();
      return true;
    }
    return false;
  }

  function handleChange(t) {
    if (t.classList.contains('t-cbx')) {
      const id = t.dataset.id;
      if (t.checked) S.cleanSel.add(id); else S.cleanSel.delete(id);
      S.cleanSelTouched = true;
      renderCleanBody();
      return true;
    }
    if (t.classList.contains('g-cbx')) {
      const id = t.dataset.id;
      if (t.checked) S.gamesSel.add(id); else S.gamesSel.delete(id);
      renderCleanBody();
      return true;
    }
    if (t.id === 'svc-mode') {
      S.servicesFilter.mode = t.value;
      const el = $('#svc-list'); if (el) el.innerHTML = svcListHTML();
      return true;
    }
    if (t.id === 'task-mode') {
      S.tasksFilter.mode = t.value;
      const el = $('#task-list'); if (el) el.innerHTML = taskListHTML();
      return true;
    }
    if (t.id === 'ping-host') {
      PING.host = t.value || '1.1.1.1';
      PING.samples = [];
      updatePingUI(); drawPing(); pingTick();
      return true;
    }
    if (t.dataset && t.dataset.act === 'svc-mode') {
      serviceAction(t.dataset.name, 'mode', t.value);
      return true;
    }
    return false;
  }

  /* Called by the core when the Network Monitor view (#/net) is rendered. */
  function mountNet() {
    updatePingUI();
    requestAnimationFrame(drawPing);
    ensureNetInfo();
    startPing();
  }
  /* Called when leaving any page (core resets timers). */
  function resetNet() {
    stopPing();
    PING.samples = [];
  }

  return {
    // network
    netDashHTML, adaptersHTML, refreshNetDash, ensureNetInfo, startPing, stopPing, updatePingUI, drawPing, mountNet, resetNet, PING,
    // clean
    ensureCleanData, renderCleanBody, cleanBodyHTML, cleanTab,
    scanCleaner, runClean, loadGames, runGames, loadStartup, toggleStartup, deleteStartup, loadStorage, loadServices, serviceAction, loadTasks, taskAction,
    // events
    handleClick, handleInput, handleChange,
  };
};

})();
