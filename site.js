(function () {
  var root = document.documentElement;
  var pageCache = new Map();
  var MOON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var SUN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

  function updateThemeButton() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    btn.innerHTML = dark ? SUN : MOON;
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('title', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function initThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    updateThemeButton();
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      updateThemeButton();
    });
  }

  /* Lightbox */
  var lbOverlay, lbImg;
  function ensureLightbox() {
    if (lbOverlay) return;
    lbOverlay = document.createElement('div');
    lbOverlay.className = 'lightbox';
    lbOverlay.setAttribute('role', 'dialog');
    lbOverlay.setAttribute('aria-modal', 'true');
    lbOverlay.setAttribute('aria-label', 'Enlarged figure');
    lbOverlay.innerHTML = '<button class="lightbox-close" type="button" aria-label="Close">&times;</button><img alt="">';
    document.body.appendChild(lbOverlay);
    lbImg = lbOverlay.querySelector('img');
    var closeBtn = lbOverlay.querySelector('.lightbox-close');
    function close() {
      lbOverlay.classList.remove('open');
      lbImg.removeAttribute('src');
    }
    closeBtn.addEventListener('click', close);
    lbOverlay.addEventListener('click', function (e) { if (e.target === lbOverlay) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lbOverlay.classList.contains('open')) close();
    });
  }

  function bindLightbox() {
    var imgs = document.querySelectorAll('.work-figure img');
    if (!imgs.length) return;
    ensureLightbox();
    imgs.forEach(function (img) {
      if (img.dataset.lbBound) return;
      img.dataset.lbBound = '1';
      img.setAttribute('title', 'Click to enlarge');
      img.addEventListener('click', function () {
        lbImg.src = img.currentSrc || img.src;
        lbImg.alt = img.alt || '';
        lbOverlay.classList.add('open');
      });
    });
  }

  /* Instant client-side navigation with hover prefetch (HTTP/HTTPS only) */
  function isInternalPageLink(a) {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return false;
    var href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:')) return false;
    if (a.origin !== location.origin) return false;
    return a.pathname === '/' || a.pathname.endsWith('.html');
  }

  function normalizePath(pathname) {
    return pathname === '/' ? '/index.html' : pathname;
  }

  function fetchPage(url) {
    var key = normalizePath(new URL(url, location.href).pathname);
    if (pageCache.has(key)) return pageCache.get(key);
    var p = fetch(url, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var main = doc.getElementById('page-main');
        if (!main) throw new Error('missing #page-main');
        return { title: doc.title, html: main.innerHTML };
      })
      .catch(function () { pageCache.delete(key); return null; });
    pageCache.set(key, p);
    return p;
  }

  function updateNavActive(pathname) {
    var current = normalizePath(pathname).split('/').pop() || 'index.html';
    document.querySelectorAll('.site-nav a').forEach(function (link) {
      var target = (link.getAttribute('href') || '').split('/').pop() || 'index.html';
      var isActive = target === current;
      link.classList.toggle('active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function navigateTo(url, push) {
    fetchPage(url).then(function (data) {
      if (!data) { location.href = url; return; }
      var main = document.getElementById('page-main');
      if (!main) { location.href = url; return; }
      main.innerHTML = data.html;
      document.title = data.title;
      var parsed = new URL(url, location.href);
      if (push) history.pushState({}, '', parsed.pathname + parsed.hash);
      updateNavActive(parsed.pathname);
      bindLightbox();
      if (parsed.hash) {
        var el = document.querySelector(parsed.hash);
        if (el) el.scrollIntoView();
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    });
  }

  function initFastNav() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    // Seed current page into cache
    var initialMain = document.getElementById('page-main');
    if (initialMain) {
      pageCache.set(normalizePath(location.pathname), Promise.resolve({
        title: document.title,
        html: initialMain.innerHTML
      }));
    }

    document.addEventListener('pointerover', function (e) {
      var a = e.target.closest('a');
      if (isInternalPageLink(a)) fetchPage(a.href);
    }, { passive: true });

    document.addEventListener('focusin', function (e) {
      var a = e.target.closest('a');
      if (isInternalPageLink(a)) fetchPage(a.href);
    });

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      var a = e.target.closest('a');
      if (!isInternalPageLink(a)) return;
      if (normalizePath(a.pathname) === normalizePath(location.pathname) && !a.hash) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      e.preventDefault();
      navigateTo(a.href, true);
    });

    window.addEventListener('popstate', function () {
      navigateTo(location.href, false);
    });
  }

  initThemeToggle();
  bindLightbox();
  initFastNav();
})();
