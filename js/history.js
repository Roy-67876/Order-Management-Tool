/**
 * 操作历史记录页 - 展示最近 100 次新增/删除/修改操作
 */
(function () {
  'use strict';

  var Data = window.OrderData;
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    btnTheme: $('btnTheme'),
    btnImportHistory: $('btnImportHistory'),
    importHistoryFile: $('importHistoryFile'),
    btnExportHistory: $('btnExportHistory'),
    btnSampleHistory: $('btnSampleHistory'),
    btnConfirmSample: $('btnConfirmSample'),
    sampleModal: $('sampleModal'),
    btnClearHistory: $('btnClearHistory'),
    noticeBar: $('noticeBar'),
    noticeText: $('noticeText'),
    btnNoticeClose: $('btnNoticeClose'),
    btnConfirmClear: $('btnConfirmClear'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    filterAction: $('filterAction'),
    btnResetFilter: $('btnResetFilter'),
    resultCount: $('resultCount'),
    historyTableBody: $('historyTableBody'),
    emptyState: $('emptyState'),
    pagination: $('pagination'),
    pageInfo: $('pageInfo'),
    pageSize: $('pageSize'),
    pageNum: $('pageNum'),
    btnPrev: $('btnPrev'),
    btnNext: $('btnNext'),
    clearModal: $('clearModal')
  };

  var state = { keyword: '', action: '', page: 1, pageSize: 25 };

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

  function handleImportHistoryFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(reader.result);
      } catch (e) {
        showNotice('导入失败：文件不是有效的 JSON 格式', 'error');
        return;
      }
      var rawList = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.history) ? parsed.history : null);
      if (!rawList) {
        showNotice('导入失败：JSON 内容需为操作历史数组（或含 history 数组的对象）', 'error');
        return;
      }
      var result = Data.importHistory(rawList);
      if (result.added === 0 && result.skipped === 0) {
        showNotice('导入失败：未找到有效且新的历史记录，请检查 JSON 格式', 'error');
        return;
      }
      state.page = 1;
      render();
      showNotice('已导入 ' + result.added + ' 条记录' +
        (result.skipped ? '，跳过重复 ' + result.skipped + ' 条' : '') +
        (result.invalid ? '，忽略无效 ' + result.invalid + ' 条' : '') +
        '（当前共 ' + result.total + ' 条）', 'success');
    };
    reader.onerror = function () { showNotice('导入失败：读取文件出错', 'error'); };
    reader.readAsText(file, 'utf-8');
  }

  function getFiltered() {
    var kw = state.keyword.trim().toLowerCase();
    return Data.loadHistory().filter(function (r) {
      if (state.action && r.action !== state.action) return false;
      if (!kw) return true;
      var fields = [r.action, r.orderNo, r.buyerName, r.country, r.time, r.customerLevel, r.status, r.productNames, r.detail];
      return fields.some(function (f) { return String(f || '').toLowerCase().indexOf(kw) !== -1; });
    });
  }

  var ACTION_CLASS = { '新增': 'add', '修改': 'edit', '删除': 'delete', '恢复': 'restore' };

  function render() {
    var list = getFiltered();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.pageSize;
    var pageItems = list.slice(start, start + state.pageSize);

    els.resultCount.textContent = list.length + ' 条';
    els.historyTableBody.innerHTML = pageItems.map(function (r) {
      var cls = ACTION_CLASS[r.action] || 'add';
      var products = r.productCount
        ? escapeHtml(r.productNames || '') + ' <span class="cell-sub">' + r.productCount + ' 项</span>'
        : '<span class="cell-sub">—</span>';
      var status = r.status
        ? '<span class="status-badge status-' + escapeHtml(r.status) + '">' + escapeHtml(r.status) + '</span>'
        : '<span class="cell-sub">—</span>';
      var detail = r.detail
        ? '<span class="history-detail">' + escapeHtml(r.detail) + '</span>'
        : '<span class="cell-sub">—</span>';
      return '<tr>' +
        '<td data-label="操作时间"><span class="mono">' + escapeHtml(r.time) + '</span></td>' +
        '<td data-label="订单号"><span class="order-no">' + escapeHtml(r.orderNo) + '</span></td>' +
        '<td data-label="买家名字"><div class="buyer-name">' + escapeHtml(r.buyerName) + '</div></td>' +
        '<td data-label="国家/地区">' + escapeHtml(r.country) + '</td>' +
        '<td data-label="产品"><div class="product-name">' + products + '</div></td>' +
        '<td data-label="订单金额"><span class="amount">' + formatMoney(r.amount) + '</span></td>' +
        '<td data-label="订单状态">' + status + '</td>' +
        '<td data-label="操作类型"><span class="history-action act-' + cls + '">' + escapeHtml(r.action) + '</span></td>' +
        '<td data-label="操作内容" class="col-detail-cell">' + detail + '</td>' +
        '</tr>';
    }).join('');
    els.emptyState.hidden = pageItems.length > 0;
    els.pagination.hidden = pageItems.length === 0;
    els.pageInfo.textContent = '显示第 ' + (start + 1) + ' - ' + (start + pageItems.length) + ' 条，共 ' + list.length + ' 条';
    els.pageNum.textContent = state.page + ' / ' + totalPages;
    els.btnPrev.disabled = state.page <= 1;
    els.btnNext.disabled = state.page >= totalPages;

    var total = Data.loadHistory().length;
    els.btnClearHistory.hidden = total === 0;
    els.btnExportHistory.hidden = total === 0;
  }

  function exportHistory() {
    var history = Data.loadHistory();
    if (!history.length) return;
    var blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var stamp = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    a.href = url;
    a.download = 'History_data_' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
    els.filterAction.addEventListener('change', function () {
      state.action = els.filterAction.value;
      state.page = 1;
      render();
    });
    els.btnResetFilter.addEventListener('click', function () {
      els.searchInput.value = '';
      els.filterAction.value = '';
      state.keyword = '';
      state.action = '';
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
    els.btnImportHistory.addEventListener('click', function () { els.importHistoryFile.click(); });
    els.importHistoryFile.addEventListener('change', function () {
      var file = els.importHistoryFile.files && els.importHistoryFile.files[0];
      if (file) handleImportHistoryFile(file);
      els.importHistoryFile.value = '';
    });
    els.btnNoticeClose.addEventListener('click', function () { els.noticeBar.hidden = true; });
    els.btnExportHistory.addEventListener('click', exportHistory);
    els.btnSampleHistory.addEventListener('click', function () { openModal('sampleModal'); });
    els.btnConfirmSample.addEventListener('click', function () {
      Data.resetHistory();
      els.searchInput.value = '';
      els.filterAction.value = '';
      state.keyword = '';
      state.action = '';
      state.page = 1;
      els.btnClearSearch.hidden = true;
      closeModal('sampleModal');
      render();
      showNotice('已恢复操作历史示例数据', 'success');
    });
    els.btnClearHistory.addEventListener('click', function () { openModal('clearModal'); });
    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal(btn.getAttribute('data-close')); });
    });
    els.btnConfirmClear.addEventListener('click', function () {
      Data.clearHistory();
      closeModal('clearModal');
      render();
    });
  }

  /* ---------- 初始化 ---------- */
  window.OrderTheme.init();
  bindEvents();
  render();
})();
