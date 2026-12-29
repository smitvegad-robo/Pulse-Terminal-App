(function(){
  'use strict';
  var BASE = '/Pulse-Terminal-App/';
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  var cache = {};
  var jsonRes = function(obj, status){
    return Promise.resolve(new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' },
    }));
  };
  var loadJson = function(file){
    if (cache[file]) return Promise.resolve(cache[file]);
    return origFetch('./demo-data/' + file).then(function(r){ return r.json(); }).then(function(d){ cache[file] = d; return d; });
  };
  var jKey = 'pulse_terminal_journal_v1';
  var aKey = 'pulse_terminal_algos_v1';
  var readLS = function(k, fb){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
  var writeLS = function(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  if (typeof window.EventSource === 'function') {
    var OrigES = window.EventSource;
    window.EventSource = function(url, init){
      try {
        var esPath = new URL(String(url), location.href).pathname;
        if (esPath.toLowerCase().indexOf(BASE.toLowerCase()) === 0) esPath = '/' + esPath.slice(BASE.length);
        if (esPath === '/api/events') {
          return {
            url: String(url), readyState: 2, withCredentials: false,
            onopen: null, onmessage: null, onerror: null,
            addEventListener: function(){}, removeEventListener: function(){},
            dispatchEvent: function(){ return false; }, close: function(){},
          };
        }
      } catch {}
      return new OrigES(url, init);
    };
  }

  if (!origFetch) return;
  window.fetch = function(input, init){
    var rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    var u;
    try { u = new URL(rawUrl, location.href); } catch { return origFetch(input, init); }
    var p = u.pathname;
    if (p.toLowerCase().indexOf(BASE.toLowerCase()) === 0) p = '/' + p.slice(BASE.length);
    if (p.indexOf('/api/') !== 0) return origFetch(input, init);
    var method = String((init && init.method) || 'GET').toUpperCase();
    var body = null;
    if (init && typeof init.body === 'string') { try { body = JSON.parse(init.body); } catch {} }

    if (p === '/api/events') return Promise.resolve(new Response('', { status: 204 }));
    if (p === '/api/state') return loadJson('state.json').then(jsonRes);
    if (p === '/api/ob/live/snapshot' || p === '/api/ob/sample/snapshot') {
      return loadJson('ob.json').then(function(d){
        var side = (u.searchParams.get('side') || 'ALL').toUpperCase();
        var sec = (u.searchParams.get('sector') || 'ALL').toUpperCase();
        var clone = JSON.parse(JSON.stringify(d));
        if (side === 'BULL' && clone.meta && clone.meta.counts) clone.meta.counts.bear = 0;
        if (side === 'BEAR' && clone.meta && clone.meta.counts) clone.meta.counts.bull = 0;
        if (Array.isArray(clone.stocks)) {
          clone.stocks = clone.stocks.filter(function(s){
            if (sec !== 'ALL' && String(s.sector || '').toUpperCase() !== sec) return false;
            if (side === 'BULL' && s.side !== 'BULL') return false;
            if (side === 'BEAR' && s.side !== 'BEAR') return false;
            return true;
          });
        }
        return jsonRes(clone);
      });
    }
    if (p === '/api/market/snapshot') return loadJson('market.json').then(jsonRes);
    if (p === '/api/market/lines') return loadJson('market-lines.json').then(jsonRes);
    if (p === '/api/pulse/snapshot') {
      var idx = (u.searchParams.get('index') || 'NIFTY').toUpperCase();
      var f = idx === 'BANKNIFTY' ? 'pulse-banknifty.json' : idx === 'SENSEX' ? 'pulse-sensex.json' : 'pulse-nifty.json';
      return loadJson(f).then(jsonRes);
    }
    if (p === '/api/options') {
      var oidx = (u.searchParams.get('index') || 'NIFTY').toUpperCase();
      var of = oidx === 'BANKNIFTY' ? 'options-banknifty.json' : oidx === 'SENSEX' ? 'options-sensex.json' : 'options-nifty.json';
      return loadJson(of).then(jsonRes);
    }
    if (p === '/api/options/account') return loadJson('account.json').then(jsonRes);
    if (p.indexOf('/api/journal/trades') === 0) {
      return loadJson('journal.json').then(function(seed){
        var list = readLS(jKey, null);
        if (!Array.isArray(list)) { list = seed.trades || []; writeLS(jKey, list); }
        if (method === 'GET') return jsonRes({ ok: true, trades: list });
        if (method === 'POST' && body) {
          var nextId = list.reduce(function(m, t){ return Math.max(m, Number(t.id) || 0); }, 0) + 1;
          var item = Object.assign({ id: nextId }, body);
          list.unshift(item); writeLS(jKey, list);
          return jsonRes({ ok: true, trade: item });
        }
        if (method === 'PUT' && body) {
          var uid = Number(p.split('/').pop());
          var idxJ = list.findIndex(function(t){ return Number(t.id) === uid; });
          if (idxJ >= 0) { list[idxJ] = Object.assign({}, list[idxJ], body, { id: uid }); writeLS(jKey, list); return jsonRes({ ok: true, trade: list[idxJ] }); }
        }
        if (method === 'DELETE') {
          var did = Number(p.split('/').pop());
          list = list.filter(function(t){ return Number(t.id) !== did; });
          writeLS(jKey, list);
          return jsonRes({ ok: true });
        }
        return jsonRes({ ok: true, trades: list });
      });
    }
    if (p === '/api/algos/meta') return loadJson('algos-meta.json').then(jsonRes);
    if (p === '/api/algos/strategies') {
      return loadJson('algos-strategies.json').then(function(seed){
        var list = readLS(aKey, null);
        if (!Array.isArray(list)) { list = seed.strategies || []; writeLS(aKey, list); }
        if (method === 'GET') return jsonRes({ ok: true, strategies: list, upstoxConnected: false });
        if (method === 'POST' && body) {
          var nid = list.reduce(function(m, s){ return Math.max(m, Number(s.id) || 0); }, 0) + 1;
          var st = Object.assign({ id: nid, paperStatus: 'STOPPED', paperRealisedPnl: 0 }, body);
          list.unshift(st); writeLS(aKey, list);
          return jsonRes({ ok: true, strategy: st });
        }
        return jsonRes({ ok: true, strategies: list });
      });
    }
    if (p.indexOf('/api/algos/strategies/') === 0) {
      var sid = Number(p.split('/').pop());
      return loadJson('algos-strategies.json').then(function(seed){
        var list = readLS(aKey, null) || seed.strategies || [];
        var found = list.find(function(s){ return Number(s.id) === sid; }) || list[0];
        if (method === 'PUT' && body && found) {
          Object.assign(found, body, { id: found.id }); writeLS(aKey, list);
          return jsonRes({ ok: true, strategy: found });
        }
        if (method === 'DELETE') {
          list = list.filter(function(s){ return Number(s.id) !== sid; }); writeLS(aKey, list);
          return jsonRes({ ok: true });
        }
        return jsonRes({ ok: true, strategy: found, lastRun: null, paper: null });
      });
    }
    if (p === '/api/algos/backtest' || p.indexOf('/api/algos/paper/') === 0 || p === '/api/algos/brief') {
      return jsonRes({ ok: false, error: 'Live backtesting and paper execution require running Pulse Terminal locally (npm start). Demo view shows simulated data.' }, 400);
    }
    if (/^\/api\/(upstox|zerodha|kotak|provider|settings|poll)/.test(p)) {
      return jsonRes({ ok: false, error: 'Static GitHub Pages build uses simulated data only. Run npm start locally to connect a broker.' }, 403);
    }
    return jsonRes({ ok: true, demo: true });
  };
})();