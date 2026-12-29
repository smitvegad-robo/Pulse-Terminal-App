(function () {
  'use strict';
  const D = window.Desk, { $, esc, pct, cls } = D;
  let jumped = false;

  function go(name, quick) {
    for (const p of $('secs').children) p.classList.toggle('hit', p.dataset.n === name);
    const el = [...$('secs').children].find(p => p.dataset.n === name);
    el?.scrollIntoView({ behavior: quick || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  D.market({
    title: 'Sectors',
    render(d, lines) {
      const P = D.colors(), box = $('secs'), key = d.sectors.map(s => s.name).join('|');
      const strip = $('strip');
      if (strip.dataset.k !== key) {
        strip.dataset.k = key;
        strip.innerHTML = d.sectors.map(s => `<button type="button" class="heat" data-n="${esc(s.name)}"><span>${esc(s.name)}</span><span class="num"></span></button>`).join('');
      }
      // cards follow the ranking at the top of the page; once you scroll down their order holds still
      const have = new Map([...box.children].filter(p => p.dataset.n).map(p => [p.dataset.n, p]));
      const hold = scrollY > 120 && have.size === d.sectors.length && d.sectors.every(s => have.has(s.name));
      if (!hold && box.dataset.k !== key) {
        box.dataset.k = key;
        box.replaceChildren(...d.sectors.map(s => {
          const old = have.get(s.name);
          if (old) return old;
          const p = document.createElement('section');
          p.className = 'panel'; p.dataset.n = s.name;
          p.innerHTML = `<div class="head" style="margin-bottom:6px"><div><h2>${esc(s.name)}</h2><span class="mut"></span></div><b class="num" style="font-size:18px"></b></div><div></div><canvas role="img" aria-label="${esc(s.name)} through the day"></canvas><div class="tiles"></div>`;
          have.set(s.name, p);
          return p;
        }));
      }
      d.sectors.forEach((s, i) => {
        const t = strip.children[i];
        t.style.cssText = D.heat(s.chg);
        t.lastChild.textContent = pct(s.chg);
        const p = have.get(s.name), [head, bar, cv, tiles] = p.children;
        head.querySelector('.mut').textContent = `${s.n} stocks, ${s.bull} bullish, ${s.bear} bearish`;
        const v = head.querySelector('b'); v.className = `num ${cls(s.chg)}`; v.textContent = pct(s.chg);
        bar.innerHTML = D.share(s);
        const list = d.stocks.filter(x => x.sec === s.name).sort((a, b) => b.chg - a.chg);
        const order = list.map(x => x.s).join();
        const same = tiles.dataset.set === list.map(x => x.s).sort().join();
        if (tiles.dataset.k !== order && !(hold && same)) { tiles.dataset.set = list.map(x => x.s).sort().join(); tiles.dataset.k = order; tiles.innerHTML = list.map(x => `<button type="button" class="heat" data-s="${esc(x.s)}" title="${esc(x.n)}"><span>${esc(x.s)}</span><span class="num"></span></button>`).join(''); }
        const byName = new Map(list.map(x => [x.s, x]));
        for (const el of tiles.children) { const x = byName.get(el.dataset.s); el.style.cssText = D.heat(x.chg); el.lastChild.textContent = pct(x.chg); }
        const all = list.map(x => lines[x.s]).filter(Boolean), len = Math.max(0, ...all.map(l => l.length));
        const avg = Array.from({ length: len }, (_, k) => { const vs = all.map(l => l[k]).filter(D.ok); return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null; });
        const color = s.chg >= 0 ? P.up : P.dn;
        D.plot(cv, [...all.map(l => ({ data: l, color, alpha: 0.25, width: 1 })), { data: avg, color, width: 2.4 }]);
      });
      if (!jumped && d.sectors.length) { jumped = true; if (location.hash) go(decodeURIComponent(location.hash.slice(1)), true); }
      if (!d.sectors.length) box.innerHTML = '<p class="mut">No stock data yet.</p>';
    },
  });
  $('strip').onclick = e => { const b = e.target.closest('button'); if (b) { history.replaceState(null, '', `#${encodeURIComponent(b.dataset.n)}`); go(b.dataset.n); } };
  $('secs').onclick = e => { const b = e.target.closest('.heat'); if (b) D.openStock(b.dataset.s); };
})();
