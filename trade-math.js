/* Trade arithmetic shared by the journal, the calculators and the server (no dependencies). */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TradeMath = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SEGMENTS = { EQ_INTRADAY: 'Equity intraday', EQ_DELIVERY: 'Equity delivery', FUT: 'Futures', OPT: 'Options' };

  /*
   * Upstox standard plan, NSE, from upstox.com/brokerage-charges (read 27 Dec 2026). Percentages of traded
   * value, or of premium for options. Government and exchange rates changed during 2026, so a trade is
   * charged at the rates of its own date (covers trades from 1 Oct 2024).
   */
  const RATES_AS_OF = '2026-12-27';
  const BROKERAGE = { EQ_DELIVERY: [20, null], EQ_INTRADAY: [20, 0.1], FUT: [20, 0.05], OPT: [20, null] }; // [₹ cap per order, %]
  const STAMP = { EQ_DELIVERY: 0.015, EQ_INTRADAY: 0.003, FUT: 0.002, OPT: 0.003 }; // buy side
  const DP = 20; // per scrip per day on delivery sells, plus GST
  function statutory(seg, date) {
    const d = date || '9999';
    const stt = {
      EQ_DELIVERY: [0.1, 0.1], EQ_INTRADAY: [0, 0.025],
      FUT: [0, d >= '2026-04-01' ? 0.05 : 0.02], OPT: [0, d >= '2026-04-01' ? 0.15 : 0.1],
    }[seg]; // [buy, sell]
    const late = d >= '2026-03-01';
    const txn = { EQ_DELIVERY: late ? 0.00307 : 0.00297, EQ_INTRADAY: late ? 0.00307 : 0.00297, FUT: late ? 0.00183 : 0.00173, OPT: late ? 0.03553 : 0.03503 }[seg];
    return { stt, txn };
  }

  const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;

  /** Charges on a round trip (or on one leg when the other price is missing). */
  function charges({ segment, qty, buy, sell, date }) {
    if (!SEGMENTS[segment] || !(qty > 0)) return null;
    const legs = [buy > 0 ? buy * qty : 0, sell > 0 ? sell * qty : 0];
    const { stt, txn } = statutory(segment, date);
    const [cap, pct] = BROKERAGE[segment];
    const brokerage = legs.reduce((a, v) => a + (v ? (pct ? Math.min(cap, (v * pct) / 100) : cap) : 0), 0);
    const turnover = legs[0] + legs[1];
    const exchange = (turnover * txn) / 100;
    const dp = segment === 'EQ_DELIVERY' && legs[1] ? DP : 0;
    const out = {
      brokerage: r2(brokerage),
      stt: r2((legs[0] * stt[0] + legs[1] * stt[1]) / 100),
      exchange: r2(exchange),
      gst: r2((brokerage + exchange + dp) * 0.18),
      stamp: r2((legs[0] * STAMP[segment]) / 100),
      sebi: r2(turnover / 1e6), // ₹10 per crore
      dp: r2(dp),
    };
    out.total = r2(Object.values(out).reduce((a, v) => a + v, 0));
    return out;
  }

  /** Gross, charges and net of a journal trade; nulls while it is open. */
  function tradeResult(t) {
    const dir = t.side === 'SHORT' ? -1 : 1;
    if (!(t.exit >= 0) || t.exit === null) return { open: true, gross: null, charges: null, net: null, r: null };
    const gross = r2((t.exit - t.entry) * t.qty * dir);
    const est = charges({ segment: t.segment, qty: t.qty, buy: dir > 0 ? t.entry : t.exit, sell: dir > 0 ? t.exit : t.entry, date: t.exitDate || t.date });
    const fee = t.charges ?? (est ? est.total : 0);
    const net = r2(gross - fee);
    const risk = t.stop > 0 ? (t.entry - t.stop) * dir * t.qty : 0;
    return { open: false, gross, charges: fee, estimated: t.charges === null || t.charges === undefined, net, r: risk > 0 ? r2(net / risk) : null };
  }

  /** Summary of the closed trades, after charges. */
  function journalStats(trades) {
    const closed = trades
      .map(t => ({ t, x: tradeResult(t) }))
      .filter(z => !z.x.open)
      .sort((a, b) => (a.t.exitDate || a.t.date).localeCompare(b.t.exitDate || b.t.date) || a.t.id - b.t.id);
    const wins = closed.filter(z => z.x.net > 0), losses = closed.filter(z => z.x.net < 0);
    const sum = l => l.reduce((a, z) => a + z.x.net, 0);
    let run = 0, peak = 0, drawdown = 0;
    const equity = closed.map(z => {
      run = r2(run + z.x.net);
      peak = Math.max(peak, run);
      drawdown = Math.max(drawdown, peak - run);
      return { date: z.t.exitDate || z.t.date, value: run, net: z.x.net };
    });
    const days = {}, setups = {};
    for (const z of closed) {
      const d = z.t.exitDate || z.t.date;
      days[d] = r2((days[d] || 0) + z.x.net);
      const s = (setups[z.t.setup || 'No setup'] = setups[z.t.setup || 'No setup'] || { n: 0, wins: 0, net: 0 });
      s.n++;
      if (z.x.net > 0) s.wins++;
      s.net = r2(s.net + z.x.net);
    }
    return {
      closed: closed.length, open: trades.length - closed.length,
      net: r2(sum(closed)), charges: r2(closed.reduce((a, z) => a + z.x.charges, 0)),
      winRate: closed.length ? r2((wins.length / closed.length) * 100) : null,
      avgWin: wins.length ? r2(sum(wins) / wins.length) : null,
      avgLoss: losses.length ? r2(sum(losses) / losses.length) : null,
      profitFactor: losses.length ? r2(sum(wins) / -sum(losses)) : null,
      drawdown: r2(drawdown), equity, days, setups,
    };
  }

  /** Position size from what you are willing to lose; whole lots only. */
  function positionSize({ capital, riskPct, entry, stop, target, lot }) {
    const perUnit = Math.abs(entry - stop);
    if (!(capital > 0) || !(riskPct > 0) || !(entry > 0) || !(stop > 0) || !perUnit) return null;
    const step = lot > 0 ? Math.floor(lot) || 1 : 1;
    const budget = (capital * riskPct) / 100;
    const qty = Math.floor(budget / perUnit / step + 1e-9) * step;
    const long = entry > stop;
    const wrongWay = target > 0 && (long ? target <= entry : target >= entry);
    const rr = target > 0 && !wrongWay ? Math.abs(target - entry) / perUnit : null;
    return {
      long, budget: r2(budget), qty, lots: qty / step, loss: r2(qty * perUnit), value: r2(qty * entry), oneLotLoss: r2(step * perUnit),
      wrongWay, rr: rr === null ? null : r2(rr), profit: rr === null ? null : r2(qty * Math.abs(target - entry)), breakEvenWinRate: rr === null ? null : r2(100 / (1 + rr)),
    };
  }

  function averagePrice(rows) {
    const use = rows.filter(r => r.qty > 0 && r.price > 0);
    const qty = use.reduce((a, r) => a + r.qty, 0), cost = use.reduce((a, r) => a + r.qty * r.price, 0);
    return qty ? { qty, cost: r2(cost), average: r2(cost / qty) } : null;
  }

  /** Monthly instalments paid at the start of each month at a steady yearly return. */
  function sip({ monthly, yearlyPct, years }) {
    const n = Math.round(years * 12), i = Math.pow(1 + yearlyPct / 100, 1 / 12) - 1;
    if (!(monthly > 0) || !(n > 0) || !(yearlyPct >= 0)) return null;
    const value = i ? monthly * ((Math.pow(1 + i, n) - 1) / i) * (1 + i) : monthly * n;
    return { invested: r2(monthly * n), value: r2(value), gain: r2(value - monthly * n) };
  }

  return { SEGMENTS, RATES_AS_OF, charges, tradeResult, journalStats, positionSize, averagePrice, sip };
});
