(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ok = v => typeof v === 'number' && Number.isFinite(v);
  const pct = (v, d = 2) => (ok(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}%` : '–');
  const pts = v => (ok(v) ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '–');
  const cls = v => (v > 0 ? 'up' : v < 0 ? 'dn' : 'mut');
  const clock = m => `${String(Math.floor((555 + m) / 60)).padStart(2, '0')}:${String((555 + m) % 60).padStart(2, '0')}`;
  const PART_NAMES = { heavyweights: 'Heavyweight stocks', futures: 'Futures buying and OI', volume: 'Unusual volume', vwap: 'Price vs VWAP' };

  const q = new URLSearchParams(location.search);
  const INDEX_IDS = ['NIFTY', 'BANKNIFTY', 'SENSEX'];
  const rawIdx = (q.get('index') || 'NIFTY').toUpperCase();
  const ui = { index: INDEX_IDS.includes(rawIdx) ? rawIdx : 'NIFTY', demo: q.get('demo') === '1', sector: null };
  let D = null, seq = 0, failed = 0, autoDemo = !q.has('demo');
  let dotHits = [], geo = null, cross = null;

  function syncUrl() {
    history.replaceState(null, '', `?index=${ui.index}&demo=${ui.demo ? 1 : 0}`);
    for (const b of $('segIndex').children) b.setAttribute('aria-pressed', String(b.dataset.v === ui.index));
    for (const b of $('segMode').children) b.setAttribute('aria-pressed', String((b.dataset.v === 'demo') === ui.demo));
  }

  async function load() {
    const my = ++seq;
    try {
      const r = await fetch(`/api/pulse/snapshot?index=${ui.index}${ui.demo ? '&demo=1' : ''}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      if (my !== seq) return; // the index or mode changed while this was loading
      failed = 0;
      // the app itself was started with --demo: open on the demo rather than an empty live page
      if (autoDemo && d.status.state === 'DEMO_ONLY') { autoDemo = false; ui.demo = true; syncUrl(); return load(); }
      autoDemo = false;
      D = d;
      render();
    } catch {
      if (my !== seq) return;
      failed++;
      if (failed >= 3) {
        $('root').classList.add('stale');
        $('state').innerHTML = '<b class="dn">Disconnected</b><br><span class="mut">The app is not answering. Check the server or the SSH tunnel.</span>';
      }
    }
  }

  const share = (bull, neutral, bear) =>
    `<div class="share"><i style="flex:${bull};background:var(--p-up)"></i><i style="flex:${neutral};background:var(--p-line)"></i><i style="flex:${bear};background:var(--p-dn)"></i></div>`;

  function render() {
    const s = D.status, b = D.breadth;
    const LABEL = { LIVE: ['up', 'Live'], DEMO: ['warn', 'Demo: simulated'], CLOSED: ['mut', 'Market closed'], STALLED: ['dn', 'Data stalled'], WAITING: ['warn', 'Waiting for data'], NOT_CONNECTED: ['warn', 'Not connected'], UNSUPPORTED: ['warn', 'Upstox needed'], DEMO_ONLY: ['warn', 'No live data'] };
    const [c, t] = LABEL[s.state] || ['mut', s.state];
    $('root').classList.toggle('stale', s.state === 'STALLED');
    $('state').innerHTML = `<b class="${c}">${t}</b> <span class="mut num">${new Date(D.ts).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })} IST</span>`;
    const notes = [s.note, s.universeNote].filter(Boolean).join(' ');
    $('banner').hidden = !notes;
    $('banner').textContent = notes;
    $('px').innerHTML = D.spot ? `${pts(D.spot.ltp)}<small class="${cls(D.spot.chg)}">${pct(D.spot.chg)}</small>` : '–';
    $('lag').innerHTML = D.lagging ? `<span class="mut">Lagging sector</span> <b>${esc(D.lagging.name)}</b> <span class="num ${cls(D.lagging.chg)}">${pct(D.lagging.chg)}</span>` : '';
    $('lead').innerHTML = D.leading ? `<span class="mut">Leading sector</span> <b>${esc(D.leading.name)}</b> <span class="num ${cls(D.leading.chg)}">${pct(D.leading.chg)}</span>` : '';

    $('counts').innerHTML =
      `<div class="up"><span>▲ Bullish stocks</span><span class="big num">${b.total ? b.bull : '–'}</span></div>` +
      `<div class="dn"><span>▼ Bearish stocks</span><span class="big num">${b.total ? b.bear : '–'}</span></div>` +
      share(b.bull, b.neutral, b.bear) + `<div class="mut"><span>Neither</span><span class="num">${b.neutral} of ${b.total}</span></div>`;

    if (ui.sector && !D.sectors.some(x => x.name === ui.sector)) ui.sector = null;
    const box = $('sectors');
    const names = D.sectors.map(x => x.name).join('|');
    // rebuild only when the order changes, so a focused or half-clicked button is not replaced every second
    if (box.dataset.names !== names) {
      box.dataset.names = names;
      box.innerHTML = D.sectors.map(x => `<button type="button" data-s="${esc(x.name)}"></button>`).join('') || '<p class="mut">No stock data yet.</p>';
    }
    D.sectors.forEach((x, i) => {
      const el = box.children[i];
      el.setAttribute('aria-pressed', String(ui.sector === x.name));
      el.title = `${x.bull} bullish, ${x.bear} bearish, ${x.neutral} neither. Net buying ${pct(x.deltaPct, 1)} of turnover.`;
      el.innerHTML = `<span class="r"><span>${esc(x.name)}</span><span class="num ${cls(x.chg)}">${pct(x.chg)}</span></span>${share(x.bull, x.neutral, x.bear)}`;
    });

    renderSide();
    drawRibbon();
    drawChart();
  }

  function renderSide() {
    const B = D.bias, T = D.track, F = D.futures, H = D.heavy;
    const vc = B.side === 'BULLISH' ? 'up' : B.side === 'BEARISH' ? 'dn' : 'mut';
    const word = { BULLISH: '▲ Bullish', BEARISH: '▼ Bearish', NEUTRAL: 'Neutral' }[B.side] || 'No reading yet';
    const missing = B.inputsTotal - B.inputsUsed;
    let h = `<div><h2>Current bias</h2><div class="verdict ${vc}">${word}</div>`;
    if (ok(B.score)) h += `<div class="scale" role="img" aria-label="Score ${B.score} on a scale from -1 to +1"><i style="left:${(B.score + 1) * 50}%"></i></div><div class="mut" style="display:flex;justify-content:space-between"><span>−1</span><span>Score <b class="num" style="color:var(--p-ink)">${B.score > 0 ? '+' : ''}${B.score.toFixed(2)}</b></span><span>+1</span></div>`;
    if (missing) h += `<div class="warn">${missing} of ${B.inputsTotal} inputs missing${ok(B.score) ? ', so this is less certain' : ''}.</div>`;
    h += '</div><div>';
    for (const [k, p] of Object.entries(B.parts)) {
      const v = p.value, w = ok(v) ? Math.abs(v) * 50 : 0;
      h += `<div class="row"><span>${PART_NAMES[k]} <span class="mut">${Math.round(p.weight * 100)}%</span></span><span class="mid">${w ? `<i style="${v > 0 ? 'left:50%' : `left:${50 - w}%`};width:${w}%;background:var(--p-${v > 0 ? 'up' : 'dn'})"></i>` : ''}</span><span class="num ${ok(v) ? cls(v) : 'mut'}">${ok(v) ? (v > 0 ? '+' : '') + v.toFixed(2) : 'n/a'}</span></div>`;
    }
    h += '</div><div><h2>Chance of going up</h2>';
    if (T.ready) h += `<div class="num" style="font-size:22px;font-weight:600">${T.upPct}%</div><div class="mut">The index was higher 30 minutes after ${T.upPct}% of ${T.readings} similar scores over ${T.days} days. After any score: ${T.baseUpPct}%.</div>`;
    else if (D.mode === 'DEMO') h += '<div class="mut">Measured from your own live sessions, so there is nothing to show in the demo.</div>';
    else h += `<div class="mut">Not enough history yet: ${T.readings} of ${T.minReadings} similar scores, ${T.days} of ${T.minDays} days. The app logs a score every 5 minutes and checks the index 30 minutes later.</div>`;
    h += '</div>';
    if (F) h += `<div><h2>Current-month future</h2><div><span class="mut">Price</span> <span class="num">${pts(F.ltp)}</span> <span class="num ${cls(F.chg)}">${pct(F.chg)}</span></div><div>${F.buildup ? `<b>${esc(F.buildup)}</b>` : '<span class="mut">OI not available yet</span>'} <span class="mut num">${ok(F.oiChgPct) ? `OI ${pct(F.oiChgPct, 1)}` : ''}</span></div><div class="mut">Buying share <span class="num">${ok(F.buyPct) ? F.buyPct + '%' : '–'}</span>, VWAP <span class="num">${pts(F.vwap)}</span></div></div>`;
    h += `<div><h2>Heavyweights</h2><div class="hv">${H.rows.map(r => `<div title="Index weight ${r.weight}%"><span>${esc(r.sym)}</span><span class="num ${cls(r.chg)}">${pct(r.chg)}</span></div>`).join('')}</div><div class="mut">Index weights as of ${esc(H.asOf)}</div></div>`;
    $('side').innerHTML = h;
  }

  function ctxOf(el) {
    const r = window.devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
    if (el.width !== Math.round(w * r) || el.height !== Math.round(h * r)) { el.width = Math.round(w * r); el.height = Math.round(h * r); }
    const c = el.getContext('2d');
    c.setTransform(r, 0, 0, r, 0, 0);
    c.clearRect(0, 0, w, h);
    return [c, w, h];
  }
  function palette() {
    const st = getComputedStyle(document.documentElement), g = n => st.getPropertyValue(n).trim();
    return { ink: g('--p-ink'), mut: g('--p-mut'), line: g('--p-line'), up: g('--p-up'), dn: g('--p-dn'), flat: g('--p-flat'), warn: g('--p-warn'), hot: g('--p-hot'), bg: g('--p-panel') };
  }
  const FONT = "11px 'JetBrains Mono', monospace";

  function drawRibbon() {
    const [c, w, h] = ctxOf($('ribbon')), P = palette();
    dotHits = [];
    if (!D.dots.length) { c.fillStyle = P.mut; c.font = '13px sans-serif'; c.fillText('No stock data yet', 4, h / 2); return; }
    const abs = D.dots.map(d => Math.abs(d[1])).sort((a, b) => a - b);
    const R = [2, 3, 4, 6, 8, 12].find(r => r >= abs[Math.floor(abs.length * 0.97)]) || 20;
    const x = v => 14 + ((Math.max(-R, Math.min(R, v)) + R) / (2 * R)) * (w - 28);
    const base = h - 20, step = 7, cols = new Map();
    c.font = FONT; c.textAlign = 'center'; c.fillStyle = P.mut; c.strokeStyle = P.line;
    for (let v = -R; v <= R; v += R / 4) { c.beginPath(); c.moveTo(x(v), 6); c.lineTo(x(v), base + 3); c.stroke(); if (w > 600 || Math.abs(v) % (R / 2) < 1e-9) c.fillText(`${v > 0 ? '+' : ''}${v}%`, Math.max(16, Math.min(w - 18, x(v))), h - 4); }
    for (const d of D.dots) { const k = Math.round(x(d[1]) / step); if (!cols.has(k)) cols.set(k, []); cols.get(k).push(d); }
    const tall = Math.max(...[...cols.values()].map(l => l.length));
    const dy = Math.min(step, (base - 10) / tall), big = new Set([...D.dots].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6).map(d => d[0]));
    for (const [k, list] of cols) list.forEach((d, i) => {
      const px = k * step, py = base - 4 - i * dy, dim = ui.sector && d[2] !== ui.sector;
      c.globalAlpha = dim ? 0.15 : 1;
      c.fillStyle = d[1] > 0 ? P.up : d[1] < 0 ? P.dn : P.flat;
      c.beginPath(); c.arc(px, py, 2.6, 0, 7); c.fill();
      if (big.has(d[0]) && !dim) { c.strokeStyle = P.ink; c.beginPath(); c.arc(px, py, 5, 0, 7); c.stroke(); }
      dotHits.push([px, py, d]);
    });
    c.globalAlpha = 1;
  }

  function niceStep(span, n) {
    const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw);
  }

  function drawChart() {
    const [c, w, h] = ctxOf($('chart')), P = palette(), sp = D.spot;
    geo = null;
    if (!D.price.length || !sp) {
      c.fillStyle = P.mut; c.font = '14px sans-serif'; c.textAlign = 'center';
      c.fillText(D.status.state === 'NOT_CONNECTED' ? 'Connect Upstox in Settings, or switch to Demo' : 'No index prices for this session yet', w / 2, h / 2);
      $('cap').textContent = '';
      return;
    }
    const small = w < 560, axisW = 62, profW = small ? 60 : Math.min(150, w * 0.18);
    const L = 6, plotR = w - axisW - profW - 8, T = 8, volH = Math.round(h * 0.17), B = h - 20 - volH - 10, volB = h - 20;
    const prev = sp.prev || D.price[0][1], pr = D.profile;
    let lo = Math.min(...D.price.map(p => p[1])), hi = Math.max(...D.price.map(p => p[1]));
    if (pr) { lo = Math.min(lo, pr.lo); hi = Math.max(hi, pr.lo + pr.step * pr.up.length); }
    const sel = ui.sector && D.sectors.find(s => s.name === ui.sector)?.line;
    // the axis fits the index; a chosen sector widens it so its line is never cut off
    if (sel) for (const v of sel) if (v !== null) { lo = Math.min(lo, prev * (1 + v / 100)); hi = Math.max(hi, prev * (1 + v / 100)); }
    const pad = (hi - lo) * 0.06 || prev * 0.001; lo -= pad; hi += pad;
    const x = m => L + (m / D.minutes) * (plotR - L), y = v => B - ((v - lo) / (hi - lo)) * (B - T);
    geo = { x, y, L, plotR, T, B, volB, lo, hi };

    c.font = FONT; c.lineWidth = 1;
    const st = niceStep(hi - lo, 7);
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) {
      c.strokeStyle = P.line; c.beginPath(); c.moveTo(L, y(v)); c.lineTo(w - axisW, y(v)); c.stroke();
      if (Math.abs(y(v) - y(sp.ltp)) > 14) { c.fillStyle = P.mut; c.textAlign = 'left'; c.fillText(v.toLocaleString('en-IN', { maximumFractionDigits: st < 1 ? 1 : 0 }), w - axisW + 5, y(v) + 4); }
    }
    c.textAlign = 'center';
    for (let m = 45; m < D.minutes; m += small ? 120 : 60) { c.strokeStyle = P.line; c.beginPath(); c.moveTo(x(m), T); c.lineTo(x(m), volB); c.stroke(); c.fillStyle = P.mut; c.fillText(clock(m), x(m), h - 5); }

    // unusual volume: the current price zone lights up
    if (D.breakout) { const z = pr ? pr.step * 2.5 : (hi - lo) * 0.05; c.fillStyle = P.hot; c.fillRect(L, y(sp.ltp + z), w - axisW - L, y(sp.ltp - z) - y(sp.ltp + z)); }

    c.save(); c.beginPath(); c.rect(L, T, plotR - L, B - T); c.clip();
    for (const s of D.sectors) {
      if (!s.line || s.name !== ui.sector) continue;
      c.strokeStyle = s.chg >= 0 ? P.up : P.dn; c.lineWidth = 1.8;
      c.beginPath(); let pen = false;
      s.line.forEach((v, i) => { if (v === null) { pen = false; return; } const X = x(Math.min(i * 5 + 5, D.price[D.price.length - 1][0] + 1)), Y = y(prev * (1 + v / 100)); pen ? c.lineTo(X, Y) : c.moveTo(X, Y); pen = true; });
      c.stroke();
    }
    c.strokeStyle = P.mut; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(L, y(prev)); c.lineTo(plotR, y(prev)); c.stroke(); c.setLineDash([]);
    c.strokeStyle = P.ink; c.lineWidth = 2.2; c.lineJoin = 'round'; c.beginPath();
    D.price.forEach(([m, v], i) => (i ? c.lineTo(x(m + 1), y(v)) : c.moveTo(x(m + 1), y(v)))); c.stroke();
    c.restore();
    if (y(prev) > T && y(prev) < B) { c.fillStyle = P.mut; c.textAlign = 'left'; c.fillText('Prev close', L + 2, y(prev) - 4); }

    // volume over time, 3-minute bars, coloured by the direction of the future in each minute group
    const bars = new Map();
    for (const [m, v, d] of D.volume) { const k = Math.floor(m / 3), a = bars.get(k) || [0, 0]; a[0] += v; a[1] += v * d; bars.set(k, a); }
    const mx = Math.max(1, ...[...bars.values()].map(a => a[0])), bw = Math.max(1, x(3) - x(0) - 1);
    for (const [k, [v, d]] of bars) { const bh = (v / mx) * volH; c.fillStyle = d > 0 ? P.up : d < 0 ? P.dn : P.flat; c.globalAlpha = 0.75; c.fillRect(x(k * 3), volB - bh, bw, bh); }
    c.globalAlpha = 1;

    // volume at price
    if (pr) {
      const X0 = w - axisW - 4, top = Math.max(...pr.up.map((v, i) => v + pr.down[i])), bh = Math.max(1, Math.abs(y(0) - y(pr.step)) - 1);
      pr.up.forEach((u, i) => {
        const d = pr.down[i], mid = pr.lo + (i + 0.5) * pr.step, uw = (u / top) * profW, dw = (d / top) * profW;
        c.globalAlpha = mid >= pr.vaLow && mid <= pr.vaHigh ? 0.9 : 0.35;
        c.fillStyle = P.up; c.fillRect(X0 - uw, y(mid) - bh / 2, uw, bh);
        c.fillStyle = P.dn; c.fillRect(X0 - uw - dw, y(mid) - bh / 2, dw, bh);
      });
      c.globalAlpha = 1; c.strokeStyle = P.warn; c.setLineDash([5, 3]); c.lineWidth = 1.2; c.beginPath(); c.moveTo(L, y(pr.poc)); c.lineTo(X0, y(pr.poc)); c.stroke(); c.setLineDash([]);
    }
    if (D.breakout) {
      const z = pr ? pr.step * 2.5 : (hi - lo) * 0.05, X = w - axisW - 1; c.strokeStyle = P.warn; c.lineWidth = 2;
      c.beginPath(); c.moveTo(X - 6, y(sp.ltp + z)); c.lineTo(X, y(sp.ltp + z)); c.lineTo(X, y(sp.ltp - z)); c.lineTo(X - 6, y(sp.ltp - z)); c.stroke();
    }
    // current price tag
    c.fillStyle = P.ink; c.fillRect(w - axisW + 1, y(sp.ltp) - 9, axisW - 1, 18); c.fillStyle = P.bg; c.textAlign = 'left'; c.fillText(sp.ltp.toLocaleString('en-IN', { maximumFractionDigits: 0 }), w - axisW + 5, y(sp.ltp) + 4);

    if (cross !== null) { const m = Math.max(0, Math.min(D.price.length - 1, cross)); c.strokeStyle = P.mut; c.lineWidth = 1; c.beginPath(); c.moveTo(x(D.price[m][0] + 1), T); c.lineTo(x(D.price[m][0] + 1), volB); c.stroke(); }

    $('cap').innerHTML =
      `<span><b style="color:var(--p-ink)">━</b> ${esc(D.name)}</span>` +
      (ui.sector ? `<span>${esc(ui.sector)} sector (click it again to clear)</span>` : '<span>Click a sector to compare it</span>') +
      (pr ? `<span><b class="warn">┅</b> Busiest price ${pts(pr.poc)}</span>` : '') +
      `<span>Volume now: ${ok(D.rvol) ? `<b class="${D.breakout ? 'warn' : ''}">${D.rvol.toFixed(1)}× usual</b>` : 'no comparison yet'}</span>`;
  }

  const tip = (e, text) => {
    const t = $('tip');
    if (!text) { t.hidden = true; return; }
    t.textContent = text; t.hidden = false;
    t.style.left = `${Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8)}px`;
    t.style.top = `${Math.min(e.clientY + 14, innerHeight - t.offsetHeight - 8)}px`;
  };
  $('ribbon').addEventListener('pointermove', e => {
    const r = e.target.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top;
    let best = null, bd = 100;
    for (const [px, py, d] of dotHits) { const q2 = (px - X) ** 2 + (py - Y) ** 2; if (q2 < bd) { bd = q2; best = d; } }
    tip(e, best && `${best[0]}  ${pct(best[1])}\n${best[2]}, ${['bearish', 'neither', 'bullish'][best[3] + 1]}`);
  });
  $('chart').addEventListener('pointermove', e => {
    if (!geo || !D.price.length) return;
    const r = e.target.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top;
    if (X > geo.plotR && D.profile) {
      const p = D.profile, v = geo.lo + ((geo.B - Y) / (geo.B - geo.T)) * (geo.hi - geo.lo), i = Math.floor((v - p.lo) / p.step);
      cross = null; drawChart();
      tip(e, i >= 0 && i < p.up.length ? `Around ${pts(p.lo + (i + 0.5) * p.step)}\nBuying ${p.up[i].toLocaleString('en-IN')}\nSelling ${p.down[i].toLocaleString('en-IN')}` : null);
      return;
    }
    const m = ((X - geo.L) / (geo.plotR - geo.L)) * D.minutes - 1;
    let k = 0; D.price.forEach((p, i) => { if (Math.abs(p[0] - m) < Math.abs(D.price[k][0] - m)) k = i; });
    cross = k; drawChart();
    const [mm, v] = D.price[k], vol = D.volume.find(z => z[0] === mm), prev = D.spot.prev;
    tip(e, `${clock(mm)}  ${pts(v)}${prev ? `  ${pct((v / prev - 1) * 100)}` : ''}${vol ? `\nFutures volume ${vol[1].toLocaleString('en-IN')}` : ''}`);
  });
  for (const id of ['ribbon', 'chart']) $(id).addEventListener('pointerleave', e => { cross = null; tip(e, null); if (D && id === 'chart') drawChart(); });
  $('sectors').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !D) return; ui.sector = ui.sector === b.dataset.s ? null : b.dataset.s; render(); });
  $('segIndex').addEventListener('click', e => { if (e.target.dataset.v) { ui.index = e.target.dataset.v; syncUrl(); load(); } });
  $('segMode').addEventListener('click', e => { if (e.target.dataset.v) { ui.demo = e.target.dataset.v === 'demo'; autoDemo = false; syncUrl(); load(); } });
  addEventListener('resize', () => { if (D) { drawRibbon(); drawChart(); } });
  new MutationObserver(() => D && render()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  syncUrl();
  (async function loop() {
    if (!document.hidden) await load();
    setTimeout(loop, 1000);
  })();
})();
