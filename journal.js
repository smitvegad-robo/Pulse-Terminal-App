(function () {
  'use strict';
  const D = window.Desk, T = window.TradeMath, { $, esc, money, cls } = D, f = $('f');
  const today = D.ist(Date.now());
  let trades = [], month = today.slice(0, 7), all = false, editing = null, sure = false;
  const done = t => t.exitDate || t.date;
  const label = t => `${t.symbol}${t.segment === 'OPT' ? ` ${t.strike ?? ''} ${t.optType}` : ''}`;
  const day = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });

  async function load() {
    try { trades = (await D.api('/api/journal/trades')).trades; $('note').hidden = true; }
    catch (e) { $('note').hidden = false; $('note').textContent = `The journal could not be loaded. ${e.message}`; }
    render();
  }
  function render() {
    $('month').value = month; $('month').disabled = all; $('allTime').setAttribute('aria-pressed', String(all));
    $('allTime').textContent = all ? 'Show one month' : 'All time';
    // open trades belong to now, so they always show
    const list = trades.filter(t => all || t.exit === null || done(t).startsWith(month)), s = T.journalStats(list);
    const k = (n, v, c = '') => `<div><dt>${n}</dt><dd class="num ${c}">${v}</dd></div>`;
    $('kpis').innerHTML = k('Net after charges', money(s.net), cls(s.net)) + k('Win rate', s.winRate === null ? '–' : `${Math.round(s.winRate)}%`) + k('Average win', money(s.avgWin), s.avgWin ? 'up' : '') + k('Average loss', money(s.avgLoss), s.avgLoss ? 'dn' : '') +
      k('Won per ₹1 lost', s.profitFactor === null ? '–' : `₹${s.profitFactor.toFixed(2)}`) + k('Biggest fall', money(s.drawdown ? -s.drawdown : 0)) + k('Charges paid', money(s.charges)) + k('Closed / open', `${s.closed} / ${s.open}`);
    equity(s);
    calendar(s);
    $('rows').innerHTML = list.length
      ? '<thead><tr><th>Date</th><th>Trade</th><th>First action</th><th class="r">Qty</th><th class="r">Entry</th><th class="r">Exit</th><th class="r">Charges</th><th class="r">Net</th><th class="r" title="Net result divided by what the stop put at risk">× risk</th><th>Setup and notes</th><th></th></tr></thead><tbody>' +
        list.map(t => {
          const x = T.tradeResult(t);
          return `<tr><td>${day(t.date)}</td><td><b>${esc(label(t))}</b><br><span class="mut">${T.SEGMENTS[t.segment]}</span></td><td>${t.side === 'LONG' ? 'Bought' : 'Sold'}</td><td class="r num">${D.inr(t.qty, 0)}</td><td class="r num">${D.inr(t.entry)}</td><td class="r num">${x.open ? 'Open' : D.inr(t.exit)}</td><td class="r num mut">${x.open ? '' : `${x.estimated ? '~' : ''}${money(x.charges)}`}</td><td class="r num ${cls(x.net)}">${x.open ? '' : money(x.net)}</td><td class="r num">${x.r === null ? '' : `${x.r.toFixed(1)}×`}</td><td class="notes">${t.setup ? `<b>${esc(t.setup)}</b> ` : ''}${esc(t.notes)}</td><td><button type="button" class="btn" data-id="${t.id}">Edit</button></td></tr>`;
        }).join('') + '</tbody>'
      : `<tbody><tr><td class="mut">${trades.length ? 'No trades in this month.' : 'No trades yet. Use Log a trade to add your first one.'}</td></tr></tbody>`;
    const sets = Object.entries(s.setups).sort((a, b) => b[1].net - a[1].net);
    $('setBox').hidden = !sets.length;
    $('sets').innerHTML = '<thead><tr><th>Setup</th><th class="r">Trades</th><th class="r">Win rate</th><th class="r">Net</th></tr></thead><tbody>' + sets.map(([n, x]) => `<tr><td>${esc(n)}</td><td class="r num">${x.n}</td><td class="r num">${Math.round((x.wins / x.n) * 100)}%</td><td class="r num ${cls(x.net)}">${money(x.net)}</td></tr>`).join('') + '</tbody>';
    $('setups').innerHTML = [...new Set(trades.map(t => t.setup).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('');
  }
  function equity(s) {
    const [c, w, h] = D.ctx($('eq')), P = D.colors(), pts = [0, ...s.equity.map(e => e.value)];
    $('eqNote').textContent = s.closed ? `${s.closed} closed trades` : '';
    c.font = "12px 'JetBrains Mono', monospace"; c.fillStyle = P.mut;
    if (pts.length < 2) { c.fillText('Appears after your first closed trade', 4, 24); return; }
    const lo = Math.min(...pts), hi = Math.max(...pts), y = v => h - 14 - ((v - lo) / (hi - lo || 1)) * (h - 34), x = i => 2 + (i / (pts.length - 1)) * (w - 90);
    c.strokeStyle = P.line; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, y(0)); c.lineTo(w, y(0)); c.stroke(); c.setLineDash([]);
    const end = pts[pts.length - 1];
    c.strokeStyle = end >= 0 ? P.up : P.dn; c.lineWidth = 2; c.beginPath(); pts.forEach((v, i) => (i ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)))); c.stroke();
    c.fillStyle = P.ink; c.fillText(money(end), x(pts.length - 1) + 6, y(end) + 4);
  }
  function calendar(s) {
    $('calBox').hidden = all;
    if (all) return;
    const [y, m] = month.split('-').map(Number), first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const big = Math.max(1, ...Object.values(s.days).map(Math.abs));
    let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('') + '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) {
      const v = s.days[`${month}-${String(d).padStart(2, '0')}`];
      h += `<div${v === undefined ? '' : ` style="background:color-mix(in srgb, var(--${v >= 0 ? 'bull' : 'bear'}) ${Math.round(12 + (Math.abs(v) / big) * 33)}%, var(--panel))"`}>${d}${v === undefined ? '' : `<b class="num" title="${money(v, 2)}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 })}</b>`}</div>`;
    }
    $('cal').innerHTML = h;
  }

  const read = () => Object.fromEntries(new FormData(f));
  const num = v => (v === '' || v === undefined ? null : Number(v));
  function preview() {
    const v = read();
    for (const el of f.querySelectorAll('[data-opt]')) el.hidden = v.segment !== 'OPT';
    const t = { ...v, qty: num(v.qty), entry: num(v.entry), exit: num(v.exit), stop: num(v.stop), charges: num(v.charges) };
    if (!(t.qty > 0) || !(t.entry > 0) || t.exit === null || !D.ok(t.exit)) { $('prev').textContent = ''; return; }
    const x = T.tradeResult(t);
    $('prev').innerHTML = `Before charges ${money(x.gross, 2)}, charges ${x.estimated ? 'about ' : ''}${money(x.charges, 2)}, <b class="${cls(x.net)}">net ${money(x.net, 2)}</b>`;
  }
  function open(t, symbol = '') {
    editing = t ? t.id : null; sure = false;
    f.reset();
    const v = t || { symbol, date: today, segment: 'OPT', side: 'LONG' };
    for (const el of f.elements) if (el.name && v[el.name] !== null && v[el.name] !== undefined) el.value = v[el.name];
    $('dlgT').textContent = t ? 'Edit trade' : 'Log a trade';
    $('del').hidden = !t; $('del').textContent = 'Delete'; $('err').textContent = '';
    preview();
    $('dlg').showModal();
  }
  f.oninput = preview;
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      const { trade } = await D.api(`/api/journal/trades${editing ? `/${editing}` : ''}`, { method: editing ? 'PUT' : 'POST', body: read() });
      if (trade.exit !== null) month = done(trade).slice(0, 7); // go to where the saved trade shows
      $('dlg').close();
      load();
    } catch (err) { $('err').textContent = err.message; }
  };
  $('del').onclick = async () => {
    if (!sure) { sure = true; $('del').textContent = 'Delete for good?'; return; }
    try { await D.api(`/api/journal/trades/${editing}`, { method: 'DELETE' }); $('dlg').close(); load(); } catch (err) { $('err').textContent = err.message; }
  };
  $('cancel').onclick = () => $('dlg').close();
  $('add').onclick = () => open(null);
  $('rows').onclick = e => { const b = e.target.closest('[data-id]'); if (b) open(trades.find(t => t.id === Number(b.dataset.id))); };
  $('month').onchange = e => { if (e.target.value) { month = e.target.value; render(); } };
  $('allTime').onclick = () => { all = !all; render(); };
  $('csv').onclick = () => {
    const cols = ['date', 'exitDate', 'symbol', 'segment', 'optType', 'strike', 'side', 'qty', 'entry', 'stop', 'exit', 'charges', 'net', 'setup', 'notes'];
    // a leading apostrophe stops a spreadsheet from running typed text as a formula
    const cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = [cols.join(','), ...trades.map(t => { const x = T.tradeResult(t); return cols.map(c => cell(c === 'net' ? x.net : c === 'charges' ? x.charges : t[c])).join(','); })].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' })); a.download = 'trading-journal.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  addEventListener('resize', render);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  load().then(() => { const q = new URLSearchParams(location.search); if (q.has('new')) { history.replaceState(null, '', './journal.html'); open(null, q.get('new').slice(0, 30)); } });
})();
