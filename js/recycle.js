/**
 * 回收站页 - 展示已删除订单（最近 100 条），分页每页 10 条
 */
(function () {
  'use strict';

  var Data = window.OrderData;
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    btnTheme: $('btnTheme'),
    btnClearTrash: $('btnClearTrash'),
    btnConfirmClear: $('btnConfirmClear'),
    restoreModal: $('restoreModal'),
    restoreOrderNo: $('restoreOrderNo'),
    btnConfirmRestore: $('btnConfirmRestore'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    btnResetFilter: $('btnResetFilter'),
    noticeBar: $('noticeBar'),
    noticeText: $('noticeText'),
    btnNoticeClose: $('btnNoticeClose'),
    resultCount: $('resultCount'),
    trashTable: $('trashTable'),
    trashTableBody: $('trashTableBody'),
    emptyState: $('emptyState'),
    pagination: $('pagination'),
    pageInfo: $('pageInfo'),
    pageSize: $('pageSize'),
    pageNum: $('pageNum'),
    btnPrev: $('btnPrev'),
    btnNext: $('btnNext'),
    clearModal: $('clearModal')
  };

  var state = { keyword: '', page: 1, pageSize: 10, pendingRestoreId: null };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(v) {
    var n = Number(v);
    if (isNaN(n)) n = 0;
    return '$' + n.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function openModal(id) { $(id).hidden = false; }
  function closeModal(id) { $(id).hidden = true; }

  var noticeTimer = null;
  function showNotice(message, type) {
    els.noticeText.textContent = message;
    els.noticeBar.className = 'notice-bar' + (type ? ' ' + type : '');
    els.noticeBar.hidden = false;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { els.noticeBar.hidden = true; }, 6000);
  }
  function hideNotice() {
    if (noticeTimer) clearTimeout(noticeTimer);
    els.noticeBar.hidden = true;
  }

  function getFiltered() {
    var kw = state.keyword.trim().toLowerCase();
    return Data.loadTrash().filter(function (r) {
      if (!kw) return true;
      var o = r.order || {};
      var fields = [r.deletedTime, o.orderNo, o.orderDate, o.customerLevel, o.buyerName, o.country, o.status, String(o.amount)];
      (o.products || []).forEach(function (p) {
        fields.push(p.productName, p.model, p.productId);
      });
      return fields.some(function (f) { return String(f || '').toLowerCase().indexOf(kw) !== -1; });
    });
  }

  function render() {
    var list = getFiltered();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.pageSize;
    var pageItems = list.slice(start, start + state.pageSize);

    els.resultCount.textContent = list.length + ' 条';
    els.trashTableBody.innerHTML = pageItems.map(function (r) {
      var o = r.order || {};
      var level = escapeHtml(o.customerLevel || '');
      var status = escapeHtml(o.status || '');
      var details = (o.products || []).map(function (p) {
        return '<div class="product-detail-item">' +
          '<div class="product-detail-line">' +
            '<span class="product-name">' + escapeHtml(p.productName) + '</span>' +
          '</div>' +
          '<div class="cell-sub">型号：' + escapeHtml(p.model) + ' · ID：' + escapeHtml(p.productId) + '</div>' +
        '</div>';
      }).join('');
      return '<tr>' +
        '<td data-label="删除时间"><span class="mono">' + escapeHtml(r.deletedTime) + '</span></td>' +
        '<td data-label="订单号"><span class="order-no">' + escapeHtml(o.orderNo) + '</span></td>' +
        '<td data-label="订单日期"><span class="mono">' + escapeHtml(o.orderDate || '') + '</span></td>' +
        '<td data-label="客户等级"><span class="level-badge level-' + level + '">' + level + '</span></td>' +
        '<td data-label="买家名字"><div class="buyer-name">' + escapeHtml(o.buyerName) + '</div></td>' +
        '<td data-label="国家/地区">' + escapeHtml(o.country) + '</td>' +
        '<td data-label="产品明细"><div class="product-details">' + details + '</div></td>' +
        '<td data-label="订单金额"><span class="amount">' + formatMoney(o.amount) + '</span></td>' +
        '<td data-label="订单状态"><span class="status-badge status-' + status + '">' + status + '</span></td>' +
        '<td data-label="操作" class="col-actions-cell"><div class="row-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="restore" data-id="' + escapeHtml(r.id) + '">恢复</button>' +
        '</div></td>' +
        '</tr>';
    }).join('');

    els.emptyState.hidden = pageItems.length > 0;
    els.pagination.hidden = pageItems.length === 0;
    els.pageInfo.textContent = '显示第 ' + (start + 1) + ' - ' + (start + pageItems.length) + ' 条，共 ' + list.length + ' 条';
    els.pageNum.textContent = state.page + ' / ' + totalPages;
    els.btnPrev.disabled = state.page <= 1;
    els.btnNext.disabled = state.page >= totalPages;
    els.btnClearTrash.hidden = Data.loadTrash().length === 0;
  }

  function bindEvents() {
    els.searchInput.addEventListener('input', function () {
      state.keyword = els.searchInput.value;
      state.page = 1;
      els.btnClearSearch.hidden = !state.keyword;
      render();
    });
    els.btnClearSearch.addEventListener('click', function () {
      els.searchInput.value = '';
      state.keyword = '';
      state.page = 1;
      els.btnClearSearch.hidden = true;
      render();
      els.searchInput.focus();
    });
    els.btnResetFilter.addEventListener('click', function () {
      els.searchInput.value = '';
      state.keyword = '';
      state.page = 1;
      els.btnClearSearch.hidden = true;
      render();
    });
    els.pageSize.addEventListener('change', function () {
      state.pageSize = Number(els.pageSize.value);
      state.page = 1;
      render();
    });
    els.btnPrev.addEventListener('click', function () {
      if (state.page > 1) { state.page--; render(); }
    });
    els.btnNext.addEventListener('click', function () {
      state.page++;
      render();
    });
    els.btnClearTrash.addEventListener('click', function () { openModal('clearModal'); });
    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-close');
        closeModal(target);
        if (target === 'restoreModal') state.pendingRestoreId = null;
      });
    });
    els.btnConfirmClear.addEventListener('click', function () {
      Data.clearTrash();
      state.page = 1;
      closeModal('clearModal');
      hideNotice();
      render();
    });
    els.btnNoticeClose.addEventListener('click', hideNotice);
    els.trashTable.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action="restore"]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var entry = Data.loadTrash().find(function (r) { return String(r.id) === String(id); });
      if (!entry || !entry.order) {
        showNotice('恢复失败：该订单记录不存在或数据无效', 'error');
        return;
      }
      state.pendingRestoreId = id;
      els.restoreOrderNo.textContent = entry.order.orderNo || '';
      openModal('restoreModal');
    });
    els.btnConfirmRestore.addEventListener('click', function () {
      var id = state.pendingRestoreId;
      state.pendingRestoreId = null;
      closeModal('restoreModal');
      if (!id) return;
      var res = Data.restoreTrash(id);
      if (res && res.ok) {
        showNotice('订单 ' + res.order.orderNo + ' 已恢复到订单列表', 'success');
      } else if (res && res.reason === 'duplicate') {
        showNotice('恢复失败：订单号 ' + res.orderNo + ' 已存在于订单列表', 'error');
      } else {
        showNotice('恢复失败：该订单记录不存在或数据无效', 'error');
      }
      render();
    });
  }

  /* ---------- 初始化 ---------- */
  window.OrderTheme.init();
  bindEvents();
  render();
})();
