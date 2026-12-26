/* 订单管理工作台：明暗主题切换（圆心扩散 + 图标旋转） */
(function () {
  'use strict';

  var THEME_KEY = 'ali_order_workbench_theme';
  var root = document.documentElement;
  var body = document.body;
  var btn = document.getElementById('btnTheme');
  var darkLayer;
  var lightLayer;
  var animating = false;

  function ensureLayers() {
    if (darkLayer) return;
    darkLayer = document.createElement('div');
    darkLayer.className = 'theme-layer dark';
    darkLayer.setAttribute('aria-hidden', 'true');
    lightLayer = document.createElement('div');
    lightLayer.className = 'theme-layer light';
    lightLayer.setAttribute('aria-hidden', 'true');
    body.insertBefore(darkLayer, body.firstChild);
    body.insertBefore(lightLayer, darkLayer.nextSibling);
  }

  function setTheme(theme, animate, origin) {
    var next = theme === 'dark' ? 'dark' : 'light';
    var wasDark = root.getAttribute('data-theme') !== 'light';
    var isLight = next === 'light';
    var x = origin ? origin.x : window.innerWidth / 2;
    var y = origin ? origin.y : window.innerHeight / 2;
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    root.setAttribute('data-theme', next);
    body.classList.toggle('light-theme', isLight);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    if (!lightLayer) return;
    if (!animate || reduceMotion || wasDark === isLight) {
      lightLayer.style.transition = 'none';
      lightLayer.style.clipPath = 'circle(' + (isLight ? radius : 0) + 'px at ' + x + 'px ' + y + 'px)';
      return;
    }
    if (animating) return;
    animating = true;
    lightLayer.style.transition = 'none';
    lightLayer.style.clipPath = 'circle(' + (isLight ? 0 : radius) + 'px at ' + x + 'px ' + y + 'px)';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        lightLayer.style.transition = 'clip-path .55s cubic-bezier(.4,0,.2,1)';
        lightLayer.style.clipPath = 'circle(' + (isLight ? radius : 0) + 'px at ' + x + 'px ' + y + 'px)';
        window.setTimeout(function () { animating = false; }, 560);
      });
    });
  }

  function init() {
    if (!btn) return;
    ensureLayers();
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    setTheme(saved === 'dark' ? 'dark' : 'light', false);
    btn.addEventListener('click', function () {
      var rect = btn.getBoundingClientRect();
      var x = rect.left + rect.width / 2;
      var y = rect.top + rect.height / 2;
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      /* 整页快照圆形揭示：面板、表格、文字等所有配色一起扩散切换 */
      if (document.startViewTransition && !reduceMotion) {
        if (animating) return;
        animating = true;
        var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        root.style.setProperty('--theme-x', x + 'px');
        root.style.setProperty('--theme-y', y + 'px');
        root.style.setProperty('--theme-radius', radius + 'px');
        var transition = document.startViewTransition(function () {
          setTheme(next, false, { x: x, y: y });
        });
        transition.finished.finally(function () { animating = false; });
        return;
      }
      setTheme(next, true, { x: x, y: y });
    });
  }

  window.OrderTheme = { init: init };
})();
