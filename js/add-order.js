/**
 * 新增订单页面 - 独立表单逻辑（与列表页共用 data.js / style.css）
 */
(function () {
  'use strict';

  var Data = window.OrderData;

  var $ = function (id) { return document.getElementById(id); };

  var els = {
    btnCancel: $('btnCancel'),
    btnTheme: $('btnTheme'),
    pageTitle: $('pageTitle'),
    fEditOrderNo: $('fEditOrderNo'),
    orderForm: $('orderForm'),
    btnSubmit: $('btnSubmit'),
    formError: $('formError'),
    productList: $('productList'),
    btnAddProduct: $('btnAddProduct'),
    fProductsSubtotal: $('fProductsSubtotal'),
    fFreightDisplay: $('fFreightDisplay'),
    fAmount: $('fAmount'),
    countryComboList: $('countryComboList'),
    noticeBar: $('noticeBar'),
    noticeText: $('noticeText'),
    btnNoticeClose: $('btnNoticeClose')
  };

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

  function showFormError(msg) {
    els.formError.textContent = msg;
    els.formError.hidden = !msg;
  }

  var noticeTimer = null;
  function showNotice(message, type) {
    els.noticeText.textContent = message;
    els.noticeBar.className = 'notice-bar' + (type ? ' ' + type : '');
    els.noticeBar.hidden = false;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { els.noticeBar.hidden = true; }, 6000);
  }

  /* ---------- 下拉选项 ---------- */
  function initCountryOptions() {
    var orders = Data.load();
    var merged = {};
    Data.COUNTRIES.concat(orders.map(function (o) { return o.country; })).forEach(function (c) {
      var name = String(c || '').trim();
      if (name) merged[name] = true;
    });
    var names = Object.keys(merged).sort(function (a, b) { return a.localeCompare(b, 'zh-CN'); });
    els.countryComboList.innerHTML = names.length
      ? names.map(function (n) { return '<li role="option" data-value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</li>'; }).join('')
      : '<li class="combo-empty">暂无选项</li>';
  }

  function initProductOptions() {
    var orders = Data.load();
    var merged = {};
    var fromOrders = orders.reduce(function (arr, o) {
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

  /* ---------- 统一下拉组件（事件委托） ---------- */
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

  /* ---------- 提交 ---------- */
  function handleSubmit(e) {
    e.preventDefault();
    var f = els.orderForm.elements;
    var order = {
      orderNo: f.orderNo.value.trim().replace(/^ALI-/i, ''),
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

    var orders = Data.load();
    var editingNo = els.fEditOrderNo.value;
    var selfIdx = editingNo
      ? orders.findIndex(function (o) { return o.orderNo === editingNo; })
      : -1;
    var duplicate = orders.some(function (o, idx) {
      return idx !== selfIdx && o.orderNo.toLowerCase() === order.orderNo.toLowerCase();
    });
    if (duplicate) {
      showFormError('订单号「' + order.orderNo + '」已存在，请使用唯一订单号');
      return;
    }

    var oldOrder = selfIdx !== -1 ? orders[selfIdx] : null;
    if (selfIdx !== -1) {
      orders[selfIdx] = order;
    } else {
      orders.unshift(order);
    }
    if (!Data.save(orders)) {
      showFormError('本地保存失败，请检查浏览器存储权限');
      return;
    }
    Data.recordHistory(oldOrder ? '修改' : '新增', order, oldOrder);
    var flag = selfIdx !== -1 ? 'updated' : 'added';
    window.location.href = 'index.html?' + flag + '=' + encodeURIComponent(order.orderNo);
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    initCombos();
    els.btnCancel.addEventListener('click', function () { window.location.href = 'index.html'; });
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
  }

  /* ---------- 编辑模式初始化 ---------- */
  function getEditOrderNo() {
    try {
      var match = window.location.search.match(/[?&]edit=([^&]*)/);
      return match ? decodeURIComponent(match[1]) : '';
    } catch (e) {
      return '';
    }
  }

  function fillEditForm(orderNo) {
    var orders = Data.load();
    var order = orders.find(function (o) { return o.orderNo === orderNo; });
    if (!order) {
      showNotice('未找到订单「' + orderNo + '」，已切换为新增模式', 'error');
      return false;
    }
    els.pageTitle.textContent = '修改订单';
    els.btnSubmit.textContent = '保存修改';
    document.title = '修改订单 - 订单管理工作台';
    els.fEditOrderNo.value = order.orderNo;
    var f = els.orderForm.elements;
    f.orderNo.value = order.orderNo;
    f.orderDate.value = order.orderDate || Data.today();
    f.customerLevel.value = order.customerLevel;
    f.buyerName.value = order.buyerName;
    f.country.value = order.country;
    f.freight.value = order.freight != null ? order.freight : 0;
    var statusInput = els.orderForm.querySelector('input[name="status"][value="' + (order.status || Data.STATUSES[0]) + '"]');
    if (statusInput) statusInput.checked = true;
    els.productList.innerHTML = '';
    (order.products && order.products.length ? order.products : [{}]).forEach(function (p) {
      addProductRow(p);
    });
    return true;
  }

  /* ---------- 初始化 ---------- */
  window.OrderTheme.init();
  initCountryOptions();
  initProductOptions();
  bindEvents();
  var editNo = getEditOrderNo();
  var isEdit = editNo ? fillEditForm(editNo) : false;
  if (!isEdit) {
    els.orderForm.elements.orderDate.value = Data.today();
    els.orderForm.elements.freight.value = '0';
    addProductRow();
  }
  setTimeout(function () { $('fBuyerName').focus(); }, 30);
})();
