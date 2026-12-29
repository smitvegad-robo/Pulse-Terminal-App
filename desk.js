/* Shared by the Home, Sectors, Journal and Calculators pages. */
window.Desk = (function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ok = v => typeof v === 'number' && Number.isFinite(v);
  const pct = (v, d = 2) => (ok(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}%` : '–');
  const inr = (v, d = 2) => (ok(v) ? v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
  const money = (v, d = 0) => (ok(v) ? `${v < 0 ? '−' : ''}₹${inr(Math.abs(v), d)}` : '–');
  const cls = v => (v > 0 ? 'up' : v < 0 ? 'dn' : 'mut');
  const store = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { return null; } };
  const clock = m => `${String(Math.floor((555 + m) / 60)).padStart(2, '0')}:${String((555 + m) % 60).padStart(2, '0')}`;
  const ist = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10);
  const share = x => `<div class="share"><i style="flex:${x.bull};background:var(--bull)"></i><i style="flex:${x.neutral};background:var(--hair)"></i><i style="flex:${x.bear};background:var(--bear)"></i></div>`;
  /** Tile background: stronger colour for a bigger move, full strength at 3%. */
  const heat = chg => `background:color-mix(in srgb, var(--${chg >= 0 ? 'bull' : 'bear'}) ${Math.round(8 + Math.min(1, Math.abs(chg) / 3) * 42)}%, var(--panel))`;

  function ctx(el) {
    const r = devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
    if (el.width !== Math.round(w * r) || el.height !== Math.round(h * r)) { el.width = Math.round(w * r); el.height = Math.round(h * r); }
    const c = el.getContext('2d');
    c.setTransform(r, 0, 0, r, 0, 0);
    c.clearRect(0, 0, w, h);
    return [c, w, h];
  }
  function colors() {
    const s = getComputedStyle(document.documentElement), g = n => s.getPropertyValue(n).trim();
    return { ink: g('--ink'), mut: g('--ink-2'), line: g('--hair'), up: g('--bull'), dn: g('--bear'), amber: g('--amber') };
  }
  /** Lines of % change on one shared scale: [{ data, color, width, alpha }], with a dashed line at 0%. */
  function plot(el, series, { slots = 75, pad = 3 } = {}) {
    const [c, w, h] = ctx(el);
    const all = series.flatMap(s => s.data).filter(ok);
    if (all.length < 2) return;
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), y = v => h - pad - ((v - lo) / (hi - lo || 1)) * (h - pad * 2), x = i => 1 + (i / (slots - 1)) * (w - 2);
    c.strokeStyle = colors().line; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, y(0)); c.lineTo(w, y(0)); c.stroke(); c.setLineDash([]);
    for (const s of series) {
      c.strokeStyle = s.color; c.lineWidth = s.width || 1.4; c.globalAlpha = s.alpha ?? 1; c.lineJoin = 'round'; c.beginPath();
      let pen = false;
      s.data.forEach((v, i) => { if (!ok(v)) return; pen ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)); pen = true; });
      c.stroke();
    }
    c.globalAlpha = 1;
    return { x, y, w, h };
  }

  async function api(url, opt) {
    const r = await fetch(url, opt && { ...opt, headers: { 'Content-Type': 'application/json' }, body: opt.body && JSON.stringify(opt.body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.error || `The app answered with an error (${r.status}).`);
    return d;
  }

  const STATE = { LIVE: ['up', 'Live'], DEMO: ['warn', 'Demo: simulated'], CLOSED: ['mut', 'Market closed'], STALLED: ['dn', 'Data stalled'], WAITING: ['warn', 'Waiting for data'], NOT_CONNECTED: ['warn', 'Not connected'], DEMO_ONLY: ['warn', 'No live data'] };
  let live = null;

  /** Header with stock search, Live/Demo and status, plus the refresh loop for the market pages. */
  function market({ title, render }) {
    const url = new URLSearchParams(location.search).get('demo');
    const me = (live = { demo: url !== null ? url === '1' : store('desk_demo') === '1', data: null, lines: {} });
    let auto = url === null, seq = 0, fails = 0, linesAt = 0;
    $('bar').innerHTML =
      `<h1>${title}</h1><div class="find"><input id="q" type="search" placeholder="Find a stock" aria-label="Find a stock" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="hits"><ul id="hits" role="listbox" hidden></ul></div>` +
      '<div class="seg" role="group" aria-label="Data" id="mode"><button type="button" data-v="0">Live</button><button type="button" data-v="1">Demo</button></div><div class="end" id="status" role="status"></div>';
    const marks = () => { for (const b of $('mode').children) b.setAttribute('aria-pressed', String((b.dataset.v === '1') === me.demo)); };
    const draw = () => { if (me.data) { render(me.data, me.lines); if ($('stock')?.open) drawStock(); } };
    async function load() {
      const my = ++seq, qs = me.demo ? '?demo=1' : '';
      try {
        const d = await api(`/api/market/snapshot${qs}`);
        if (my !== seq) return;
        if (auto && d.status.state === 'DEMO_ONLY') { auto = false; me.demo = true; marks(); return load(); }
        auto = false;
        if (Date.now() - linesAt > (me.demo ? 4000 : 15000)) {
          const lines = await api(`/api/market/lines${qs}`);
          if (my !== seq) return;
          me.lines = lines;
          linesAt = Date.now();
        }
        fails = 0;
        me.data = d;
        const [c, t] = STATE[d.status.state] || ['mut', d.status.state];
        $('status').innerHTML = `<b class="${c}">${t}</b> <span class="mut num">${new Date(d.ts).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })} IST</span>`;
        $('note').hidden = !d.status.note;
        $('note').textContent = d.status.note || '';
      } catch {
        if (my === seq && ++fails >= 3) $('status').innerHTML = '<b class="dn">Disconnected</b> <span class="mut">The app is not answering.</span>';
        return;
      }
      draw();
    }
    $('mode').onclick = e => { if (!e.target.dataset.v) return; me.demo = e.target.dataset.v === '1'; auto = false; store('desk_demo', me.demo ? '1' : '0'); linesAt = 0; marks(); load(); };
    addEventListener('resize', draw);
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    search();
    marks();
    (async function loop() { if (!document.hidden) await load(); setTimeout(loop, 2000); })();
    return me;
  }

  function search() {
    const q = $('q'), box = $('hits');
    let hits = [], at = 0;
    const show = () => {
      const s = q.value.trim().toUpperCase();
      hits = s && live.data ? live.data.stocks.filter(x => x.s.includes(s) || x.n.toUpperCase().includes(s)).sort((a, b) => b.s.startsWith(s) - a.s.startsWith(s) || a.s.localeCompare(b.s)).slice(0, 7) : [];
      at = Math.min(at, Math.max(0, hits.length - 1));
      box.hidden = !hits.length;
      q.setAttribute('aria-expanded', String(!box.hidden));
      box.innerHTML = hits.map((x, i) => `<li role="option" data-s="${esc(x.s)}" aria-selected="${i === at}"><span>${esc(x.s)}</span><span class="num ${cls(x.chg)}">${pct(x.chg)}</span></li>`).join('');
    };
    const pick = s => { q.value = ''; show(); openStock(s); };
    q.oninput = () => { at = 0; show(); };
    q.onkeydown = e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, Math.min(hits.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); show(); }
      // without preventDefault the same key press would also activate the panel's Close button
      else if (e.key === 'Enter' && hits[at]) { e.preventDefault(); pick(hits[at].s); }
      else if (e.key === 'Escape') { q.value = ''; show(); }
    };
    q.onblur = () => setTimeout(() => (box.hidden = true), 150);
    box.onmousedown = e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(li.dataset.s); } };
  }

  let shown = null;
  function openStock(sym) {
    let d = $('stock');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'stock';
      d.innerHTML = '<div class="head"><div id="skHead"></div><button type="button" class="btn" id="skX">Close</button></div><canvas id="skC" role="img" aria-label="Percent change through the day"></canvas><div id="skFacts" class="kpis"></div><div class="bar" style="margin-top:14px"><a class="btn go" id="skLog">Log a trade</a><a class="btn" href="./orderblock.html">Open the terminal</a></div>';
      document.body.append(d);
      $('skX').onclick = () => d.close();
      d.onclick = e => { if (e.target === d) d.close(); };
    }
    shown = sym;
    if (!d.open) d.showModal();
    drawStock();
  }
  function drawStock() {
    const s = live.data?.stocks.find(x => x.s === shown);
    if (!s) return;
    $('skHead').innerHTML = `<h2>${esc(s.s)}</h2><span class="mut">${esc(s.n)}, ${esc(s.sec)}</span>`;
    $('skLog').href = `/journal?new=${encodeURIComponent(s.s)}`;
    const fact = (k, v) => `<dl style="margin:0"><dt>${k}</dt><dd class="num" style="font-size:16px">${v}</dd></dl>`;
    $('skFacts').innerHTML =
      // demo prices are invented, so only the move is shown
      (live.demo ? '' : fact('Price', `₹${inr(s.ltp)}`)) + fact('Change', `<span class="${cls(s.chg)}">${pct(s.chg)}</span>`) +
      fact('Flow', ['<span class="dn">▼ Bearish</span>', 'Neither', '<span class="up">▲ Bullish</span>'][s.side + 1]) +
      fact('Futures OI', s.bu ? esc(s.bu.charAt(0) + s.bu.slice(1).toLowerCase()) : 'Not available') +
      (s.vwap && s.ltp ? fact('From VWAP', pct((s.ltp / s.vwap - 1) * 100)) : '');
    const el = $('skC'), line = live.lines[s.s] || [], P = colors();
    const g = plot(el, [{ data: line, color: s.chg >= 0 ? P.up : P.dn, width: 2 }], { pad: 22 });
    const c = el.getContext('2d');
    c.font = "11px 'JetBrains Mono', monospace"; c.fillStyle = P.mut;
    if (!g) { c.fillText('No prices for this session yet', 8, 30); return; }
    c.fillText('0% = previous close', 4, g.y(0) - 5);
    c.textAlign = 'center';
    for (let i = 9; i < 75; i += 12) c.fillText(clock(i * 5), g.x(i), g.h - 5);
    c.textAlign = 'left';
  }

  return { $, esc, ok, pct, inr, money, cls, heat, share, ctx, colors, plot, api, market, openStock, ist, clock };
})();
