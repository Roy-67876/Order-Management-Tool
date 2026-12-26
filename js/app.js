/**
 * 阿里国际站订单管理工作台 - 主逻辑（支持一个订单多个产品）
 */
(function () {
  'use strict';

  var Data = window.OrderData;

  var state = {
    orders: Data.load(),
    keyword: '',
    level: '',
    month: '',
    status: '',
    country: '',
    sortField: '',
    sortDir: '',
    page: 1,
    pageSize: 10,
    editingOrderNo: null,
    pendingDeleteNo: null,
    pendingImport: null
  };

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    overviewStats: $('overviewStats'),
    statusStats: $('statusStats'),
    resultCount: $('resultCount'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    filterLevel: $('filterLevel'),
    filterMonth: $('filterMonth'),
    filterStatus: $('filterStatus'),
    filterCountry: $('filterCountry'),
    btnResetFilter: $('btnResetFilter'),
    btnAdd: $('btnAdd'),
    btnEmptyAdd: $('btnEmptyAdd'),
    btnHistory: $('btnHistory'),
    btnTrash: $('btnTrash'),
    btnStats: $('btnStats'),
    btnImport: $('btnImport'),
    importFile: $('importFile'),
    btnExport: $('btnExport'),
    btnResetData: $('btnResetData'),
    btnClearData: $('btnClearData'),
    orderTableBody: $('orderTableBody'),
    emptyState: $('emptyState'),
    emptyText: $('emptyText'),
    pagination: $('pagination'),
    pageInfo: $('pageInfo'),
    pageSize: $('pageSize'),
    btnPrev: $('btnPrev'),
    btnNext: $('btnNext'),
    pageNum: $('pageNum'),
    sortHeader: document.querySelector('th[data-sort]'),
    formModal: $('formModal'),
    formModalTitle: $('formModalTitle'),
    orderForm: $('orderForm'),
    btnSubmit: $('btnSubmit'),
    formError: $('formError'),
    productList: $('productList'),
    btnAddProduct: $('btnAddProduct'),
    fProductsSubtotal: $('fProductsSubtotal'),
    fFreightDisplay: $('fFreightDisplay'),
    fAmount: $('fAmount'),
    deleteModal: $('deleteModal'),
    deleteOrderNo: $('deleteOrderNo'),
    btnConfirmDelete: $('btnConfirmDelete'),
    resetModal: $('resetModal'),
    btnConfirmReset: $('btnConfirmReset'),
    clearModal: $('clearModal'),
    btnConfirmClear: $('btnConfirmClear'),
    importModal: $('importModal'),
    importFileName: $('importFileName'),
    importSummary: $('importSummary'),
    btnTheme: $('btnTheme'),
    btnImportMerge: $('btnImportMerge'),
    btnImportReplace: $('btnImportReplace'),
    countryComboList: $('countryComboList'),
    noticeBar: $('noticeBar'),
    noticeText: $('noticeText'),
    btnNoticeClose: $('btnNoticeClose'),
    recentHistoryCount: $('recentHistoryCount'),
    recentHistoryBody: $('recentHistoryBody'),
    recentHistoryEmpty: $('recentHistoryEmpty'),
    recentTrashCount: $('recentTrashCount'),
    recentTrashBody: $('recentTrashBody'),
    recentTrashEmpty: $('recentTrashEmpty'),
    btnMoreHistory: $('btnMoreHistory'),
    btnMoreTrash: $('btnMoreTrash')
  };

  // 品名下拉选项 HTML，供动态产品行复用
  var productOptionsHtml = '';

  /* ---------- 工具 ---------- */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(num) {
    return '$' + Number(num || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // 操作提示已关闭，保留空函数以兼容调用点
  function toast() {}

  /* 内联提示条（仅用于导入结果/错误，非弹窗） */
  var noticeTimer = null;
  function showNotice(message, type) {
    els.noticeText.textContent = message;
    els.noticeBar.className = 'notice-bar' + (type ? ' ' + type : '');
    els.noticeBar.hidden = false;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { els.noticeBar.hidden = true; }, 6000);
  }

  function persist() {
    if (!Data.save(state.orders)) {
      toast('本地保存失败，数据仅在当前页面有效', 'error');
    }
  }

  /* ---------- 筛选与排序 ---------- */
  function getFilteredOrders() {
    var kw = state.keyword.trim().toLowerCase();
    var list = state.orders.filter(function (o) {
      if (state.level && o.customerLevel !== state.level) return false;
      if (state.month && String(o.orderDate || '').slice(0, 7) !== state.month) return false;
      if (state.status && o.status !== state.status) return false;
      if (state.country && o.country !== state.country) return false;
      if (!kw) return true;
      var fields = [o.orderNo, o.orderDate, o.customerLevel, o.buyerName, o.country, o.freight, String(o.amount), o.status];
      (o.products || []).forEach(function (p) {
        fields.push(p.productName, p.model, p.productId, p.unitPrice, p.quantity, Data.productSubTotal(p));
      });
      return fields.some(function (f) { return String(f).toLowerCase().indexOf(kw) !== -1; });
    });

    if (state.sortField && state.sortDir) {
      var dir = state.sortDir === 'asc' ? 1 : -1;
      list.sort(function (a, b) {
        var av = a[state.sortField];
        var bv = b[state.sortField];
        if (state.sortField === 'amount') {
          return (Number(av) - Number(bv)) * dir;
        }
        return String(av).localeCompare(String(bv), 'zh-CN') * dir;
      });
    }
    return list;
  }

  /* ---------- 渲染 ---------- */
  // 与数据统计页核心指标卡保持一致的图标与顺序
  var OVERVIEW_CARDS = [
    { icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>', tone: 'stat-icon-blue' },
    { icon: '<line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>', tone: 'stat-icon-green' },
    { icon: '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>', tone: 'stat-icon-purple' },
    { icon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>', tone: 'stat-icon-orange' },
    { icon: '<rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle>', tone: 'stat-icon-blue' },
    { icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>', tone: 'stat-icon-purple' },
    { icon: '<circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>', tone: 'stat-icon-orange' },
    { icon: '<path d="M3 3v18h18"></path><path d="M18 17V9"></path><path d="M13 17V5"></path><path d="M8 17v-3"></path>', tone: 'stat-icon-green' }
  ];

  function formatInt(num) {
    return Number(num || 0).toLocaleString('en-US');
  }

  function updateStats() {
    var orders = state.orders;
    var amount = 0, freight = 0, quantity = 0;
    var buyers = {}, countries = {}, kinds = {};
    orders.forEach(function (o) {
      amount += Number(o.amount || 0);
      freight += Number(o.freight || 0);
      if (o.buyerName) buyers[String(o.buyerName).toLowerCase()] = 1;
      if (o.country) countries[o.country] = 1;
      (o.products || []).forEach(function (p) {
        quantity += Number(p.quantity || 0);
        if (p.productName) kinds[p.productName + '|' + (p.model || '')] = 1;
      });
    });
    var values = [
      { label: '订单总数', value: formatInt(orders.length) },
      { label: '订单总金额 (USD)', value: formatMoney(amount) },
      { label: '平均订单金额 (USD)', value: formatMoney(orders.length ? amount / orders.length : 0) },
      { label: '产品总件数', value: formatInt(quantity) },
      { label: '运费总额 (USD)', value: formatMoney(freight) },
      { label: '买家数量', value: formatInt(Object.keys(buyers).length) },
      { label: '覆盖国家/地区', value: formatInt(Object.keys(countries).length) },
      { label: '产品种类', value: formatInt(Object.keys(kinds).length) }
    ];
    els.overviewStats.innerHTML = values.map(function (v, i) {
      var c = OVERVIEW_CARDS[i];
      return '<div class="stat-card">' +
        '<div class="stat-icon ' + c.tone + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + c.icon + '</svg></div>' +
        '<div class="stat-body"><span class="stat-label">' + escapeHtml(v.label) + '</span><strong class="stat-value">' + escapeHtml(v.value) + '</strong></div>' +
      '</div>';
    }).join('');
  }

  function updateStatusStats() {
    var counts = {};
    Data.STATUSES.forEach(function (s) { counts[s] = 0; });
    state.orders.forEach(function (o) {
      var s = o.status;
      if (counts[s] === undefined) counts[s] = 0;
      counts[s]++;
    });
    var statOrder = ['已关闭'].concat(Data.STATUSES.filter(function (s) { return s !== '已关闭'; }));
    els.statusStats.innerHTML = statOrder.map(function (s) {
      var i = Data.STATUSES.indexOf(s);
      var active = state.status === s ? ' active' : '';
      return '<button type="button" class="status-stat s-' + i + active + '" data-status="' + escapeHtml(s) + '">' +
        '<span class="status-stat-name">' + escapeHtml(s) + '</span>' +
        '<span class="status-stat-num">' + counts[s] + '</span>' +
        '</button>';
    }).join('');
  }

  function updateMonthOptions() {
    var merged = {};
    state.orders.forEach(function (o) {
      var ym = String(o.orderDate || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) merged[ym] = true;
    });
    var months = Object.keys(merged).sort();
    var current = state.month;
    els.filterMonth.innerHTML = '<option value="">订单日期</option>' +
      months.map(function (ym) {
        var parts = ym.split('-');
        var label = parts[0] + '年' + Number(parts[1]) + '月';
        return '<option value="' + ym + '">' + label + '</option>';
      }).join('');
    els.filterMonth.value = months.indexOf(current) !== -1 ? current : '';
    if (months.indexOf(current) === -1) state.month = '';
  }

  function updateCountryOptions() {
    var merged = {};
    Data.COUNTRIES.concat(state.orders.map(function (o) { return o.country; })).forEach(function (c) {
      var name = String(c || '').trim();
      if (name) merged[name] = true;
    });
    var names = Object.keys(merged).sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });

    var current = state.country;
    els.filterCountry.innerHTML = '<option value="">全部国家</option>' +
      names.map(function (n) { return '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</option>'; }).join('');
    els.filterCountry.value = names.indexOf(current) !== -1 ? current : '';
    if (names.indexOf(current) === -1) state.country = '';

    els.countryComboList.innerHTML = names.length
      ? names.map(function (n) {
          return '<li role="option" data-value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</li>';
        }).join('')
      : '<li class="combo-empty">暂无选项</li>';
  }

  function updateProductOptions() {
    var merged = {};
    var fromOrders = state.orders.reduce(function (arr, o) {
      return arr.concat((o.products || []).map(function (p) { return p.productName; }));
    }, []);
    Data.PRODUCTS.concat(fromOrders).forEach(function (p) {
      var name = String(p || '').trim().slice(0, 50);
      if (name) merged[name] = true;
    });
    var names = Object.keys(merged);
    productOptionsHtml = names.length
      ? names.map(function (n) { return '<li role="option" data-value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</li>'; }).join('')
      : '<li class="combo-empty">暂无选项</li>';
    // 同步已渲染产品行的品名选项
    Array.prototype.forEach.call(els.productList.querySelectorAll('.product-row .combo-list'), function (list) {
      list.innerHTML = productOptionsHtml;
    });
  }

  function renderTable() {
    var list = getFilteredOrders();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * state.pageSize;
    var pageItems = list.slice(start, start + state.pageSize);

    els.resultCount.textContent = list.length + ' 条';

    if (pageItems.length === 0) {
      var hasAny = state.orders.length > 0;
      els.emptyText.textContent = hasAny ? '没有匹配的订单，请调整搜索或筛选条件' : '暂无订单数据';
      els.btnEmptyAdd.hidden = hasAny;
      els.emptyState.hidden = false;
      els.pagination.hidden = true;
    } else {
      els.emptyState.hidden = true;
      els.pagination.hidden = false;
    }

    els.orderTableBody.innerHTML = pageItems.map(function (o) {
      var level = escapeHtml(o.customerLevel);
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
        '<td data-label="订单号"><span class="order-no">' + escapeHtml(o.orderNo) + '</span></td>' +
        '<td data-label="订单日期"><span class="mono">' + escapeHtml(o.orderDate || '') + '</span></td>' +
        '<td data-label="客户等级"><span class="level-badge level-' + level + '">' + level + '</span></td>' +
        '<td data-label="买家名字"><div class="buyer-name">' + escapeHtml(o.buyerName) + '</div></td>' +
        '<td data-label="国家/地区">' + escapeHtml(o.country) + '</td>' +
        '<td data-label="产品明细"><div class="product-details">' + details + '</div></td>' +
        '<td data-label="运费">' + formatMoney(o.freight) + '</td>' +
        '<td data-label="订单金额"><span class="amount">' + formatMoney(o.amount) + '</span></td>' +
        '<td data-label="订单状态"><span class="status-badge status-' + status + '">' + status + '</span></td>' +
        '<td class="col-actions-cell" data-label="操作"><div class="row-actions">' +
          '<button type="button" class="icon-btn btn-edit" data-action="edit" data-order="' + escapeHtml(o.orderNo) + '" aria-label="修改订单">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>' +
          '</button>' +
          '<button type="button" class="icon-btn btn-delete" data-action="delete" data-order="' + escapeHtml(o.orderNo) + '" aria-label="删除订单">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path></svg>' +
          '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    els.pageInfo.textContent = '显示第 ' + (start + 1) + ' - ' + (start + pageItems.length) + ' 条，共 ' + list.length + ' 条';
    els.pageNum.textContent = state.page + ' / ' + totalPages;
    els.btnPrev.disabled = state.page <= 1;
    els.btnNext.disabled = state.page >= totalPages;

    var icon = els.sortHeader.querySelector('.sort-icon');
    icon.className = 'sort-icon' + (state.sortDir ? ' ' + state.sortDir : '');
    icon.textContent = state.sortDir === 'asc' ? '↑' : (state.sortDir === 'desc' ? '↓' : '↕');
  }

  /* ---------- 首页底部：最近 10 条操作历史 / 回收站 ---------- */
  var ACTION_CLASS = { '新增': 'add', '修改': 'edit', '删除': 'delete', '恢复': 'restore' };

  function renderRecentHistory() {
    var list = Data.loadHistory().slice(0, 10);
    els.recentHistoryCount.textContent = list.length + ' 条';
    els.recentHistoryBody.innerHTML = list.map(function (r) {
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
    els.recentHistoryEmpty.hidden = list.length > 0;
  }

  function renderRecentTrash() {
    var list = Data.loadTrash().slice(0, 10);
    els.recentTrashCount.textContent = list.length + ' 条';
    els.recentTrashBody.innerHTML = list.map(function (r) {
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
        '</tr>';
    }).join('');
    els.recentTrashEmpty.hidden = list.length > 0;
  }

  function render() {
    updateStats();
    updateStatusStats();
    updateMonthOptions();
    updateCountryOptions();
    updateProductOptions();
    renderTable();
    renderRecentHistory();
    renderRecentTrash();
  }

  /* ---------- 弹窗 ---------- */
  function openModal(id) { $(id).hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModal(id) {
    $(id).hidden = true;
    if (id === 'importModal') state.pendingImport = null;
    var anyOpen = [els.formModal, els.deleteModal, els.resetModal, els.clearModal, els.importModal].some(function (m) { return !m.hidden; });
    if (!anyOpen) document.body.style.overflow = '';
  }

  function showFormError(msg) {
    els.formError.textContent = msg;
    els.formError.hidden = !msg;
  }

  /* ---------- 动态产品行 ---------- */
  function createProductRow(data) {
    var d = data || {};
    var row = document.createElement('div');
    row.className = 'product-row';
    row.innerHTML =
      '<div class="product-row-head">' +
        '<span class="product-row-index">产品 1</span>' +
        '<button type="button" class="product-row-remove" data-action="remove-product" aria-label="删除该产品">×</button>' +
      '</div>' +
      '<div class="product-row-grid">' +
        '<div class="form-field">' +
          '<label>品名 <span class="req">*</span></label>' +
          '<div class="combo combo-product" data-combo>' +
            '<input type="text" class="p-productName" placeholder="输入或选择品名" maxlength="50" autocomplete="off" value="' + escapeHtml(d.productName || '') + '" />' +
            '<button type="button" class="combo-arrow" tabindex="-1" aria-label="展开品名列表">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
            '</button>' +
            '<ul class="combo-list" role="listbox" hidden>' + productOptionsHtml + '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="form-field"><label>型号 <span class="req">*</span></label><input type="text" class="p-model" placeholder="如：A256796" maxlength="50" value="' + escapeHtml(d.model || '') + '" /></div>' +
        '<div class="form-field"><label>产品ID <span class="req">*</span></label><input type="text" class="p-productId" placeholder="如：668901234" maxlength="50" value="' + escapeHtml(d.productId || '') + '" /></div>' +
        '<div class="form-field"><label>单价 (USD) <span class="req">*</span></label><input type="number" class="p-unitPrice" placeholder="0.00" min="0" step="0.01" value="' + escapeHtml(d.unitPrice !== undefined && d.unitPrice !== null ? d.unitPrice : '') + '" /></div>' +
        '<div class="form-field"><label>数量 <span class="req">*</span></label><input type="number" class="p-quantity" placeholder="1" min="0" step="1" value="' + escapeHtml(d.quantity !== undefined && d.quantity !== null ? d.quantity : '') + '" /></div>' +
        '<div class="form-field"><label>小计 (USD)</label><input type="text" class="p-subtotal calc-field" readonly tabindex="-1" /></div>' +
      '</div>';
    return row;
  }

  function updateRowIndexes() {
    var rows = Array.prototype.slice.call(els.productList.querySelectorAll('.product-row'));
    rows.forEach(function (row, i) {
      row.querySelector('.product-row-index').textContent = '产品 ' + (i + 1);
      var rm = row.querySelector('.product-row-remove');
      rm.disabled = rows.length <= 1;
    });
  }

  function updateRowSubtotal(row) {
    var u = parseFloat(row.querySelector('.p-unitPrice').value);
    var q = parseFloat(row.querySelector('.p-quantity').value);
    var sub = row.querySelector('.p-subtotal');
    if (isNaN(u) || isNaN(q) || u < 0 || q < 0) { sub.value = ''; return ''; }
    var val = Data.round2(u * q).toFixed(2);
    sub.value = val;
    return val;
  }

  function updateOrderTotals() {
    var rows = Array.prototype.slice.call(els.productList.querySelectorAll('.product-row'));
    var sum = 0;
    rows.forEach(function (row) {
      var val = updateRowSubtotal(row);
      if (val !== '') sum += Number(val);
    });
    var freight = parseFloat(els.orderForm.elements.freight.value);
    var fValid = !isNaN(freight) && freight >= 0 ? Data.round2(freight) : 0;
    els.fProductsSubtotal.textContent = formatMoney(Data.round2(sum));
    els.fFreightDisplay.textContent = formatMoney(fValid);
    els.fAmount.textContent = formatMoney(Data.round2(sum + fValid));
  }

  function addProductRow(data) {
    var row = createProductRow(data);
    els.productList.appendChild(row);
    updateRowIndexes();
    updateOrderTotals();
    return row;
  }

  function clearProductRows() {
    els.productList.innerHTML = '';
  }

  function collectProducts() {
    var rows = Array.prototype.slice.call(els.productList.querySelectorAll('.product-row'));
    var products = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var label = '产品 ' + (i + 1);
      var p = {
        productName: row.querySelector('.p-productName').value.trim(),
        model: row.querySelector('.p-model').value.trim(),
        productId: row.querySelector('.p-productId').value.trim(),
        unitPrice: parseFloat(row.querySelector('.p-unitPrice').value),
        quantity: parseFloat(row.querySelector('.p-quantity').value)
      };
      if (!p.productName) return { error: '请填写' + label + '的品名' };
      if (!p.model) return { error: '请填写' + label + '的型号' };
      if (!p.productId) return { error: '请填写' + label + '的产品ID' };
      if (isNaN(p.unitPrice) || p.unitPrice < 0) return { error: label + '的单价必须是不小于 0 的数字' };
      if (isNaN(p.quantity) || p.quantity < 0 || Math.floor(p.quantity) !== p.quantity) return { error: label + '的数量必须是不小于 0 的整数' };
      p.unitPrice = Data.round2(p.unitPrice);
      products.push(p);
    }
    if (products.length === 0) return { error: '请至少添加一个产品' };
    return { products: products };
  }

  function openDeleteConfirm(orderNo) {
    state.pendingDeleteNo = orderNo;
    els.deleteOrderNo.textContent = orderNo;
    openModal('deleteModal');
  }

  /* ---------- 表单提交 ---------- */
  function handleSubmit(e) {
    e.preventDefault();
    var f = els.orderForm.elements;
    var order = {
      orderNo: f.orderNo.value.trim(),
      orderDate: f.orderDate.value,
      customerLevel: f.customerLevel.value,
      buyerName: f.buyerName.value.trim(),
      country: f.country.value.trim(),
      freight: parseFloat(f.freight.value),
      status: f.status.value
    };

    var required = [
      ['orderNo', '订单号'], ['orderDate', '订单日期'], ['customerLevel', '客户等级'], ['buyerName', '买家名字'],
      ['country', '国家'], ['freight', '运费'], ['status', '订单状态']
    ];
    for (var i = 0; i < required.length; i++) {
      var val = order[required[i][0]];
      if (val === '' || val === null || (typeof val === 'number' && isNaN(val))) {
        showFormError('请填写' + required[i][1]);
        return;
      }
    }
    if (isNaN(order.freight) || order.freight < 0) {
      showFormError('运费必须是不小于 0 的数字');
      return;
    }
    order.freight = Data.round2(order.freight);

    var res = collectProducts();
    if (res.error) { showFormError(res.error); return; }
    order.products = res.products;
    order.amount = Data.calcAmount(order);

    var selfIdx = state.editingOrderNo
      ? state.orders.findIndex(function (o) { return o.orderNo === state.editingOrderNo; })
      : -1;
    var duplicateIdx = state.orders.findIndex(function (o, idx) {
      return idx !== selfIdx && o.orderNo.toLowerCase() === order.orderNo.toLowerCase();
    });
    if (duplicateIdx !== -1) {
      showFormError('订单号「' + order.orderNo + '」已存在，请使用唯一订单号');
      return;
    }

    if (state.editingOrderNo) {
      var idx = state.orders.findIndex(function (o) { return o.orderNo === state.editingOrderNo; });
      if (idx !== -1) {
        state.orders[idx] = order;
        toast('订单 ' + order.orderNo + ' 已更新', 'success');
      }
    } else {
      state.orders.unshift(order);
      toast('订单 ' + order.orderNo + ' 已新增', 'success');
    }

    persist();
    closeModal('formModal');
    render();
  }

  /* ---------- 导出 ---------- */
  function exportJson() {
    var blob = new Blob([JSON.stringify(state.orders, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var stamp = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    a.href = url;
    a.download = 'Order_data_' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('已导出 ' + state.orders.length + ' 条订单', 'success');
  }

  /* ---------- 导入 ---------- */
  function handleImportFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(reader.result);
      } catch (e) {
        showNotice('导入失败：文件不是有效的 JSON 格式', 'error');
        return;
      }
      var rawList = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.orders) ? parsed.orders : null);
      if (!rawList) {
        showNotice('导入失败：JSON 内容需为订单数组（或含 orders 数组的对象）', 'error');
        return;
      }
      var valid = [];
      var invalidCount = 0;
      rawList.forEach(function (raw, idx) {
        try {
          var o = Data.normalizeOrder(raw, idx);
          if (o) valid.push(o);
          else invalidCount++;
        } catch (e) {
          invalidCount++;
        }
      });
      if (valid.length === 0) {
        showNotice('导入失败：未找到有效订单，请检查 JSON 是否包含订单号、客户等级、买家名字、国家、产品明细（products 或品名/型号/产品ID/单价/数量）、运费等字段', 'error');
        return;
      }
      state.pendingImport = { fileName: file.name, orders: valid, invalidCount: invalidCount };
      els.importFileName.textContent = file.name;
      els.importSummary.innerHTML = '解析到 <strong>' + valid.length + '</strong> 条有效订单' +
        (invalidCount ? '，<strong>' + invalidCount + '</strong> 条因字段缺失或格式错误被忽略' : '') + '。请选择导入方式：';
      openModal('importModal');
    };
    reader.onerror = function () { showNotice('导入失败：读取文件出错', 'error'); };
    reader.readAsText(file, 'utf-8');
  }

  function applyImport(mode) {
    var pending = state.pendingImport;
    if (!pending) return;
    var added = 0;
    var skipped = 0;
    if (mode === 'replace') {
      state.orders = [];
      var seen = {};
      pending.orders.forEach(function (o) {
        var key = o.orderNo.toLowerCase();
        if (seen[key]) { skipped++; return; }
        seen[key] = true;
        state.orders.push(o);
        added++;
      });
    } else {
      var existing = new Set(state.orders.map(function (o) { return o.orderNo.toLowerCase(); }));
      pending.orders.forEach(function (o) {
        var key = o.orderNo.toLowerCase();
        if (existing.has(key)) { skipped++; return; }
        existing.add(key);
        state.orders.unshift(o);
        added++;
      });
    }
    persist();
    state.pendingImport = null;
    closeModal('importModal');
    state.page = 1;
    render();
    showNotice('导入完成：' + (mode === 'replace' ? '覆盖' : '新增') + ' ' + added + ' 条' +
      (skipped ? '，跳过重复订单号 ' + skipped + ' 条' : ''), 'success');
  }

  /* ---------- 弹窗统一下拉组件（事件委托，支持动态产品行） ---------- */
  function closeAllCombos(exceptList) {
    Array.prototype.forEach.call(document.querySelectorAll('#orderForm .combo'), function (c) {
      var list = c.querySelector('.combo-list');
      var btn = c.querySelector('.combo-arrow');
      if (list !== exceptList) list.hidden = true;
      btn.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
    });
  }

  function initCombos() {
    var form = els.orderForm;
    function findCombo(el) { return el && el.closest ? el.closest('#orderForm .combo') : null; }
    function closeList(combo) {
      combo.querySelector('.combo-list').hidden = true;
      combo.querySelector('.combo-arrow').setAttribute('aria-expanded', 'false');
    }
    function openList(combo) {
      var input = combo.querySelector('input');
      var list = combo.querySelector('.combo-list');
      var btn = combo.querySelector('.combo-arrow');
      var readonly = input.hasAttribute('readonly');
      var kw = input.value.trim().toLowerCase();
      var items = Array.prototype.slice.call(list.querySelectorAll('li[data-value]'));
      var shown = 0;
      items.forEach(function (li) {
        var match = readonly || !kw || li.getAttribute('data-value').toLowerCase().indexOf(kw) !== -1;
        li.hidden = !match;
        if (match) shown++;
      });
      if (shown === 0) items.forEach(function (li) { li.hidden = false; });
      items.forEach(function (li) {
        li.classList.toggle('selected', li.getAttribute('data-value') === input.value);
      });
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
    }
    function toggleList(combo) {
      if (combo.querySelector('.combo-list').hidden) openList(combo);
      else closeList(combo);
    }

    form.addEventListener('click', function (e) {
      var arrow = e.target.closest('.combo-arrow');
      if (arrow) {
        e.stopPropagation();
        var c1 = findCombo(arrow);
        closeAllCombos(c1.querySelector('.combo-list'));
        toggleList(c1);
        return;
      }
      var input = e.target.closest('.combo input');
      if (input) {
        var c2 = findCombo(input);
        closeAllCombos(c2.querySelector('.combo-list'));
        openList(c2);
        return;
      }
      var li = e.target.closest('.combo-list li[data-value]');
      if (li) {
        var c3 = findCombo(li);
        c3.querySelector('input').value = li.getAttribute('data-value');
        closeList(c3);
      }
    });
    form.addEventListener('input', function (e) {
      var combo = findCombo(e.target);
      if (combo && !e.target.hasAttribute('readonly')) openList(combo);
    });
    form.addEventListener('keydown', function (e) {
      var combo = findCombo(e.target);
      if (!combo) return;
      if (e.key === 'Escape') closeList(combo);
      if (e.key === 'ArrowDown' && combo.querySelector('.combo-list').hidden) {
        e.preventDefault();
        openList(combo);
      }
    });
    document.addEventListener('click', function (e) {
      var active = findCombo(e.target);
      Array.prototype.forEach.call(document.querySelectorAll('#orderForm .combo'), function (c) {
        if (c !== active) closeList(c);
      });
    });
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    initCombos();
    els.btnAdd.addEventListener('click', function () { window.location.href = 'add-order.html'; });
    els.btnEmptyAdd.addEventListener('click', function () { window.location.href = 'add-order.html'; });
    els.btnHistory.addEventListener('click', function () { window.location.href = 'history.html'; });
    els.btnTrash.addEventListener('click', function () { window.location.href = 'recycle.html'; });
    els.btnMoreHistory.addEventListener('click', function () { window.location.href = 'history.html'; });
    els.btnMoreTrash.addEventListener('click', function () { window.location.href = 'recycle.html'; });
    els.btnStats.addEventListener('click', function () { window.location.href = 'stats.html'; });
    els.btnExport.addEventListener('click', exportJson);
    els.btnImport.addEventListener('click', function () { els.importFile.click(); });
    els.importFile.addEventListener('change', function () {
      var file = els.importFile.files && els.importFile.files[0];
      if (file) handleImportFile(file);
      els.importFile.value = '';
    });
    els.btnImportMerge.addEventListener('click', function () { applyImport('merge'); });
    els.btnImportReplace.addEventListener('click', function () { applyImport('replace'); });
    els.btnNoticeClose.addEventListener('click', function () { els.noticeBar.hidden = true; });

    els.orderForm.addEventListener('submit', handleSubmit);

    els.btnAddProduct.addEventListener('click', function () {
      addProductRow();
      showFormError('');
      var rows = els.productList.querySelectorAll('.product-row');
      var last = rows[rows.length - 1];
      if (last) last.querySelector('.p-productName').focus();
    });

    els.productList.addEventListener('click', function (e) {
      var rm = e.target.closest('.product-row-remove');
      if (!rm || rm.disabled) return;
      var row = rm.closest('.product-row');
      if (row) {
        row.remove();
        updateRowIndexes();
        updateOrderTotals();
        showFormError('');
      }
    });

    els.productList.addEventListener('input', function (e) {
      var row = e.target.closest('.product-row');
      if (!row) return;
      if (e.target.classList.contains('p-unitPrice') || e.target.classList.contains('p-quantity')) {
        updateOrderTotals();
      }
    });

    els.orderForm.elements.freight.addEventListener('input', updateOrderTotals);

    els.orderTableBody.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-action]');
      if (!btn) return;
      var orderNo = btn.getAttribute('data-order');
      if (btn.getAttribute('data-action') === 'edit') {
        window.location.href = 'add-order.html?edit=' + encodeURIComponent(orderNo);
      } else if (btn.getAttribute('data-action') === 'delete') openDeleteConfirm(orderNo);
    });

    els.btnConfirmDelete.addEventListener('click', function () {
      var no = state.pendingDeleteNo;
      var deleted = state.orders.find(function (o) { return o.orderNo === no; });
      state.orders = state.orders.filter(function (o) { return o.orderNo !== no; });
      persist();
      if (deleted) {
        Data.recordHistory('删除', deleted);
        Data.recordTrash(deleted);
      }
      closeModal('deleteModal');
      render();
      toast('订单 ' + no + ' 已删除', 'success');
    });

    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-close');
        closeModal(target);
        if (target === 'importModal') state.pendingImport = null;
      });
    });
    // 仅允许通过弹窗内部按钮关闭，点击弹窗卡片外部或按 Esc 均不关闭

    els.searchInput.addEventListener('input', function () {
      state.keyword = els.searchInput.value;
      state.page = 1;
      els.btnClearSearch.hidden = !state.keyword;
      renderTable();
    });
    els.btnClearSearch.addEventListener('click', function () {
      els.searchInput.value = '';
      state.keyword = '';
      state.page = 1;
      els.btnClearSearch.hidden = true;
      renderTable();
      els.searchInput.focus();
    });
    els.filterLevel.addEventListener('change', function () {
      state.level = els.filterLevel.value;
      state.page = 1;
      renderTable();
    });
    els.filterMonth.addEventListener('change', function () {
      state.month = els.filterMonth.value;
      state.page = 1;
      renderTable();
    });
    els.filterStatus.addEventListener('change', function () {
      state.status = els.filterStatus.value;
      state.page = 1;
      updateStatusStats();
      renderTable();
    });
    els.statusStats.addEventListener('click', function (e) {
      var card = e.target.closest('.status-stat');
      if (!card) return;
      var status = card.getAttribute('data-status');
      state.status = state.status === status ? '' : status;
      els.filterStatus.value = state.status;
      state.page = 1;
      updateStatusStats();
      renderTable();
    });
    els.filterCountry.addEventListener('change', function () {
      state.country = els.filterCountry.value;
      state.page = 1;
      renderTable();
    });
    els.btnResetFilter.addEventListener('click', function () {
      state.keyword = '';
      state.level = '';
      state.month = '';
      state.status = '';
      state.country = '';
      state.page = 1;
      els.searchInput.value = '';
      els.btnClearSearch.hidden = true;
      els.filterLevel.value = '';
      els.filterMonth.value = '';
      els.filterStatus.value = '';
      els.filterCountry.value = '';
      updateStatusStats();
      renderTable();
    });

    els.sortHeader.addEventListener('click', function () {
      if (state.sortDir === 'desc') state.sortDir = 'asc';
      else if (state.sortDir === 'asc') state.sortDir = '';
      else state.sortDir = 'desc';
      state.sortField = state.sortDir ? 'amount' : '';
      state.page = 1;
      renderTable();
    });

    els.pageSize.addEventListener('change', function () {
      state.pageSize = Number(els.pageSize.value);
      state.page = 1;
      renderTable();
    });
    els.btnPrev.addEventListener('click', function () {
      if (state.page > 1) { state.page--; renderTable(); }
    });
    els.btnNext.addEventListener('click', function () {
      state.page++;
      renderTable();
    });

    els.btnResetData.addEventListener('click', function () {
      openModal('resetModal');
    });
    els.btnConfirmReset.addEventListener('click', function () {
      closeModal('resetModal');
      state.orders = Data.reset();
      state.status = '';
      els.filterStatus.value = '';
      state.page = 1;
      render();
      toast('已恢复初始示例数据', 'info');
    });
    els.btnClearData.addEventListener('click', function () {
      if (state.orders.length === 0) return;
      openModal('clearModal');
    });
    els.btnConfirmClear.addEventListener('click', function () {
      closeModal('clearModal');
      state.orders = [];
      Data.save(state.orders);
      state.status = '';
      els.filterStatus.value = '';
      state.page = 1;
      render();
    });
  }

  /* ---------- 新增/修改成功提示（从 add-order.html 跳回） ---------- */
  function checkAddedNotice() {
    try {
      var match = window.location.search.match(/[?&](added|updated)=([^&]*)/);
      if (!match) return;
      var action = match[1] === 'updated' ? '已更新' : '已新增';
      var orderNo = decodeURIComponent(match[2]);
      showNotice('订单 ' + orderNo + ' ' + action, 'success');
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', 'index.html');
      }
    } catch (e) {}
  }

  /* ---------- 初始化 ---------- */
  window.OrderTheme.init();
  bindEvents();
  render();
  checkAddedNotice();
})();
