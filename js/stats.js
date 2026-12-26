/**
 * 数据统计页 - 汇总分析订单全量数据
 */
(function () {
  'use strict';

  var Data = window.OrderData;
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    overviewStats: $('overviewStats'),
    scopeCount: $('scopeCount'),
    scopeNote: $('scopeNote'),
    statsFilterBody: $('statsFilterBody'),
    monthOptions: $('monthOptions'),
    statsMonthRow: $('statsMonthRow'),
    monthSubOptions: $('monthSubOptions'),
    levelOptions: $('levelOptions'),
    statusOptions: $('statusOptions'),
    btnResetFilter: $('btnResetFilter'),
    btnTrendAmount: $('btnTrendAmount'),
    btnTrendCount: $('btnTrendCount'),
    btnProductName: $('btnProductName'),
    btnProductModel: $('btnProductModel'),
    monthlyChart: $('monthlyChart'),
    statusChart: $('statusChart'),
    levelChart: $('levelChart'),
    countryChart: $('countryChart'),
    productChart: $('productChart'),
    buyerChart: $('buyerChart')
  };

  var state = {
    year: '',
    month: '',
    level: '',
    status: '',
    trendMetric: 'amount',
    productDim: 'name',
    report: null
  };

  var STATUS_ORDER = ['已关闭'].concat(Data.STATUSES.filter(function (s) { return s !== '已关闭'; }));
  var LEVEL_ORDER = Data.LEVELS.slice();

  /* ---------- 工具 ---------- */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function formatMoney(num) {
    return '$' + Number(num || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatInt(num) {
    return Number(num || 0).toLocaleString('en-US');
  }

  function formatPct(part, total) {
    if (!total) return '0%';
    return (Math.round((part / total) * 1000) / 10) + '%';
  }

  // 月度趋势与热销产品排行只取前 10 项
  var TOP_N = 10;
  // 同金额时用于判定「日期靠前」的排序键：月份 → 产品最早订单日期 → 名称兜底
  function dateSortKey(it) {
    return String(it.month || it.firstDate || it.label || '');
  }
  function topN(list, metric) {
    return list.slice().sort(function (a, b) {
      return Number(b[metric] || 0) - Number(a[metric] || 0) ||
        dateSortKey(a).localeCompare(dateSortKey(b));
    }).slice(0, TOP_N);
  }
  // 月度趋势与热销产品排行：仍取 TOP10，但展示顺序从低到高；金额相同则日期靠前排前
  function topNAscending(list, metric) {
    return topN(list, metric).sort(function (a, b) {
      return Number(a[metric] || 0) - Number(b[metric] || 0) ||
        dateSortKey(a).localeCompare(dateSortKey(b));
    });
  }

  function statusTone(status) {
    return 'tone-' + Math.max(0, Data.STATUSES.indexOf(status));
  }

  function getFilteredOrders() {
    return Data.load().filter(function (o) {
      var date = String(o.orderDate || '');
      if (state.month && date.slice(0, 7) !== state.month) return false;
      else if (!state.month && state.year && date.slice(0, 4) !== state.year) return false;
      if (state.level && o.customerLevel !== state.level) return false;
      if (state.status && o.status !== state.status) return false;
      return true;
    });
  }

  // 通用聚合：按 key 统计订单数、金额、产品件数
  function aggregate(orders, keyFn) {
    var map = {};
    orders.forEach(function (o) {
      var key = keyFn(o);
      if (key === '' || key == null) key = '未填写';
      key = String(key);
      if (!map[key]) map[key] = { key: key, count: 0, amount: 0, quantity: 0, productCount: 0 };
      var item = map[key];
      item.count += 1;
      item.amount = round2(item.amount + Number(o.amount || 0));
      (o.products || []).forEach(function (p) {
        item.quantity += Number(p.quantity || 0);
        item.productCount += 1;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function sortByAmount(list) {
    return list.sort(function (a, b) { return b.amount - a.amount || b.count - a.count; });
  }

  /* ---------- 条形列表渲染（所有进度条与金额同时从 0 加载） ---------- */
  var BAR_DURATION_MS = 600;
  var rafIdSeq = 0;

  function clearBarAnimations(container) {
    (container._barTimers || []).forEach(clearTimeout);
    Object.keys(container._barRafs || {}).forEach(function (k) {
      cancelAnimationFrame(container._barRafs[k]);
    });
    container._barTimers = [];
    container._barRafs = {};
  }

  // 金额从 0 递增到目标值，与对应进度条同步播放
  function animateMoney(el, target, container, duration) {
    duration = duration || BAR_DURATION_MS;
    var start = null;
    var rafId = ++rafIdSeq;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatMoney(target * eased);
      if (p < 1) {
        container._barRafs[rafId] = requestAnimationFrame(frame);
      } else {
        el.textContent = formatMoney(target);
        delete container._barRafs[rafId];
      }
    }
    container._barRafs[rafId] = requestAnimationFrame(frame);
  }

  function insertChartSummary(container, html, moneyTarget) {
    container.insertAdjacentHTML('afterbegin', html);
    var el = container.querySelector('.stats-summary-money');
    if (!el) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = formatMoney(moneyTarget);
    } else {
      animateMoney(el, moneyTarget, container, 900);
    }
  }

  function renderBarList(container, rows, opts) {
    clearBarAnimations(container);
    opts = opts || {};
    if (!rows || !rows.length) {
      container.innerHTML = '<div class="stats-empty">' + escapeHtml(opts.emptyText || '暂无数据') + '</div>';
      return;
    }
    var max = opts.max || 10;
    var shown = rows.slice(0, max);
    var metricMax = 0;
    shown.forEach(function (r) {
      var v = opts.metric === 'count' ? r.count : (opts.metric === 'quantity' ? r.quantity : r.amount);
      if (v > metricMax) metricMax = v;
    });
    var html = '<div class="stats-bar-list">' + shown.map(function (r) {
      var v = opts.metric === 'count' ? r.count : (opts.metric === 'quantity' ? r.quantity : r.amount);
      var width = metricMax > 0 ? Math.max(2, Math.round((v / metricMax) * 1000) / 10) : 0;
      var tone = r.tone || '';
      var barClass = 'stats-bar-fill' + (tone ? ' ' + tone : '');
      var moneyMatch = /^\$([\d,]+\.\d{2})$/.exec(String(r.valueText));
      var valueAttr = moneyMatch ? ' data-money-target="' + Number(moneyMatch[1].replace(/,/g, '')) + '"' : '';
      var valueDisplay = moneyMatch ? formatMoney(0) : escapeHtml(r.valueText);
      return '<div class="stats-bar-row">' +
        '<div class="stats-bar-meta">' +
          '<span class="stats-bar-label" title="' + escapeHtml(r.label) + '">' + escapeHtml(r.label) + '</span>' +
          '<span class="stats-bar-value"' + valueAttr + '>' + valueDisplay + '</span>' +
        '</div>' +
        '<div class="stats-bar-track"><div class="' + barClass + '" data-bar-width="' + width + '%" style="width:0%"></div></div>' +
        (r.subText ? '<div class="stats-bar-sub">' + escapeHtml(r.subText) + '</div>' : '') +
      '</div>';
    }).join('') + '</div>';
    container.innerHTML = html;
    // 先让 0% 宽度与 $0.00 完成一次布局，再一次性同时触发全部进度条与金额动画
    void container.offsetWidth;
    var bars = container.querySelectorAll('.stats-bar-fill[data-bar-width]');
    var moneyEls = container.querySelectorAll('.stats-bar-value[data-money-target]');
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      bars.forEach(function (bar) { bar.style.width = bar.getAttribute('data-bar-width'); });
      moneyEls.forEach(function (el) { el.textContent = formatMoney(Number(el.getAttribute('data-money-target'))); });
      return;
    }
    container._barTimers.push(setTimeout(function () {
      bars.forEach(function (bar, i) {
        bar.style.width = bar.getAttribute('data-bar-width');
        var moneyEl = moneyEls[i];
        if (moneyEl) animateMoney(moneyEl, Number(moneyEl.getAttribute('data-money-target')), container, BAR_DURATION_MS);
      });
    }, 60));
  }

  /* ---------- 垂直条形统计图（月度趋势 / 热销产品排行） ---------- */
  function renderVerticalBarChart(container, rows, opts) {
    clearBarAnimations(container);
    opts = opts || {};
    if (!rows || !rows.length) {
      container.innerHTML = '<div class="stats-empty">' + escapeHtml(opts.emptyText || '暂无数据') + '</div>';
      return;
    }
    var shown = rows.slice(0, opts.max || TOP_N);
    var metricMax = 0;
    shown.forEach(function (r) {
      var v = opts.metric === 'count' ? r.count : (opts.metric === 'quantity' ? r.quantity : r.amount);
      if (v > metricMax) metricMax = v;
    });
    var html = '<div class="stats-vchart"><div class="stats-vchart-cols">' + shown.map(function (r) {
      var v = opts.metric === 'count' ? r.count : (opts.metric === 'quantity' ? r.quantity : r.amount);
      var height = metricMax > 0 ? Math.max(2, Math.round((v / metricMax) * 1000) / 10) : 0;
      var moneyMatch = /^\$([\d,]+\.\d{2})$/.exec(String(r.valueText));
      var valueAttr = moneyMatch ? ' data-money-target="' + Number(moneyMatch[1].replace(/,/g, '')) + '"' : '';
      var valueDisplay = moneyMatch ? formatMoney(0) : escapeHtml(r.valueText);
      var labelParts = String(r.label).split('（');
      var labelHtml = labelParts.length > 1
        ? '<span class="stats-vchart-label-main">' + escapeHtml(labelParts[0]) + '</span>' +
          '<span class="stats-vchart-label-sub">' + escapeHtml(labelParts[1].replace(/）$/, '')) + '</span>'
        : '<span class="stats-vchart-label-main">' + escapeHtml(r.label) + '</span>';
      return '<div class="stats-vchart-col" title="' +
        escapeHtml(r.label + '：' + r.valueText + (r.subText ? '（' + r.subText + '）' : '')) + '">' +
        '<div class="stats-vchart-value"' + valueAttr + '>' + valueDisplay + '</div>' +
        '<div class="stats-vchart-plot"><div class="stats-vchart-bar" data-bar-height="' + height + '%" style="height:0%"></div></div>' +
        '<div class="stats-vchart-label">' + labelHtml + '</div>' +
        (r.subText ? '<div class="stats-vchart-sub">' + escapeHtml(r.subText) + '</div>' : '') +
      '</div>';
    }).join('') + '</div></div>';
    container.innerHTML = html;
    // 先让 0 高度与 $0.00 完成一次布局，再一次性同时触发全部柱体与金额动画
    void container.offsetWidth;
    var bars = container.querySelectorAll('.stats-vchart-bar[data-bar-height]');
    var moneyEls = container.querySelectorAll('.stats-vchart-value[data-money-target]');
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      bars.forEach(function (bar) { bar.style.height = bar.getAttribute('data-bar-height'); });
      moneyEls.forEach(function (el) { el.textContent = formatMoney(Number(el.getAttribute('data-money-target'))); });
      return;
    }
    container._barTimers.push(setTimeout(function () {
      bars.forEach(function (bar, i) {
        bar.style.height = bar.getAttribute('data-bar-height');
        var moneyEl = moneyEls[i];
        if (moneyEl) animateMoney(moneyEl, Number(moneyEl.getAttribute('data-money-target')), container, BAR_DURATION_MS);
      });
    }, 60));
  }

  /* ---------- 核心指标卡 ---------- */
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

  function renderOverview(orders, summary) {
    var values = [
      { label: '订单总数', value: formatInt(orders.length) },
      { label: '订单总金额 (USD)', value: formatMoney(summary.amount) },
      { label: '平均订单金额 (USD)', value: formatMoney(orders.length ? summary.amount / orders.length : 0) },
      { label: '产品总件数', value: formatInt(summary.quantity) },
      { label: '运费总额 (USD)', value: formatMoney(summary.freight) },
      { label: '买家数量', value: formatInt(summary.buyers) },
      { label: '覆盖国家/地区', value: formatInt(summary.countries) },
      { label: '产品种类', value: formatInt(summary.productKinds) }
    ];
    els.overviewStats.innerHTML = values.map(function (v, i) {
      var c = OVERVIEW_CARDS[i];
      return '<div class="stat-card">' +
        '<div class="stat-icon ' + c.tone + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + c.icon + '</svg></div>' +
        '<div class="stat-body"><span class="stat-label">' + escapeHtml(v.label) + '</span><strong class="stat-value">' + escapeHtml(v.value) + '</strong></div>' +
      '</div>';
    }).join('');
  }

  /* ---------- 各维度统计 ---------- */
  function computeSummary(orders) {
    var buyers = {}, countries = {}, kinds = {};
    var amount = 0, freight = 0, quantity = 0;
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
    return {
      amount: round2(amount),
      freight: round2(freight),
      quantity: quantity,
      productValue: round2(amount - freight),
      buyers: Object.keys(buyers).length,
      countries: Object.keys(countries).length,
      productKinds: Object.keys(kinds).length,
      avgAmount: orders.length ? round2(amount / orders.length) : 0,
      avgProducts: orders.length ? Math.round((quantity / orders.length) * 100) / 100 : 0
    };
  }

  function computeMonthly(orders) {
    var list = aggregate(orders, function (o) { return String(o.orderDate || '').slice(0, 7); });
    list.sort(function (a, b) { return a.key < b.key ? -1 : (a.key > b.key ? 1 : 0); });
    return list.map(function (m) {
      var parts = m.key.split('-');
      return {
        month: m.key,
        label: parts.length === 2 ? parts[0] + '年' + Number(parts[1]) + '月' : m.key,
        count: m.count,
        amount: m.amount,
        quantity: m.quantity
      };
    });
  }

  function computeStatus(orders) {
    var list = aggregate(orders, function (o) { return o.status; });
    var byKey = {};
    list.forEach(function (it) { byKey[it.key] = it; });
    return STATUS_ORDER.map(function (s) {
      var it = byKey[s] || { count: 0, amount: 0 };
      return {
        status: s,
        label: s,
        count: it.count,
        amount: it.amount,
        tone: statusTone(s)
      };
    });
  }

  function computeLevels(orders, totalAmount) {
    var list = aggregate(orders, function (o) { return o.customerLevel; });
    var byKey = {};
    list.forEach(function (it) { byKey[it.key] = it; });
    return LEVEL_ORDER.concat(Object.keys(byKey).filter(function (k) { return LEVEL_ORDER.indexOf(k) === -1; }))
      .map(function (lv) {
        var it = byKey[lv] || { count: 0, amount: 0 };
        return {
          level: lv,
          label: lv,
          count: it.count,
          amount: it.amount,
          share: formatPct(it.amount, totalAmount)
        };
      })
      .filter(function (it) { return it.count > 0; });
  }

  function computeCountries(orders) {
    return sortByAmount(aggregate(orders, function (o) { return o.country; })).map(function (it) {
      return { country: it.key, label: it.key, count: it.count, amount: it.amount, quantity: it.quantity };
    });
  }

  function computeProducts(orders) {
    var byName = {}, byModel = {};
    orders.forEach(function (o) {
      var date = String(o.orderDate || '');
      (o.products || []).forEach(function (p) {
        var qty = Number(p.quantity || 0);
        var sub = Data.productSubTotal(p);
        var name = p.productName || '未填写';
        var model = p.model || '未填写';
        if (!byName[name]) byName[name] = { label: name, count: 0, quantity: 0, amount: 0, firstDate: date };
        byName[name].count += 1;
        byName[name].quantity += qty;
        byName[name].amount = round2(byName[name].amount + sub);
        if (date && (!byName[name].firstDate || date < byName[name].firstDate)) byName[name].firstDate = date;
        var modelKey = model + '（' + name + '）';
        if (!byModel[modelKey]) byModel[modelKey] = { label: modelKey, count: 0, quantity: 0, amount: 0, firstDate: date };
        byModel[modelKey].count += 1;
        byModel[modelKey].quantity += qty;
        byModel[modelKey].amount = round2(byModel[modelKey].amount + sub);
        if (date && (!byModel[modelKey].firstDate || date < byModel[modelKey].firstDate)) byModel[modelKey].firstDate = date;
      });
    });
    function toList(map) {
      return Object.keys(map).map(function (k) { return map[k]; })
        .sort(function (a, b) {
          return b.amount - a.amount || b.quantity - a.quantity ||
            String(a.firstDate || '').localeCompare(String(b.firstDate || ''));
        });
    }
    return { byName: toList(byName), byModel: toList(byModel) };
  }

  function computeBuyers(orders) {
    var map = {};
    orders.forEach(function (o) {
      var key = o.buyerName || '未填写';
      if (!map[key]) map[key] = { buyerName: key, label: key, country: o.country || '', count: 0, amount: 0 };
      map[key].count += 1;
      map[key].amount = round2(map[key].amount + Number(o.amount || 0));
    });
    return sortByAmount(Object.keys(map).map(function (k) { return map[k]; }));
  }

  /* ---------- 视图渲染 ---------- */
  function renderMonthly(monthly) {
    var isAmount = state.trendMetric === 'amount';
    var totalAmount = monthly.reduce(function (s, m) { return s + m.amount; }, 0);
    var totalCount = monthly.reduce(function (s, m) { return s + m.count; }, 0);
    var rows = monthly.map(function (m) {
      return {
        label: m.label,
        valueText: isAmount ? formatMoney(m.amount) : (m.count + ' 笔订单'),
        subText: (isAmount ? (m.count + ' 笔订单 · ') : (formatMoney(m.amount) + ' · '))
          + '数量 ' + formatInt(m.quantity) + ' 件 · 金额占比 ' + formatPct(m.amount, totalAmount),
        amount: m.amount,
        count: m.count
      };
    });
    renderVerticalBarChart(els.monthlyChart, rows, {
      metric: isAmount ? 'amount' : 'count',
      max: TOP_N,
      emptyText: '暂无月度订单数据'
    });
    var monthTitle = monthly.length >= TOP_N
      ? '按' + (isAmount ? '金额' : '订单量') + ' Top ' + TOP_N + ' 个月'
      : '共 ' + monthly.length + ' 个月';
    insertChartSummary(els.monthlyChart,
      '<p class="stats-chart-summary">' + monthTitle + ' · ' + totalCount + ' 笔订单 · ' +
      '<span class="stats-summary-money">' + formatMoney(0) + '</span></p>', totalAmount);
  }

  function renderStatus(statusRows, totalOrders, totalAmount) {
    var rows = statusRows.map(function (s) {
      return {
        label: s.label,
        valueText: s.count + ' 单',
        subText: formatMoney(s.amount) + ' · 订单占比 ' + formatPct(s.count, totalOrders) + ' · 金额占比 ' + formatPct(s.amount, totalAmount),
        amount: s.amount,
        count: s.count,
        tone: s.tone
      };
    });
    renderBarList(els.statusChart, rows, { metric: 'count', max: 10, emptyText: '暂无状态分布数据' });
  }

  function renderLevels(levelRows, totalOrders) {
    var rows = levelRows.map(function (lv) {
      return {
        label: lv.label,
        valueText: formatMoney(lv.amount),
        subText: lv.count + ' 单 · 订单占比 ' + formatPct(lv.count, totalOrders) + ' · 金额占比 ' + lv.share,
        amount: lv.amount,
        count: lv.count
      };
    });
    renderBarList(els.levelChart, rows, { metric: 'amount', max: 10, emptyText: '暂无客户等级数据' });
  }

  function renderCountries(countryRows, totalAmount) {
    var rows = countryRows.map(function (c) {
      return {
        label: c.label,
        valueText: formatMoney(c.amount),
        subText: c.count + ' 单 · ' + formatInt(c.quantity) + ' 件 · 金额占比 ' + formatPct(c.amount, totalAmount),
        amount: c.amount,
        count: c.count,
        quantity: c.quantity
      };
    });
    renderBarList(els.countryChart, rows, { metric: 'amount', max: 10, emptyText: '暂无国家/地区数据' });
  }

  function renderProducts(productRows) {
    var list = state.productDim === 'model' ? productRows.byModel : productRows.byName;
    var rows = list.map(function (p) {
      return {
        label: p.label,
        valueText: formatMoney(p.amount),
        subText: '售出 ' + formatInt(p.quantity) + ' 件 · 出现在 ' + p.count + ' 条产品明细中',
        amount: p.amount,
        quantity: p.quantity,
        count: p.count
      };
    });
    renderVerticalBarChart(els.productChart, rows, { metric: 'amount', max: TOP_N, emptyText: '暂无产品数据' });
    if (list.length) {
      var topAmount = list.reduce(function (s, p) { return s + Number(p.amount || 0); }, 0);
      var topQuantity = list.reduce(function (s, p) { return s + Number(p.quantity || 0); }, 0);
      insertChartSummary(els.productChart,
        '<p class="stats-chart-summary">销售额 Top ' + Math.min(list.length, TOP_N) + ' · ' +
        '<span class="stats-summary-money">' + formatMoney(0) + '</span> · ' + formatInt(topQuantity) + ' 件</p>', topAmount);
    }
  }

  function renderBuyers(buyerRows, totalAmount) {
    var shown = topN(buyerRows, 'amount');
    var rows = shown.map(function (b) {
      return {
        label: b.label,
        valueText: formatMoney(b.amount),
        subText: b.count + ' 单 · ' + (b.country ? b.country : '未填写国家') +
          ' · 金额占比 ' + formatPct(b.amount, totalAmount),
        amount: b.amount,
        count: b.count
      };
    });
    renderBarList(els.buyerChart, rows, { metric: 'amount', max: TOP_N, emptyText: '暂无买家数据' });
    if (shown.length) {
      var topAmount = shown.reduce(function (s, b) { return s + Number(b.amount || 0); }, 0);
      var topOrders = shown.reduce(function (s, b) { return s + Number(b.count || 0); }, 0);
      insertChartSummary(els.buyerChart,
        '<p class="stats-chart-summary">按金额 Top ' + shown.length + ' 位买家 · ' +
        topOrders + ' 笔订单 · <span class="stats-summary-money">' + formatMoney(0) + '</span></p>', topAmount);
    }
  }

  /* ---------- 汇总与刷新 ---------- */
  function render() {
    var orders = getFilteredOrders();

    var summary = computeSummary(orders);
    var monthlyAll = computeMonthly(orders);
    var monthly = topNAscending(monthlyAll, state.trendMetric === 'amount' ? 'amount' : 'count');
    var statusRows = computeStatus(orders);
    var levelRows = computeLevels(orders, summary.amount);
    var countryRows = computeCountries(orders);
    var productAll = computeProducts(orders);
    var productRows = {
      byName: topNAscending(productAll.byName, 'amount'),
      byModel: topNAscending(productAll.byModel, 'amount')
    };
    var buyerRows = computeBuyers(orders);

    state.report = {
      generatedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      filter: { year: state.year, month: state.month, level: state.level, status: state.status },
      overview: summary,
      orderCount: orders.length,
      monthly: monthly,
      monthlyAll: monthlyAll,
      status: statusRows,
      levels: levelRows,
      countries: countryRows,
      products: productRows,
      buyers: buyerRows
    };

    els.scopeCount.textContent = orders.length + ' 笔订单';
    var scopeParts = [];
    if (state.month) scopeParts.push('订单日期：' + formatMonthLabel(state.month));
    else if (state.year) scopeParts.push('订单日期：' + state.year + '年');
    if (state.level) scopeParts.push('客户等级：' + state.level);
    if (state.status) scopeParts.push('订单状态：' + state.status);
    els.scopeNote.textContent = scopeParts.length
      ? '当前订单筛选：' + scopeParts.join(' · ') + '。'
      : '当前统计全部订单。';

    renderOverview(orders, summary);
    renderMonthly(monthly);
    renderStatus(statusRows, orders.length, summary.amount);
    renderLevels(levelRows, orders.length);
    renderCountries(countryRows, summary.amount);
    renderProducts(productRows);
    renderBuyers(buyerRows, summary.amount);
  }

  function formatMonthLabel(m) {
    var parts = String(m).split('-');
    return parts.length === 2 ? parts[0] + '年' + Number(parts[1]) + '月' : m;
  }

  function buildOptionButtons(group, items, current) {
    return items.map(function (it) {
      var cls = 'stats-option-btn' + (current === it.value ? ' is-active' : '') + (it.empty ? ' is-empty' : '');
      return '<button type="button" class="' + cls + '" data-group="' + group + '" data-value="' + escapeHtml(it.value) + '">' +
        escapeHtml(it.label) + '</button>';
    }).join('');
  }

  function renderFilterOptions() {
    var years = {}, months = {};
    Data.load().forEach(function (o) {
      var d = String(o.orderDate || '');
      var y = d.slice(0, 4);
      var m = d.slice(0, 7);
      if (/^\d{4}$/.test(y)) years[y] = 1;
      if (/^\d{4}-\d{2}$/.test(m)) months[m] = 1;
    });
    var yearList = Object.keys(years).sort();
    if (state.year && yearList.indexOf(state.year) === -1) { state.year = ''; state.month = ''; }
    if (state.month && (!state.year || months[state.month] !== 1)) state.month = '';

    var yearItems = [{ value: '', label: '全部日期' }].concat(yearList.map(function (y) {
      return { value: y, label: y + '年' };
    }));
    var monthItems = [];
    for (var i = 1; i <= 12; i++) {
      var mm = (i < 10 ? '0' : '') + i;
      var key = state.year ? state.year + '-' + mm : '';
      monthItems.push({ value: key, label: i + '月', empty: key ? months[key] !== 1 : true });
    }
    var levelItems = [{ value: '', label: '全部等级' }].concat(LEVEL_ORDER.map(function (lv) {
      return { value: lv, label: lv };
    }));
    var statusItems = [{ value: '', label: '全部状态' }].concat(STATUS_ORDER.map(function (s) {
      return { value: s, label: s };
    }));

    els.monthOptions.innerHTML = buildOptionButtons('year', yearItems, state.year);
    els.monthSubOptions.innerHTML = buildOptionButtons('month', monthItems, state.month);
    els.statsMonthRow.hidden = !state.year;
    els.levelOptions.innerHTML = buildOptionButtons('level', levelItems, state.level);
    els.statusOptions.innerHTML = buildOptionButtons('status', statusItems, state.status);
  }

  function syncFilterActive() {
    els.statsFilterBody.querySelectorAll('.stats-option-btn').forEach(function (btn) {
      var group = btn.getAttribute('data-group');
      var current = group === 'year' ? state.year : (group === 'month' ? state.month : (group === 'level' ? state.level : state.status));
      btn.classList.toggle('is-active', btn.getAttribute('data-value') === current);
    });
    els.statsMonthRow.hidden = !state.year;
  }

  function setTabActive(activeBtn, otherBtn) {
    activeBtn.classList.add('is-active');
    otherBtn.classList.remove('is-active');
  }

  function bindEvents() {

    els.statsFilterBody.addEventListener('click', function (e) {
      var btn = e.target.closest('.stats-option-btn');
      if (!btn) return;
      var group = btn.getAttribute('data-group');
      var value = btn.getAttribute('data-value');
      if (group === 'year') {
        state.year = value;
        state.month = '';
        renderFilterOptions();
      } else if (group === 'month') {
        if (!state.year || !value) return;
        state.month = state.month === value ? '' : value;
      } else if (group === 'level') state.level = value;
      else if (group === 'status') state.status = value;
      syncFilterActive();
      render();
    });
    els.btnResetFilter.addEventListener('click', function () {
      state.year = '';
      state.month = '';
      state.level = '';
      state.status = '';
      renderFilterOptions();
      syncFilterActive();
      render();
    });

    function switchTrend(metric, activeBtn, otherBtn) {
      state.trendMetric = metric;
      setTabActive(activeBtn, otherBtn);
      if (state.report) {
        state.report.monthly = topNAscending(state.report.monthlyAll, metric);
        renderMonthly(state.report.monthly);
      }
    }
    els.btnTrendAmount.addEventListener('click', function () {
      switchTrend('amount', els.btnTrendAmount, els.btnTrendCount);
    });
    els.btnTrendCount.addEventListener('click', function () {
      switchTrend('count', els.btnTrendCount, els.btnTrendAmount);
    });
    els.btnProductName.addEventListener('click', function () {
      state.productDim = 'name';
      setTabActive(els.btnProductName, els.btnProductModel);
      renderProducts(state.report.products);
    });
    els.btnProductModel.addEventListener('click', function () {
      state.productDim = 'model';
      setTabActive(els.btnProductModel, els.btnProductName);
      renderProducts(state.report.products);
    });
  }

  function init() {
    renderFilterOptions();
    bindEvents();
    render();
    window.OrderTheme.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
