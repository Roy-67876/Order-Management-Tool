/* ===== 一键置顶悬浮按钮（到达页面底部才显示） ===== */
(function () {
  var BOTTOM_OFFSET = 24;

  function init() {
    var btn = document.getElementById('btnBackToTop');
    if (!btn || btn._backToTopBound) return;
    btn._backToTopBound = true;

    function update() {
      var doc = document.documentElement;
      var body = document.body;
      var scrollTop = window.pageYOffset || doc.scrollTop || body.scrollTop || 0;
      var viewport = window.innerHeight || doc.clientHeight || 0;
      var docHeight = Math.max(doc.scrollHeight, body.scrollHeight);
      var atBottom = docHeight - (scrollTop + viewport) <= BOTTOM_OFFSET;
      btn.classList.toggle('is-visible', atBottom);
    }

    btn.addEventListener('click', function () {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
