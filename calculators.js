(function () {
  'use strict';
  const D = window.Desk, T = window.TradeMath, { $, money, cls } = D;
  const vals = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, k === 'segment' ? v : v.trim() === '' ? NaN : Number(v.replace(/,/g, ''))]));
  const row = (k, v, c = '') => `<dt class="${c.includes('sum') ? 'sum' : ''}">${k}</dt><dd class="${c}">${v}</dd>`;
  const bind = (id, fn) => { $(id).oninput = fn; $(id).onsubmit = e => e.preventDefault(); fn(); };

  bind('risk', () => {
    const v = vals($('risk')), r = T.positionSize(v);
    if (!r) { $('riskO').innerHTML = '<dt>Enter capital, risk, entry and a different stop price.</dt>'; return; }
    const lots = v.lot > 1;
    $('riskO').innerHTML = row('Quantity', `${D.inr(r.qty, 0)}${lots ? ` (${r.lots} lots)` : ''}`, 'sum') +
      (r.qty ? '' : `<dt class="warn" style="grid-column:1/-1">${lots ? 'One lot' : 'One unit'} would risk ${money(r.oneLotLoss)}, more than your limit of ${money(r.budget)}.</dt>`) +
      row('Loss if the stop is hit', money(r.loss), 'dn') +
      (r.wrongWay ? `<dt class="warn" style="grid-column:1/-1">The target is on the wrong side of the entry for a ${r.long ? 'buy' : 'sell'}.</dt>` : r.rr ? row('Profit at target', money(r.profit), 'up') + row('Risk to reward', `1 : ${r.rr.toFixed(2)}`) + row('Win rate needed to break even', `${r.breakEvenWinRate.toFixed(0)}%`) : '') +
      row('Money needed at entry price', money(r.value)) + '<dt style="grid-column:1/-1">Before charges. Fast markets can fill a stop at a worse price.</dt>';
  });
  bind('fee', () => {
    const v = vals($('fee')), c = v.buy > 0 && v.sell >= 0 ? T.charges({ ...v, date: D.ist(Date.now()) }) : null;
    if (!c) { $('feeO').innerHTML = '<dt>Enter quantity, buy and sell prices.</dt>'; return; }
    const gross = (v.sell - v.buy) * v.qty, net = gross - c.total;
    $('feeO').innerHTML = row('Brokerage', money(c.brokerage, 2)) + row('Securities transaction tax', money(c.stt, 2)) + row('Exchange charges', money(c.exchange, 2)) + row('GST', money(c.gst, 2)) + row('Stamp duty', money(c.stamp, 2)) + row('SEBI fee', money(c.sebi, 2)) + (c.dp ? row('Demat charge', money(c.dp, 2)) : '') +
      row('Total charges', money(c.total, 2), 'sum') + row('Profit before charges', money(gross, 2), cls(gross)) + row('Profit after charges', money(net, 2), `sum ${cls(net)}`) + row('Price move that covers charges', `₹${(c.total / v.qty).toFixed(2)}`);
  });
  $('feeN').textContent = `Estimate for NSE on Upstox's standard plan, one buy and one sell order, rates read ${new Date(T.RATES_AS_OF).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Your contract note is final.`;

  const avg = $('avg');
  const addRow = (q = '', p = '') => {
    const d = document.createElement('div');
    d.style.cssText = 'display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end';
    d.innerHTML = `<label class="field">Quantity<input inputmode="decimal" value="${q}"></label><label class="field">Price<input inputmode="decimal" value="${p}"></label><button type="button" class="btn">Remove</button>`;
    d.lastChild.onclick = () => { d.remove(); average(); };
    avg.append(d);
  };
  function average() {
    const rows = [...avg.children].map(d => { const [q, p] = d.querySelectorAll('input'); return { qty: Number(q.value), price: Number(p.value) }; }), r = T.averagePrice(rows);
    $('avgO').innerHTML = r ? row('Average price', `₹${D.inr(r.average)}`, 'sum') + row('Total quantity', D.inr(r.qty, 0)) + row('Total cost', money(r.cost, 2)) : '<dt>Enter at least one purchase.</dt>';
  }
  addRow(50, 400); addRow(50, 360);
  avg.oninput = average; $('more').onclick = () => { addRow(); avg.lastChild.querySelector('input').focus(); };
  average();

  bind('sip', () => {
    const r = T.sip(vals($('sip')));
    $('sipO').innerHTML = r ? row('Value at the end', money(r.value), 'sum') + row('You put in', money(r.invested)) + row('Growth', money(r.gain), cls(r.gain)) : '<dt>Enter an amount, a return and a number of years.</dt>';
  });
})();
