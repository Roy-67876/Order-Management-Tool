/* 统一自定义下拉：保留原生 select 的数据接口，替换展开浮层为 HTML 列表 */
(function () {
  'use strict';

  var controls = [];
  var nativeValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

  function closeAll(except) {
    controls.forEach(function (c) {
      if (c !== except) setOpen(c, false);
    });
  }

  function setOpen(ctrl, open) {
    ctrl.open = open;
    ctrl.list.hidden = !open;
    ctrl.trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function sync(ctrl) {
    var select = ctrl.select;
    var text = '';
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].selected) {
        text = select.options[i].textContent;
        break;
      }
    }
    ctrl.triggerText.textContent = text;
    Array.prototype.forEach.call(ctrl.list.children, function (li) {
      li.classList.toggle('selected', li.getAttribute('data-value') === select.value);
    });
  }

  function buildOptions(ctrl) {
    var select = ctrl.select;
    ctrl.list.innerHTML = '';
    Array.prototype.forEach.call(select.options, function (option) {
      var li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('data-value', option.value);
      li.textContent = option.textContent;
      if (option.hidden) li.hidden = true;
      ctrl.list.appendChild(li);
    });
    sync(ctrl);
  }

  function choose(ctrl, value) {
    nativeValue.set.call(ctrl.select, value);
    sync(ctrl);
    setOpen(ctrl, false);
    var evt = document.createEvent('Event');
    evt.initEvent('change', true, false);
    ctrl.select.dispatchEvent(evt);
  }

  function enhance(select) {
    if (select.getAttribute('data-custom-select') === 'ready') return;
    select.setAttribute('data-custom-select', 'ready');

    var wrap = document.createElement('div');
    // 分页的「每页条数」向上展开（上拉），并保持原有悬停效果
    wrap.className = 'combo custom-select' + (select.id === 'pageSize' ? ' combo-dropup' : ' combo-level');

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (select.getAttribute('aria-label')) {
      trigger.setAttribute('aria-label', select.getAttribute('aria-label'));
    }

    var text = document.createElement('span');
    text.className = 'custom-select-text';
    trigger.appendChild(text);

    var list = document.createElement('ul');
    list.className = 'combo-list';
    list.setAttribute('role', 'listbox');
    list.hidden = true;

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(trigger);
    wrap.appendChild(list);
    wrap.appendChild(select);
    select.hidden = true;

    var ctrl = { select: select, wrap: wrap, trigger: trigger, triggerText: text, list: list, open: false };
    controls.push(ctrl);

    Object.defineProperty(select, 'value', {
      configurable: true,
      get: function () { return nativeValue.get.call(this); },
      set: function (v) {
        nativeValue.set.call(this, v);
        if (ctrl) sync(ctrl);
      }
    });

    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      var willOpen = !ctrl.open;
      closeAll(ctrl);
      setOpen(ctrl, willOpen);
    });

    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        closeAll(ctrl);
        setOpen(ctrl, true);
      } else if (e.key === 'Escape') {
        setOpen(ctrl, false);
      }
    });

    list.addEventListener('click', function (e) {
      var li = e.target.closest('li[data-value]');
      if (!li || li.hidden) return;
      e.stopPropagation();
      choose(ctrl, li.getAttribute('data-value'));
    });

    if (window.MutationObserver) {
      var observer = new MutationObserver(function () { buildOptions(ctrl); });
      observer.observe(select, { childList: true, subtree: true, characterData: true });
    }

    buildOptions(ctrl);
  }

  function init() {
    document.querySelectorAll('select').forEach(enhance);
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.custom-select')) closeAll();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAll();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.OrderCustomSelect = { init: init, refresh: function () { document.querySelectorAll('select').forEach(enhance); } };
})();
