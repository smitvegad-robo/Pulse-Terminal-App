(function () {
  'use strict';
  const D = window.Desk, { $, esc, pct, cls, money } = D;
  const EDGES = [[5, Infinity, '5%+'], [4, 5, '4–5'], [3, 4, '3–4'], [2, 3, '2–3'], [1, 2, '1–2'], [0, 1, '0–1']];

  function drawDepth(stocks) {
    const [c, w, h] = D.ctx($('depth')), P = D.colors();
    const up = EDGES.map(([a, b]) => stocks.filter(s => s.chg > 0 && s.chg >= a && s.chg < b).length);
    const dn = EDGES.map(([a, b]) => stocks.filter(s => s.chg < 0 && -s.chg >= a && -s.chg < b).length).reverse();
    const labels = [...EDGES.map(e => `+${e[2]}`), ...EDGES.map(e => `−${e[2]}`).reverse()], all = [...up, ...dn];
    const max = Math.max(1, ...all), slot = w / 12, small = w < 620;
    c.font = "12px 'JetBrains Mono', monospace"; c.textAlign = 'center';
    all.forEach((n, i) => {
      const x = i * slot, bh = (n / max) * (h - 48);
      c.fillStyle = i < 6 ? P.up : P.dn; c.globalAlpha = 0.85;
      c.fillRect(x + 3, h - 24 - bh, slot - 6, Math.max(n ? 2 : 1, bh)); c.globalAlpha = 1;
      c.fillStyle = P.ink; c.fillText(n, x + slot / 2, h - 30 - bh);
      c.fillStyle = P.mut; if (!small || i % 2 === 0) c.fillText(labels[i], x + slot / 2, h - 7);
    });
    c.strokeStyle = P.mut; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w / 2, h - 22); c.stroke(); c.setLineDash([]);
  }

  function movers(id, list, lines, color) {
    const box = $(id), key = list.map(s => s.s).join();
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      box.innerHTML = list.map(s => `<button type="button" class="mover" data-s="${esc(s.s)}"></button>`).join('') || '<p class="mut">None right now.</p>';
      for (const b of box.querySelectorAll('button')) b.innerHTML = '<span class="mut num"></span><span></span><canvas></canvas><span class="num"></span>';
    }
    list.forEach((s, i) => {
      const [n, name, cv, chg] = box.children[i].children;
      n.textContent = i + 1;
      name.innerHTML = `<b>${esc(s.s)}</b><small>${esc(s.sec)}${s.bu ? `, ${esc(s.bu.toLowerCase())}` : ''}</small>`;
      chg.className = `num ${cls(s.chg)}`;
      chg.textContent = pct(s.chg);
      D.plot(cv, [{ data: lines[s.s] || [], color }]);
    });
  }
  const sector = (x, stocks, dir) => {
    const lead = stocks.filter(s => s.sec === x.name).sort((a, b) => (b.chg - a.chg) * dir)[0];
    return `<a class="rank" href="./sectors.html#${encodeURIComponent(x.name)}"><span class="grow"><b>${esc(x.name)}</b><br><span class="mut">${x.bull} bullish, ${x.bear} bearish${lead ? `. ${dir > 0 ? 'Best' : 'Worst'}: ${esc(lead.s)} ${pct(lead.chg)}` : ''}</span></span><span class="num ${cls(x.chg)}">${pct(x.chg)}</span></a>`;
  };

  const me = D.market({
    title: 'Home',
    render(d, lines) {
      const P = D.colors(), b = d.breadth;
      $('sides').innerHTML = b.total ? `<b class="up">▲ ${b.bull} bullish</b> &nbsp; <b class="dn">▼ ${b.bear} bearish</b>` : '';
      drawDepth(d.stocks);
      movers('bull', d.stocks.filter(s => s.side > 0).sort((x, y) => y.chg - x.chg).slice(0, 5), lines, P.up);
      movers('bear', d.stocks.filter(s => s.side < 0).sort((x, y) => x.chg - y.chg).slice(0, 5), lines, P.dn);
      const n = Math.min(4, Math.floor(d.sectors.length / 2));
      $('strong').innerHTML = d.sectors.slice(0, n).map(x => sector(x, d.stocks, 1)).join('') || '<p class="mut">No data yet.</p>';
      $('weak').innerHTML = d.sectors.slice(-n || d.sectors.length).reverse().map(x => sector(x, d.stocks, -1)).join('') || '<p class="mut">No data yet.</p>';
    },
  });
  document.addEventListener('click', e => { const b = e.target.closest('.mover'); if (b) D.openStock(b.dataset.s); });

  async function indices() {
    const demo = me.demo, qs = demo ? '&demo=1' : '';
    try {
      const both = await Promise.all(['NIFTY', 'BANKNIFTY'].map(i => D.api(`/api/pulse/snapshot?index=${i}${qs}`)));
      if (demo !== me.demo) return;
      $('toPulse').href = `/pulse?demo=${demo ? 1 : 0}`;
      $('idx').innerHTML = both.map(p => {
        const s = p.bias.side, c = s === 'BULLISH' ? 'up' : s === 'BEARISH' ? 'dn' : 'mut', stale = p.status.state === 'STALLED';
        const word = stale ? 'Data stalled' : { BULLISH: '▲ Bullish', BEARISH: '▼ Bearish', NEUTRAL: 'Neutral' }[s] || 'No reading yet';
        return `<a href="./pulse.html?index=${p.index}&demo=${demo ? 1 : 0}"><span>${esc(p.name)}</span><span class="${stale ? 'warn' : c}">${word}</span><span class="big num">${p.spot ? D.inr(p.spot.ltp) : '–'}</span><span class="num ${cls(p.spot?.chg)}" style="align-self:center">${pct(p.spot?.chg)}</span></a>`;
      }).join('') + '<p class="mut">The bias is a reading of current buying and selling, not a forecast.</p>';
    } catch { /* the status line already reports a lost connection */ }
  }
  async function mine() {
    try {
      const { trades } = await D.api('/api/journal/trades'), month = D.ist(Date.now()).slice(0, 7);
      const s = window.TradeMath.journalStats(trades.filter(t => t.exit === null || (t.exitDate || t.date).startsWith(month)));
      $('mine').innerHTML = trades.length
        ? `<dl class="kpis" style="margin:0"><div><dt>Net after charges</dt><dd class="num ${cls(s.net)}">${money(s.net)}</dd></div><div><dt>Win rate</dt><dd class="num">${s.winRate === null ? '–' : `${Math.round(s.winRate)}%`}</dd></div><div><dt>Closed</dt><dd class="num">${s.closed}</dd></div><div><dt>Open</dt><dd class="num">${s.open}</dd></div></dl>`
        : '<p class="mut" style="margin-bottom:12px">Log your trades to see your profit after charges and your win rate.</p><a class="btn" href="./journal.html?new=">Log a trade</a>';
    } catch { $('mine').innerHTML = '<p class="mut">The journal could not be loaded.</p>'; }
  }
  mine();
  (async function loop() { if (!document.hidden) await indices(); setTimeout(loop, 2000); })();
  $('mode').addEventListener('click', () => { $('idx').innerHTML = ''; indices(); });
})();
