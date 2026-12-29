(function () {
  var mqLight = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function systemTheme() {
    if (mqLight && mqLight.matches) return 'light';
    if (mqDark && mqDark.matches) return 'dark';
    return 'dark';
  }

  function readExplicitCookie() {
    var match = document.cookie.match(/(?:^|;\s*)ob_theme=(light|dark)(?:;|$)/);
    return match ? match[1] : null;
  }

  function applyTheme(theme, explicitCookie) {
    var t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    if (document.documentElement.style) document.documentElement.style.colorScheme = t;
    var meta = document.querySelector && document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = explicitCookie || 'light dark';
    document.querySelectorAll('#obSideRail .rt-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-theme-set') === t;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function updateThemePreference(theme) {
    var next = theme === 'light' ? 'light' : 'dark';
    var current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    if (next === current) return;
    var sys = systemTheme();
    if (next !== sys) {
      document.cookie = 'ob_theme=' + next + '; path=/; max-age=31536000; SameSite=Lax';
      applyTheme(next, next);
    } else {
      document.cookie = 'ob_theme=; path=/; max-age=0; SameSite=Lax';
      applyTheme(next, null);
    }
  }

  // First default follows the browser preference; cookie only exists when explicitly modified
  var initialOverride = readExplicitCookie();
  applyTheme(initialOverride || systemTheme(), initialOverride);

  var onSystemChange = function () {
    if (!readExplicitCookie()) applyTheme(systemTheme(), null);
  };
  [mqDark, mqLight].forEach(function (mq) {
    if (!mq) return;
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  });

  function mountNavRail() {
    if (!document.body || !document.body.classList.contains('has-ob-rail')) return;
    if (document.getElementById('obSideRail')) return;

    // Never auto-expand on navigation; only toggle when #obRailToggle is clicked
    try {
      localStorage.removeItem('ob_rail_expanded');
    } catch (_e) {
      // Ignore storage errors
    }

    const path = (location.pathname.replace(/\/+$/, '') || '/').toLowerCase();
    const isOrderBlock = path === '/' || path === '/app' || path === '/app/orderblock';
    const isPulse = path === '/pulse' || path === '/app/pulse';
    const isSettings = path === '/settings' || path === '/app/settings';

    const curTheme =
      document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

    const aside = document.createElement('aside');
    aside.className = 'ob-side-rail';
    aside.id = 'obSideRail';
    aside.setAttribute('aria-label', 'Primary Navigation');
    aside.innerHTML =
      '<div class="rail-top">' +
        '<a href="/app/orderblock" class="rail-logo" title="Order Block">' +
          '<span class="logo-bars" aria-hidden="true">' +
            '<i class="b1"></i>' +
            '<i class="b2"></i>' +
            '<i class="b3"></i>' +
          '</span>' +
          '<span class="rail-lbl rail-brand-lbl">Terminal</span>' +
        '</a>' +
        '<button type="button" class="rail-collapse" id="obRailToggle" title="Expand / Collapse sidebar" aria-label="Toggle sidebar">»</button>' +
        '<div class="rail-divider"></div>' +
        '<a href="/home" class="rail-item' + (path === '/home' || path === '/app/home' ? ' active' : '') + '" title="Market overview (/home)" data-tip="Home"' + (path === '/home' || path === '/app/home' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">⌂</span>' +
          '<span class="rail-lbl">Home</span>' +
        '</a>' +
        '<a href="/app/orderblock" class="rail-item' + (isOrderBlock ? ' active' : '') + '" title="Order Block Terminal (/app/orderblock)" data-tip="Order Block"' + (isOrderBlock ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">⟁</span>' +
          '<span class="rail-lbl">Order Block</span>' +
        '</a>' +
        '<a href="/pulse" class="rail-item' + (isPulse ? ' active' : '') + '" title="Index &amp; Sector Pulse (/pulse)" data-tip="Index Pulse"' + (isPulse ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">∿</span>' +
          '<span class="rail-lbl">Index Pulse</span>' +
        '</a>' +
        '<a href="/sectors" class="rail-item' + (path === '/sectors' || path === '/app/sectors' ? ' active' : '') + '" title="Every sector and its stocks (/sectors)" data-tip="Sectors"' + (path === '/sectors' || path === '/app/sectors' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">▦</span>' +
          '<span class="rail-lbl">Sectors</span>' +
        '</a>' +
        '<a href="/options" class="rail-item' + (path === '/options' || path === '/app/options' ? ' active' : '') + '" title="Option market and Ask Claude (/options)" data-tip="Options"' + (path === '/options' || path === '/app/options' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">◎</span>' +
          '<span class="rail-lbl">Options</span>' +
        '</a>' +
        '<a href="/algos" class="rail-item' + (path === '/algos' || path === '/app/algos' ? ' active' : '') + '" title="Algo Lab: build, backtest &amp; paper trade (/algos)" data-tip="Algo Lab"' + (path === '/algos' || path === '/app/algos' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">⌘</span>' +
          '<span class="rail-lbl">Algo Lab</span>' +
        '</a>' +
        '<a href="/journal" class="rail-item' + (path === '/journal' || path === '/app/journal' ? ' active' : '') + '" title="Trading Journal (/journal)" data-tip="Journal"' + (path === '/journal' || path === '/app/journal' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">✎</span>' +
          '<span class="rail-lbl">Journal</span>' +
        '</a>' +
        '<a href="/calculators" class="rail-item' + (path === '/calculators' || path === '/app/calculators' ? ' active' : '') + '" title="Position size, charges, averaging, SIP (/calculators)" data-tip="Calculators"' + (path === '/calculators' || path === '/app/calculators' ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic">±</span>' +
          '<span class="rail-lbl">Calculators</span>' +
        '</a>' +
      '</div>' +
      '<div class="rail-bottom">' +
        '<button type="button" class="rail-item rail-install-btn" id="obInstallBtn" title="Install Pulse Terminal" data-tip="Install App" hidden>' +
          '<span class="rail-ic" aria-hidden="true">↓</span>' +
          '<span class="rail-lbl">Install App</span>' +
        '</button>' +
        '<div class="rail-live" title="Live 218 NSE F&amp;O Feed" data-tip="Live 218 F&O">' +
          '<span class="rail-live-dot"></span>' +
          '<span class="rail-lbl">218 Live</span>' +
        '</div>' +
        '<div class="rail-theme-pill" role="group" aria-label="Theme toggle">' +
          '<button type="button" class="rt-btn' + (curTheme === 'light' ? ' on' : '') + '" data-theme-set="light" title="Light theme" aria-label="Light theme">☀</button>' +
          '<button type="button" class="rt-btn' + (curTheme === 'dark' ? ' on' : '') + '" data-theme-set="dark" title="Dark theme" aria-label="Dark theme">☾</button>' +
        '</div>' +
        '<a href="/app/settings" class="rail-item' + (isSettings ? ' active' : '') + '" id="obSettingsBtn" title="Settings · Upstox API &amp; Rules (/app/settings)" data-tip="Settings"' + (isSettings ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-ic" aria-hidden="true">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
              '<circle cx="12" cy="12" r="3"></circle>' +
              '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
            '</svg>' +
          '</span>' +
          '<span class="rail-lbl">Settings</span>' +
        '</a>' +
      '</div>';

    document.body.insertBefore(aside, document.body.firstChild);

    const syncRailWidthVar = function () {
      document.documentElement.style.setProperty('--rail-w', aside.offsetWidth + 'px');
    };
    syncRailWidthVar();

    const toggleBtn = document.getElementById('obRailToggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        const exp = document.body.classList.toggle('rail-expanded');
        toggleBtn.textContent = exp ? '«' : '»';
        requestAnimationFrame(syncRailWidthVar);
      });
    }

    aside.querySelectorAll('.rt-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const next = btn.getAttribute('data-theme-set') || 'dark';
        updateThemePreference(next);
      });
    });

    if (window.PulsePWA && window.PulsePWA.bindInstallUI) {
      window.PulsePWA.bindInstallUI();
    }
  }

  // ==================== PWA MANIFEST, SW, INSTALL & OFFLINE ====================
  (function initPWA() {
    var head = document.head;
    if (head) {
      var ensureMeta = function (name, content) {
        if (!head.querySelector('meta[name="' + name + '"]')) {
          var m = document.createElement('meta');
          m.name = name;
          m.content = content;
          head.appendChild(m);
        }
      };
      var ensureLink = function (rel, href, extra) {
        if (!head.querySelector('link[rel="' + rel + '"]')) {
          var l = document.createElement('link');
          l.rel = rel;
          l.href = href;
          if (extra) Object.keys(extra).forEach(function (k) { l.setAttribute(k, extra[k]); });
          head.appendChild(l);
        }
      };
      var vp = head.querySelector('meta[name="viewport"]');
      if (vp && vp.content.indexOf('viewport-fit') === -1) {
        vp.content += ', viewport-fit=cover';
      }
      var assetPrefix = (typeof location !== 'undefined' && location.pathname && location.pathname.indexOf('/pulse-terminal/') === 0) ? '/pulse-terminal/' : '/';
      ensureMeta('theme-color', '#0b0f19');
      ensureMeta('mobile-web-app-capable', 'yes');
      ensureMeta('apple-mobile-web-app-capable', 'yes');
      ensureMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');
      ensureMeta('apple-mobile-web-app-title', 'Pulse Terminal');
      ensureLink('manifest', assetPrefix + 'manifest.webmanifest');
      ensureLink('apple-touch-icon', assetPrefix + 'apple-touch-icon.png');
      ensureLink('icon', assetPrefix + 'icon.svg', { type: 'image/svg+xml' });

      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') && window.addEventListener) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register(assetPrefix + 'sw.js').catch(function () {});
        });
      }
    }

    var nav = typeof navigator !== 'undefined' ? navigator : (window.navigator || {});
    var deferredPrompt = null;
    var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || nav.standalone === true;
    var ua = String(nav.userAgent || '').toLowerCase();
    var isIOS = /iphone|ipad|ipod/.test(ua) && !window.MSStream;

    function showToast(msg) {
      if (!document.body || !document.createElement) return;
      var prev = document.getElementById('pwaToast');
      if (prev) prev.remove();
      var box = document.createElement('div');
      box.id = 'pwaToast';
      box.className = 'pwa-toast';
      box.setAttribute('role', 'status');
      var span = document.createElement('span');
      span.textContent = msg;
      var close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss');
      close.textContent = '×';
      close.onclick = function () { box.remove(); };
      box.appendChild(span);
      box.appendChild(close);
      document.body.appendChild(box);
      setTimeout(function () { if (box.parentNode) box.remove(); }, 6000);
    }

    function updateButtons() {
      if (!document.querySelectorAll) return;
      var canShow = !isStandalone && (Boolean(deferredPrompt) || isIOS);
      document.querySelectorAll('#obInstallBtn, [data-pwa-install]').forEach(function (el) {
        el.hidden = !canShow;
      });
    }

    async function triggerInstall() {
      if (isStandalone) return false;
      if (deferredPrompt) {
        try {
          deferredPrompt.prompt();
          var choice = await deferredPrompt.userChoice;
          deferredPrompt = null;
          if (choice && choice.outcome === 'accepted') {
            isStandalone = true;
          }
          updateButtons();
          return true;
        } catch (_err) {
          deferredPrompt = null;
          updateButtons();
        }
      }
      if (isIOS) {
        showToast('Tap Share → Add to Home Screen');
        return false;
      }
      showToast('Use your browser menu to install Pulse Terminal.');
      return false;
    }

    function bindInstallUI() {
      if (!document.querySelectorAll) return;
      document.querySelectorAll('#obInstallBtn, [data-pwa-install]').forEach(function (el) {
        if (el.dataset && el.dataset.pwaBound) return;
        if (el.dataset) el.dataset.pwaBound = '1';
        if (el.addEventListener) el.addEventListener('click', triggerInstall);
      });
      updateButtons();
    }

    if (window.addEventListener) {
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
        updateButtons();
      });
      window.addEventListener('appinstalled', function () {
        isStandalone = true;
        deferredPrompt = null;
        updateButtons();
      });
    }

    function syncOnline() {
      if (!document.body || !document.getElementById || nav.onLine === undefined) return;
      var bar = document.getElementById('pwaOfflineBar');
      if (nav.onLine) {
        if (bar) bar.remove();
      } else if (!bar && document.createElement) {
        bar = document.createElement('div');
        bar.id = 'pwaOfflineBar';
        bar.className = 'pwa-offline-bar';
        bar.setAttribute('role', 'status');
        bar.textContent = 'Offline — cached UI active';
        document.body.appendChild(bar);
      }
    }
    if (window.addEventListener) {
      window.addEventListener('online', syncOnline);
      window.addEventListener('offline', syncOnline);
    }

    window.PulsePWA = {
      install: triggerInstall,
      bindInstallUI: bindInstallUI,
      canInstall: function () { return !isStandalone && (Boolean(deferredPrompt) || isIOS); },
      isStandalone: function () { return isStandalone; },
      isIOS: function () { return isIOS; },
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { bindInstallUI(); syncOnline(); });
    } else {
      bindInstallUI();
      syncOnline();
    }
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountNavRail);
  } else {
    mountNavRail();
  }
})();
