/**
 * 订单数据源与本地存储
 * 订单字段：orderNo, orderDate, customerLevel, buyerName, country, freight, amount, status, products[]
 * 产品字段：productName, model, productId, unitPrice, quantity
 * 订单金额 = 所有产品小计(单价 × 数量)之和 + 运费
 */
window.OrderData = (function () {
  'use strict';

  var STORAGE_KEY = 'ali_order_follow_up_orders_v5';
  var HISTORY_KEY = 'ali_order_follow_up_history_v1';
  var MAX_HISTORY = 100;
  var TRASH_KEY = 'ali_order_follow_up_trash_v1';
  var MAX_TRASH = 100;

  var LEVELS = ['L1', 'L2', 'L3', 'L4', '其他'];

  // 旧等级 → 新等级映射，用于迁移本地已有数据
  var LEVEL_MAP = { 'VIP': 'L1', 'A级': 'L2', 'B级': 'L3', 'C级': 'L4' };

  function migrateLevel(level) {
    return LEVEL_MAP[level] || level;
  }

  var PRODUCTS = ['产品A', '产品B', '产品C', '产品D', '产品E', '产品F', '产品G', '产品H', '产品I', '产品J'];

  // 产品型号：对应字母 + 6 位数字，同一产品在全站保持唯一型号
  var PRODUCT_MODEL_MAP = {
    '产品A': 'A256796', '产品B': 'B404647', '产品C': 'C485157', '产品D': 'D215226',
    '产品E': 'E298778', '产品F': 'F369068', '产品G': 'G366834',
    '产品H': 'H538412', '产品I': 'I741936', '产品J': 'J629583'
  };
  // 旧示例型号 → 新型号，用于自动迁移本地已有数据与历史文本
  var LEGACY_MODEL_MAP = {
    'KD7056': 'A256796', 'KD8090': 'D215226', 'ES-320': 'C485157',
    'WS-863': 'E298778', 'NOZ-05': 'F369068', 'WS-952': 'G366834'
  };
  function migrateModel(productName, model) {
    var m = String(model == null ? '' : model).trim();
    return LEGACY_MODEL_MAP[m] || m;
  }
  function migrateDetailModels(text) {
    var s = String(text == null ? '' : text);
    Object.keys(LEGACY_MODEL_MAP).forEach(function (oldModel) {
      s = s.split(oldModel).join(LEGACY_MODEL_MAP[oldModel]);
    });
    return s;
  }

  var STATUSES = ['确认中', '待支付', '待发货', '运输中', '已完成', '已关闭'];

  // 仅将历史旧品名迁移到产品A~J；自由输入的新品名原样保留
  var PRODUCT_MAP = {
    '热风枪': '产品A', '电烙铁套装': '产品C', '工业热风枪': '产品D',
    '焊台': '产品E', '热风枪配件': '产品F', '精密焊台': '产品A'
  };
  function migrateProduct(name) {
    return PRODUCT_MAP[name] || name;
  }

  // 全球国家（联合国 193 个会员国 + 观察员国及常用联系国，中文译名）
  var COUNTRIES = [
    // 亚洲
    '阿富汗', '亚美尼亚', '阿塞拜疆', '巴林', '孟加拉国', '不丹', '文莱', '柬埔寨',
    '中国', '格鲁吉亚', '印度', '印度尼西亚', '伊朗', '伊拉克', '以色列', '日本',
    '约旦', '哈萨克斯坦', '科威特', '老挝', '黎巴嫩', '马来西亚', '马尔代夫', '蒙古',
    '缅甸', '尼泊尔', '朝鲜', '阿曼', '巴基斯坦', '巴勒斯坦', '菲律宾', '卡塔尔',
    '沙特阿拉伯', '新加坡', '韩国', '斯里兰卡', '叙利亚', '塔吉克斯坦', '泰国', '东帝汶',
    '土耳其', '土库曼斯坦', '阿联酋', '乌兹别克斯坦', '越南', '也门',
    // 欧洲
    '阿尔巴尼亚', '安道尔', '奥地利', '白俄罗斯', '比利时', '波黑', '保加利亚', '克罗地亚',
    '塞浦路斯', '捷克', '丹麦', '爱沙尼亚', '芬兰', '法国', '德国', '希腊',
    '匈牙利', '冰岛', '爱尔兰', '意大利', '拉脱维亚', '列支敦士登', '立陶宛', '卢森堡',
    '马耳他', '摩尔多瓦', '摩纳哥', '黑山', '荷兰', '北马其顿', '挪威', '波兰',
    '葡萄牙', '罗马尼亚', '俄罗斯', '圣马力诺', '塞尔维亚', '斯洛伐克', '斯洛文尼亚', '西班牙',
    '瑞典', '瑞士', '乌克兰', '英国', '梵蒂冈',
    // 非洲
    '阿尔及利亚', '安哥拉', '贝宁', '博茨瓦纳', '布基纳法索', '布隆迪', '佛得角', '喀麦隆',
    '中非', '乍得', '科摩罗', '刚果（布）', '刚果（金）', '科特迪瓦', '吉布提', '埃及',
    '赤道几内亚', '厄立特里亚', '斯威士兰', '埃塞俄比亚', '加蓬', '冈比亚', '加纳', '几内亚',
    '几内亚比绍', '肯尼亚', '莱索托', '利比里亚', '利比亚', '马达加斯加', '马拉维', '马里',
    '毛里塔尼亚', '毛里求斯', '摩洛哥', '莫桑比克', '纳米比亚', '尼日尔', '尼日利亚', '卢旺达',
    '圣多美和普林西比', '塞内加尔', '塞舌尔', '塞拉利昂', '索马里', '南非', '南苏丹', '苏丹',
    '坦桑尼亚', '多哥', '突尼斯', '乌干达', '赞比亚', '津巴布韦',
    // 北美洲
    '安提瓜和巴布达', '巴哈马', '巴巴多斯', '伯利兹', '加拿大', '哥斯达黎加', '古巴', '多米尼克',
    '多米尼加', '萨尔瓦多', '格林纳达', '危地马拉', '海地', '洪都拉斯', '牙买加', '墨西哥',
    '尼加拉瓜', '巴拿马', '圣基茨和尼维斯', '圣卢西亚', '圣文森特和格林纳丁斯', '特立尼达和多巴哥', '美国',
    // 南美洲
    '阿根廷', '玻利维亚', '巴西', '智利', '哥伦比亚', '厄瓜多尔', '圭亚那', '巴拉圭',
    '秘鲁', '苏里南', '乌拉圭', '委内瑞拉',
    // 大洋洲
    '澳大利亚', '斐济', '基里巴斯', '马绍尔群岛', '密克罗尼西亚', '瑙鲁', '新西兰', '帕劳',
    '巴布亚新几内亚', '萨摩亚', '所罗门群岛', '汤加', '图瓦卢', '瓦努阿图',
    // 其他联系国/地区
    '库克群岛', '纽埃'
  ];

  // 示例订单共 36 笔：2024、2025、2026 年 1~12 月每月各 1 笔
  var INITIAL_ORDERS_RAW = [
    { orderNo: '2024-1001', orderDate: '2024-01-06', customerLevel: 'L1', buyerName: 'Michael Carter',    country: '美国',       productName: '产品A', model: 'A256796', productId: '668901234', amount: 12850.00, status: '已完成' },
    { orderNo: '2024-1002', orderDate: '2024-02-08', customerLevel: 'L2', buyerName: 'Hans Müller',       country: '德国',       productName: '产品B', model: 'B404647', productId: '668901234', amount: 6420.50,  status: '运输中' },
    { orderNo: '2024-1003', orderDate: '2024-03-11', customerLevel: 'L2', buyerName: 'Emma Wilson',       country: '英国',       productName: '产品C', model: 'C485157', productId: '668902011', amount: 3890.00,  status: '待发货' },
    { orderNo: '2024-1004', orderDate: '2024-04-14', customerLevel: 'L1', buyerName: 'Satoshi Tanaka',    country: '克罗地亚',   productName: '产品D', model: 'D215226', productId: '668903456', amount: 21500.00, status: '已完成' },
    { orderNo: '2024-1005', orderDate: '2024-05-09', customerLevel: 'L3', buyerName: 'Lucas Bernard',     country: '法国',       productName: '产品E', model: 'E298778', productId: '668904102', amount: 1750.80,  status: '待支付' },
    { orderNo: '2024-1006', orderDate: '2024-06-17', customerLevel: 'L4', buyerName: 'Carlos Silva',      country: '巴西',       productName: '产品F', model: 'F369068', productId: '668905778', amount: 460.00,   status: '已关闭' },
    { orderNo: '2024-1007', orderDate: '2024-07-21', customerLevel: 'L2', buyerName: 'Olivia Bennett',    country: '澳大利亚',   productName: '产品G', model: 'G366834', productId: '668901234', amount: 8120.00,  status: '运输中' },
    { orderNo: '2024-1008', orderDate: '2024-08-12', customerLevel: 'L3', buyerName: 'Kim Min-jun',       country: '韩国',       productName: '产品H', model: 'H538412', productId: '668906339', amount: 2980.00,  status: '确认中' },
    { orderNo: '2024-1009', orderDate: '2024-09-05', customerLevel: 'L1', buyerName: 'James Anderson',    country: '加拿大',     productName: '产品I', model: 'I741936', productId: '668903456', amount: 18760.00, status: '待发货' },
    { orderNo: '2024-1010', orderDate: '2024-10-19', customerLevel: 'L4', buyerName: 'Rajesh Patel',      country: '印度',       productName: '产品J', model: 'J629583', productId: '668902011', amount: 720.00,   status: '已关闭' },
    { orderNo: '2024-1011', orderDate: '2024-11-23', customerLevel: 'L3', buyerName: 'Sofia Rossi',       country: '意大利',     productName: '产品A', model: 'A256796', productId: '668901234', amount: 3360.00,  status: '待支付' },
    { orderNo: '2024-1012', orderDate: '2024-12-15', customerLevel: 'L2', buyerName: 'Ahmed Al-Farsi',    country: '阿联酋',     productName: '产品B', model: 'B404647', productId: '668904102', amount: 5490.00,  status: '已完成' },
    { orderNo: '2025-1001', orderDate: '2025-01-09', customerLevel: 'L2', buyerName: 'Robert Brown',      country: '美国',       productName: '产品F', model: 'F369068', productId: '668906339', amount: 4120.00,  status: '运输中' },
    { orderNo: '2025-1002', orderDate: '2025-02-16', customerLevel: 'L3', buyerName: 'Anna Schmidt',      country: '德国',       productName: '产品G', model: 'G366834', productId: '668901234', amount: 2360.50,  status: '确认中' },
    { orderNo: '2025-1003', orderDate: '2025-03-22', customerLevel: '其他', buyerName: 'Mohammed Ali',    country: '沙特阿拉伯', productName: '产品H', model: 'H538412', productId: '668901234', amount: 980.00,   status: '待支付' },
    { orderNo: '2025-1004', orderDate: '2025-04-11', customerLevel: 'L1', buyerName: 'Jennifer Lee',      country: '澳大利亚',   productName: '产品D', model: 'D215226', productId: '668903456', amount: 15600.00, status: '待发货' },
    { orderNo: '2025-1005', orderDate: '2025-05-25', customerLevel: 'L4', buyerName: 'David Martínez',    country: '墨西哥',     productName: '产品E', model: 'E298778', productId: '668904102', amount: 1340.00,  status: '已完成' },
    { orderNo: '2025-1006', orderDate: '2025-06-08', customerLevel: 'L2', buyerName: 'Chloe Martin',      country: '法国',       productName: '产品B', model: 'B404647', productId: '668902011', amount: 5280.00,  status: '确认中' },
    { orderNo: '2025-1007', orderDate: '2025-07-14', customerLevel: 'L3', buyerName: 'Hiroshi Sato',      country: '克罗地亚',   productName: '产品C', model: 'C485157', productId: '668903456', amount: 7650.00,  status: '运输中' },
    { orderNo: '2025-1008', orderDate: '2025-08-19', customerLevel: '其他', buyerName: 'Linda Chen',      country: '新加坡',     productName: '产品I', model: 'I741936', productId: '668906339', amount: 1880.00,  status: '已关闭' },
    { orderNo: '2025-1009', orderDate: '2025-09-27', customerLevel: 'L1', buyerName: 'Daniel Foster',     country: '加拿大',     productName: '产品J', model: 'J629583', productId: '668902011', amount: 14250.00, status: '已完成' },
    { orderNo: '2025-1010', orderDate: '2025-10-13', customerLevel: 'L3', buyerName: 'Isabella Costa',    country: '葡萄牙',     productName: '产品A', model: 'A256796', productId: '668901234', amount: 2640.00,  status: '待发货' },
    { orderNo: '2025-1011', orderDate: '2025-11-04', customerLevel: 'L2', buyerName: 'Noah Williams',     country: '英国',       productName: '产品E', model: 'E298778', productId: '668904102', amount: 4580.00,  status: '运输中' },
    { orderNo: '2025-1012', orderDate: '2025-12-20', customerLevel: 'L4', buyerName: 'Mei Lin',           country: '新加坡',     productName: '产品F', model: 'F369068', productId: '668905778', amount: 610.00,   status: '已关闭' },
    { orderNo: '2026-1001', orderDate: '2026-01-01', customerLevel: 'L1', buyerName: 'Michael Carter',    country: '美国',       productName: '产品A', model: 'A256796', productId: '668901234', amount: 12850.00, status: '已完成' },
    { orderNo: '2026-1002', orderDate: '2026-02-02', customerLevel: 'L2', buyerName: 'Hans Müller',       country: '德国',       productName: '产品B', model: 'B404647', productId: '668901234', amount: 6420.50,  status: '运输中' },
    { orderNo: '2026-1003', orderDate: '2026-03-03', customerLevel: 'L2', buyerName: 'Emma Wilson',       country: '英国',       productName: '产品C', model: 'C485157', productId: '668902011', amount: 3890.00,  status: '待发货' },
    { orderNo: '2026-1004', orderDate: '2026-04-04', customerLevel: 'L1', buyerName: 'Satoshi Tanaka',    country: '克罗地亚',   productName: '产品D', model: 'D215226', productId: '668903456', amount: 21500.00, status: '已完成' },
    { orderNo: '2026-1005', orderDate: '2026-05-05', customerLevel: 'L3', buyerName: 'Lucas Bernard',     country: '法国',       productName: '产品E', model: 'E298778', productId: '668904102', amount: 1750.80,  status: '待支付' },
    { orderNo: '2026-1006', orderDate: '2026-06-06', customerLevel: 'L4', buyerName: 'Carlos Silva',      country: '巴西',       productName: '产品F', model: 'F369068', productId: '668905778', amount: 460.00,   status: '已关闭' },
    { orderNo: '2026-1007', orderDate: '2026-07-07', customerLevel: 'L2', buyerName: 'Olivia Bennett',    country: '澳大利亚',   productName: '产品G', model: 'G366834', productId: '668901234', amount: 8120.00,  status: '运输中' },
    { orderNo: '2026-1008', orderDate: '2026-08-08', customerLevel: 'L3', buyerName: 'Kim Min-jun',       country: '韩国',       productName: '产品I', model: 'I741936', productId: '668906339', amount: 2980.00,  status: '确认中' },
    { orderNo: '2026-1009', orderDate: '2026-09-09', customerLevel: 'L1', buyerName: 'James Anderson',    country: '加拿大',     productName: '产品B', model: 'B404647', productId: '668903456', amount: 18760.00, status: '待发货' },
    { orderNo: '2026-1010', orderDate: '2026-10-10', customerLevel: 'L4', buyerName: 'Rajesh Patel',      country: '印度',       productName: '产品J', model: 'J629583', productId: '668902011', amount: 720.00,   status: '已关闭' },
    { orderNo: '2026-1011', orderDate: '2026-11-11', customerLevel: 'L3', buyerName: 'Sofia Rossi',       country: '意大利',     productName: '产品H', model: 'H538412', productId: '668901234', amount: 3360.00,  status: '待支付' },
    { orderNo: '2026-1012', orderDate: '2026-12-12', customerLevel: 'L2', buyerName: 'Ahmed Al-Farsi',    country: '阿联酋',     productName: '产品E', model: 'E298778', productId: '668904102', amount: 5490.00,  status: '已完成' }
  ];

  // 部分示例订单包含多个产品，直观展示「一个订单多个产品」
  var MULTI_PRODUCTS = {
    '2024-1002': [
      { productName: '产品B', model: 'B404647', productId: '668901234', unitPrice: 320.00, quantity: 15 },
      { productName: '产品C', model: 'C485157', productId: '668902011', unitPrice: 210.00, quantity: 8 }
    ],
    '2024-1009': [
      { productName: '产品I', model: 'I741936', productId: '668903456', unitPrice: 880.00, quantity: 20 },
      { productName: '产品H', model: 'H538412', productId: '668906339', unitPrice: 290.00, quantity: 10 }
    ],
    '2025-1001': [
      { productName: '产品F', model: 'F369068', productId: '668906339', unitPrice: 180.00, quantity: 20 },
      { productName: '产品J', model: 'J629583', productId: '668902011', unitPrice: 360.00, quantity: 8 }
    ],
    '2025-1004': [
      { productName: '产品D', model: 'D215226', productId: '668903456', unitPrice: 1100.00, quantity: 10 },
      { productName: '产品A', model: 'A256796', productId: '668901234', unitPrice: 460.00, quantity: 10 }
    ],
    '2026-1001': [
      { productName: '产品A', model: 'A256796', productId: '668901234', unitPrice: 480.00, quantity: 20 },
      { productName: '产品H', model: 'H538412', productId: '668902011', unitPrice: 290.00, quantity: 10 }
    ],
    '2026-1004': [
      { productName: '产品D', model: 'D215226', productId: '668903456', unitPrice: 1250.00, quantity: 12 },
      { productName: '产品F', model: 'F369068', productId: '668905778', unitPrice: 180.00, quantity: 15 },
      { productName: '产品A', model: 'A256796', productId: '668901234', unitPrice: 450.00, quantity: 10 }
    ],
    '2026-1009': [
      { productName: '产品B', model: 'B404647', productId: '668903456', unitPrice: 980.00, quantity: 15 },
      { productName: '产品G', model: 'G366834', productId: '668906339', unitPrice: 340.00, quantity: 12 }
    ],
    '2026-1012': [
      { productName: '产品E', model: 'E298778', productId: '668904102', unitPrice: 220.00, quantity: 20 },
      { productName: '产品I', model: 'I741936', productId: '668903456', unitPrice: 390.00, quantity: 8 }
    ]
  };

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function productSubTotal(p) {
    return round2(Number(p.unitPrice || 0) * Number(p.quantity || 0));
  }

  function calcAmount(order) {
    var sum = (order.products || []).reduce(function (s, p) { return s + productSubTotal(p); }, 0);
    return round2(sum + Number(order.freight || 0));
  }

  // 将单条产品规范化；无效返回 null
  function normalizeProduct(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = String(raw.productName == null ? '' : raw.productName).trim().slice(0, 50);
    var model = String(raw.model == null ? '' : raw.model).trim().slice(0, 50);
    var pid = String(raw.productId == null ? '' : raw.productId).trim().slice(0, 50);
    var u = Number(raw.unitPrice), q = Number(raw.quantity);
    if (!name || !model || !pid || isNaN(u) || u < 0 || isNaN(q) || q < 0 || Math.floor(q) !== q) return null;
    return {
      productName: migrateProduct(name),
      model: migrateModel(migrateProduct(name), model),
      productId: pid,
      unitPrice: round2(u),
      quantity: q
    };
  }

  // 统一规范化订单（兼容多产品新格式与单产品旧格式），无效返回 null
  function normalizeOrder(raw, index) {
    if (!raw || typeof raw !== 'object') return null;
    var base = ['orderNo', 'customerLevel', 'buyerName', 'country'];
    var order = {};
    for (var i = 0; i < base.length; i++) {
      var v = raw[base[i]];
      if (v === undefined || v === null || String(v).trim() === '') return null;
      var val = String(v).trim();
      if (base[i] === 'customerLevel') val = migrateLevel(val);
      order[base[i]] = val;
    }
    // 统一去掉订单号开头的 ALI- 前缀（兼容历史数据/旧 JSON 导入）
    order.orderNo = order.orderNo.replace(/^ALI-/i, '');
    if (!order.orderNo) return null;

    var products = [];
    if (Array.isArray(raw.products)) {
      raw.products.forEach(function (p) {
        var np = normalizeProduct(p);
        if (np) products.push(np);
      });
    }
    // 旧格式（扁平单产品字段）迁移
    if (products.length === 0 && raw.productName && raw.model && raw.productId) {
      var u = raw.unitPrice, q = raw.quantity;
      if (u === undefined || u === null || u === '' || q === undefined || q === null || q === '' ||
          isNaN(Number(u)) || isNaN(Number(q)) || Number(u) < 0 || Number(q) < 0 || Math.floor(Number(q)) !== Number(q)) {
        // 仅有总额时按金额派生单价/数量/运费
        var amt = Number(raw.amount);
        if (isNaN(amt) || amt < 0) return null;
        var qty = [1, 2, 5, 10][(index || 0) % 4];
        u = round2(amt * 0.95 / qty);
        q = qty;
      }
      var legacy = normalizeProduct({
        productName: raw.productName, model: raw.model, productId: raw.productId,
        unitPrice: u, quantity: q
      });
      if (legacy) products.push(legacy);
    }
    if (products.length === 0) return null;
    order.products = products;

    var freight = (raw.freight === undefined || raw.freight === null || raw.freight === '' || isNaN(Number(raw.freight)) || Number(raw.freight) < 0)
      ? 0 : round2(raw.freight);
    order.freight = freight;
    order.amount = calcAmount(order);

    var importedStatus = raw.status === undefined || raw.status === null ? '' : String(raw.status).trim();
    order.status = STATUSES.indexOf(importedStatus) !== -1 ? importedStatus : STATUSES[0];
    var importedDate = raw.orderDate === undefined || raw.orderDate === null ? '' : String(raw.orderDate).trim();
    order.orderDate = /^\d{4}-\d{2}-\d{2}$/.test(importedDate) ? importedDate : today();
    return order;
  }

  function buildInitialOrders() {
    return INITIAL_ORDERS_RAW.map(function (r, i) {
      var extra = MULTI_PRODUCTS[r.orderNo];
      var products;
      var freight;
      if (extra) {
        products = clone(extra);
        freight = 120.00;
      } else {
        var qty = [1, 2, 5, 10][i % 4];
        var unit = round2((Number(r.amount) * 0.95) / qty);
        freight = round2(Number(r.amount) - unit * qty);
        products = [{
          productName: r.productName,
          model: r.model,
          productId: r.productId,
          unitPrice: unit,
          quantity: qty
        }];
      }
      var order = {
        orderNo: r.orderNo,
        orderDate: r.orderDate,
        customerLevel: r.customerLevel,
        buyerName: r.buyerName,
        country: r.country,
        status: r.status,
        products: products,
        freight: freight
      };
      order.amount = calcAmount(order);
      return order;
    });
  }

  var INITIAL_ORDERS = buildInitialOrders();

  function clone(list) {
    return JSON.parse(JSON.stringify(list));
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return clone(INITIAL_ORDERS);
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return clone(INITIAL_ORDERS);
      var seen = {};
      var unique = [];
      parsed.forEach(function (o, i) {
        var normalized = normalizeOrder(o, i);
        if (!normalized) return;
        // 按订单号（忽略大小写）去重，保证加载的数据订单号唯一
        var key = normalized.orderNo.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        unique.push(normalized);
      });
      return unique;
    } catch (e) {
      return clone(INITIAL_ORDERS);
    }
  }

  function save(orders) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
      return true;
    } catch (e) {
      return false;
    }
  }

  function reset() {
    var data = clone(INITIAL_ORDERS);
    save(data);
    return data;
  }

  /* ---------- 操作历史（最近 100 次新增/删除/修改） ---------- */
  function formatTime(d) {
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }

  var SIMPLE_ACTION_TEXT = { '新增': '新增了订单', '删除': '删除了订单', '恢复': '恢复了订单' };
  function simpleActionDetail(action, orderNo) {
    var verb = SIMPLE_ACTION_TEXT[action];
    return verb ? verb + ' ' + (orderNo || '') : '';
  }

  // 50 条操作历史示例数据（基于示例订单生成，最新在前）
  function buildInitialHistory() {
    var actions = ['新增', '修改', '新增', '删除', '修改', '恢复', '修改', '新增', '修改', '删除'];
    var sampleEditDetails = [
      '修改了订单状态：运输中 → 已完成；修改了产品（产品1）：产品B → 产品A',
      '修改了订单状态：确认中 → 待发货；修改了单价（产品1）：$480.00 → $520.00',
      '修改了产品（产品1）：产品A → 产品B；修改了数量（产品1）：10 → 20；修改了订单金额：$4,800.00 → $10,400.00',
      '修改了订单号：2026-1008 → 2026-1008-A；修改了买家名字：Emma Wilson → Emma Wilson Jr.',
      '修改了运费：$0.00 → $120.00；修改了订单金额：$3,890.00 → $4,010.00',
      '修改了国家/地区：美国 → 加拿大；修改了客户等级：L3 → L2',
      '修改了型号（产品1）：A256796 → D215226；修改了产品ID（产品1）：668901234 → 668903456',
      '新增了产品2：产品C（C485157）；修改了订单金额：$4,800.00 → $7,700.00',
      '删除了产品2：产品B（B404647）；修改了订单金额：$9,720.00 → $6,800.00',
      '修改了单价（产品1）：$480.00 → $520.00；修改了数量（产品1）：10 → 20；修改了订单金额：$4,800.00 → $10,400.00',
      '修改了订单状态：待支付 → 已关闭；修改了订单金额：$1,750.80 → $0.00',
      '修改了产品（产品1）：产品D → 产品E；修改了单价（产品1）：$1,250.00 → $1,100.00',
      '修改了订单状态：确认中 → 待发货；修改了运费：$0.00 → $120.00',
      '修改了客户等级：L2 → L1；修改了国家/地区：德国 → 克罗地亚',
      '修改了数量（产品1）：20 → 50；修改了订单金额：$9,600.00 → $24,000.00',
      '修改了产品（产品1）：产品B → 产品A；修改了型号（产品1）：B404647 → A256796',
      '新增了产品2：产品F（F369068）；修改了单价（产品1）：$980.00 → $1,050.00',
      '修改了订单状态：运输中 → 已完成；修改了产品（产品1）：产品C → 产品A；修改了数量（产品1）：12 → 10'
    ];
    var base = Date.now();
    var list = [];
    var offsetMs = 0;
    var editIdx = 0;
    for (var i = 0; i < 50; i++) {
      var o = INITIAL_ORDERS[i % INITIAL_ORDERS.length];
      var products = Array.isArray(o.products) ? o.products : [];
      var names = [];
      products.forEach(function (p) {
        if (p && p.productName && names.indexOf(p.productName) === -1) names.push(p.productName);
      });
      if (i > 0) offsetMs += (40 + ((i * 37) % 130) + i * 2) * 60 * 1000;
      var action = actions[i % actions.length];
      var detail;
      if (action === '修改') {
        detail = sampleEditDetails[editIdx % sampleEditDetails.length];
        editIdx++;
      } else {
        detail = simpleActionDetail(action, o.orderNo);
      }
      list.push({
        id: 'sample_' + i,
        action: action,
        time: formatTime(new Date(base - offsetMs)),
        orderNo: o.orderNo,
        buyerName: o.buyerName,
        country: o.country,
        customerLevel: o.customerLevel,
        status: o.status,
        amount: o.amount,
        productCount: products.length,
        productNames: names.join('、'),
        detail: detail
      });
    }
    return list;
  }

  var INITIAL_HISTORY = buildInitialHistory();

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (raw === null) {
        var seed = clone(INITIAL_HISTORY);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(seed)); } catch (e) {}
        return seed;
      }
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (r) {
        return r && typeof r === 'object' && (r.action === '新增' || r.action === '删除' || r.action === '修改' || r.action === '恢复');
      }).slice(0, MAX_HISTORY).map(function (r) {
        if (!r.detail) r.detail = simpleActionDetail(r.action, r.orderNo);
        else r.detail = migrateDetailModels(r.detail);
        return r;
      });
    } catch (e) {
      return clone(INITIAL_HISTORY);
    }
  }

  function moneyText(v) {
    var n = Number(v);
    if (isNaN(n)) n = 0;
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // 对比修改前后订单，生成人类可读的变更内容（逐字段、逐产品）
  function buildChangeDetail(oldOrder, newOrder) {
    if (!oldOrder || !newOrder) return '';
    var fields = [
      ['订单号', 'orderNo'], ['订单日期', 'orderDate'], ['客户等级', 'customerLevel'], ['买家名字', 'buyerName'],
      ['国家/地区', 'country'], ['订单状态', 'status'], ['运费', 'freight', true], ['订单金额', 'amount', true]
    ];
    var parts = [];
    fields.forEach(function (f) {
      var a = oldOrder[f[1]], b = newOrder[f[1]];
      if (f[2]) { a = moneyText(a); b = moneyText(b); }
      if (String(a == null ? '' : a) !== String(b == null ? '' : b)) {
        parts.push('修改了' + f[0] + '：' + (a == null ? '' : a) + ' → ' + (b == null ? '' : b));
      }
    });

    var oldPs = Array.isArray(oldOrder.products) ? oldOrder.products : [];
    var newPs = Array.isArray(newOrder.products) ? newOrder.products : [];
    var max = Math.max(oldPs.length, newPs.length);
    var productFields = [
      ['产品', 'productName'], ['型号', 'model'], ['产品ID', 'productId'],
      ['单价', 'unitPrice', true], ['数量', 'quantity']
    ];
    for (var i = 0; i < max; i++) {
      var op = oldPs[i], np = newPs[i];
      var label = '产品' + (i + 1);
      if (!op && np) {
        parts.push('新增了' + label + '：' + np.productName + '（' + np.model + '）');
        continue;
      }
      if (op && !np) {
        parts.push('删除了' + label + '：' + op.productName + '（' + op.model + '）');
        continue;
      }
      productFields.forEach(function (f) {
        var a = op[f[1]], b = np[f[1]];
        if (f[2]) { a = moneyText(a); b = moneyText(b); }
        if (String(a == null ? '' : a) !== String(b == null ? '' : b)) {
          parts.push('修改了' + f[0] + '（' + label + '）：' + (a == null ? '' : a) + ' → ' + (b == null ? '' : b));
        }
      });
    }
    return parts.length ? parts.join('；') : '无字段变更';
  }

  function recordHistory(action, order, oldOrder) {
    if (!order) return;
    var products = Array.isArray(order.products) ? order.products : [];
    var names = products.map(function (p) { return p && p.productName ? p.productName : ''; }).filter(Boolean);
    var entry = {
      id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
      action: action,
      time: formatTime(new Date()),
      orderNo: order.orderNo || '',
      buyerName: order.buyerName || '',
      country: order.country || '',
      customerLevel: order.customerLevel || '',
      status: order.status || '',
      amount: order.amount != null ? order.amount : 0,
      productCount: products.length,
      productNames: names.join('、'),
      detail: action === '修改' ? buildChangeDetail(oldOrder, order) : simpleActionDetail(action, order.orderNo)
    };
    var list = loadHistory();
    list.unshift(entry);
    if (list.length > MAX_HISTORY) list = list.slice(0, MAX_HISTORY);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch (e) {}
    return entry;
  }

  function clearHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, '[]');
    } catch (e) {}
  }

  function resetHistory() {
    var seed = clone(INITIAL_HISTORY);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(seed));
    } catch (e) {}
    return seed;
  }

  function normalizeHistoryRecord(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    var action = raw.action;
    if (action !== '新增' && action !== '删除' && action !== '修改' && action !== '恢复') return null;
    return {
      id: raw.id ? String(raw.id) : ('imp_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6)),
      action: action,
      time: raw.time ? String(raw.time) : formatTime(new Date()),
      orderNo: raw.orderNo != null ? String(raw.orderNo) : '',
      buyerName: raw.buyerName != null ? String(raw.buyerName) : '',
      country: raw.country != null ? String(raw.country) : '',
      customerLevel: raw.customerLevel != null ? String(raw.customerLevel) : '',
      status: raw.status != null ? String(raw.status) : '',
      amount: Number(raw.amount) || 0,
      productCount: Number(raw.productCount) || 0,
      productNames: raw.productNames != null ? String(raw.productNames) : '',
      detail: raw.detail != null && String(raw.detail) !== ''
        ? String(raw.detail)
        : simpleActionDetail(action, raw.orderNo != null ? String(raw.orderNo) : '')
    };
  }

  function importHistory(input) {
    var rawList = Array.isArray(input) ? input : (input && Array.isArray(input.history) ? input.history : []);
    var current = loadHistory();
    var seen = {};
    current.forEach(function (r) { if (r.id) seen[r.id] = true; });
    var merged = current.slice();
    var added = 0, skipped = 0, invalid = 0;
    (rawList || []).forEach(function (raw, idx) {
      var rec = normalizeHistoryRecord(raw, idx);
      if (!rec) { invalid++; return; }
      if (seen[rec.id]) { skipped++; return; }
      seen[rec.id] = true;
      merged.push(rec);
      added++;
    });
    merged.sort(function (a, b) { return String(b.time).localeCompare(String(a.time)); });
    if (merged.length > MAX_HISTORY) merged = merged.slice(0, MAX_HISTORY);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
    } catch (e) {}
    return { added: added, skipped: skipped, invalid: invalid, total: merged.length };
  }

  /* ---------- 回收站（已删除订单快照，最近 100 条） ---------- */
  function buildInitialTrash() {
    var base = Date.now();
    var list = [];
    var offsetMs = 0;
    for (var i = 0; i < 23; i++) {
      var o = clone(INITIAL_ORDERS[i % INITIAL_ORDERS.length]);
      // 示例回收站订单号与在库示例订单错开，保证每条示例均可恢复
      o.orderNo = '2026-11' + String(i + 1).padStart(2, '0');
      if (i > 0) offsetMs += (35 + ((i * 29) % 110) + i * 2) * 60 * 1000;
      list.push({
        id: 'trash_sample_' + i,
        deletedTime: formatTime(new Date(base - offsetMs)),
        order: o
      });
    }
    return list;
  }

  var INITIAL_TRASH = buildInitialTrash();

  function normOrderNo(no) {
    return String(no == null ? '' : no).replace(/^ALI-/i, '').trim().toLowerCase();
  }

  // 加载回收站：保证其中订单号不与当前订单列表重复，且回收站内部也不重复
  function loadTrash() {
    try {
      var raw = localStorage.getItem(TRASH_KEY);
      if (raw === null) {
        var seed = clone(INITIAL_TRASH);
        try { localStorage.setItem(TRASH_KEY, JSON.stringify(seed)); } catch (e) {}
        return seed;
      }
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      var activeNos = {};
      load().forEach(function (o) { activeNos[normOrderNo(o.orderNo)] = true; });
      var used = {};
      var changed = false;
      var clean = [];
      parsed.slice(0, MAX_TRASH).forEach(function (r) {
        if (!r || typeof r !== 'object' || !r.order || typeof r.order !== 'object') { changed = true; return; }
        var o = r.order;
        var no = normOrderNo(o.orderNo);
        if (activeNos[no] || used[no]) {
          // 旧示例回收站记录与在库订单号冲突时，重新分配不冲突的示例订单号；真实记录直接剔除
          if (typeof r.id === 'string' && r.id.indexOf('trash_sample_') === 0) {
            var seq = 1;
            var candidate = '';
            do {
              candidate = '2026-11' + String(seq).padStart(2, '0');
              seq++;
            } while (activeNos[candidate] || used[candidate]);
            o.orderNo = candidate;
            no = candidate;
            changed = true;
          } else {
            changed = true;
            return;
          }
        }
        if (Array.isArray(o.products)) {
          o.products.forEach(function (p) {
            if (p && typeof p === 'object' && LEGACY_MODEL_MAP[String(p.model || '').trim()]) {
              p.model = migrateModel(migrateProduct(String(p.productName || '')), p.model);
              changed = true;
            }
          });
        }
        used[no] = true;
        clean.push(r);
      });
      if (changed || clean.length !== parsed.length) {
        try { localStorage.setItem(TRASH_KEY, JSON.stringify(clean)); } catch (e) {}
      }
      return clean;
    } catch (e) {
      return clone(INITIAL_TRASH);
    }
  }

  function recordTrash(order) {
    if (!order) return;
    var no = normOrderNo(order.orderNo);
    if (!no) return;
    var active = load().some(function (o) { return normOrderNo(o.orderNo) === no; });
    if (active) return;
    var entry = {
      id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 7),
      deletedTime: formatTime(new Date()),
      order: clone(order)
    };
    var list = loadTrash().filter(function (r) {
      return normOrderNo(r.order && r.order.orderNo) !== no;
    });
    list.unshift(entry);
    if (list.length > MAX_TRASH) list = list.slice(0, MAX_TRASH);
    try {
      localStorage.setItem(TRASH_KEY, JSON.stringify(list));
    } catch (e) {}
    return entry;
  }

  function clearTrash() {
    try {
      localStorage.setItem(TRASH_KEY, '[]');
    } catch (e) {}
  }

  // 恢复回收站订单：写回订单列表并从回收站移除；订单号冲突时拒绝恢复
  function restoreTrash(id) {
    var list = loadTrash();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) { idx = i; break; }
    }
    if (idx === -1) return { ok: false, reason: 'not_found' };
    var order = normalizeOrder(list[idx].order, idx);
    if (!order) return { ok: false, reason: 'invalid' };
    var orders = load();
    var dup = orders.some(function (o) {
      return String(o.orderNo).toLowerCase() === order.orderNo.toLowerCase();
    });
    if (dup) return { ok: false, reason: 'duplicate', orderNo: order.orderNo };
    orders.unshift(order);
    if (!save(orders)) return { ok: false, reason: 'save_failed' };
    var rest = list.slice();
    rest.splice(idx, 1);
    try { localStorage.setItem(TRASH_KEY, JSON.stringify(rest)); } catch (e) {}
    recordHistory('恢复', order);
    return { ok: true, order: order };
  }

  function resetTrash() {
    var seed = clone(INITIAL_TRASH);
    try {
      localStorage.setItem(TRASH_KEY, JSON.stringify(seed));
    } catch (e) {}
    return seed;
  }

  return {
    TRASH_KEY: TRASH_KEY,
    MAX_TRASH: MAX_TRASH,
    INITIAL_TRASH: INITIAL_TRASH,
    loadTrash: loadTrash,
    recordTrash: recordTrash,
    restoreTrash: restoreTrash,
    clearTrash: clearTrash,
    resetTrash: resetTrash,
    HISTORY_KEY: HISTORY_KEY,
    MAX_HISTORY: MAX_HISTORY,
    INITIAL_HISTORY: INITIAL_HISTORY,
    loadHistory: loadHistory,
    recordHistory: recordHistory,
    clearHistory: clearHistory,
    resetHistory: resetHistory,
    importHistory: importHistory,
    normalizeHistoryRecord: normalizeHistoryRecord,
    STORAGE_KEY: STORAGE_KEY,
    LEVELS: LEVELS,
    PRODUCTS: PRODUCTS,
    STATUSES: STATUSES,
    COUNTRIES: COUNTRIES,
    INITIAL_ORDERS: INITIAL_ORDERS,
    load: load,
    save: save,
    reset: reset,
    clone: clone,
    today: today,
    migrateLevel: migrateLevel,
    migrateProduct: migrateProduct,
    normalizeOrder: normalizeOrder,
    normalizeProduct: normalizeProduct,
    calcAmount: calcAmount,
    productSubTotal: productSubTotal,
    round2: round2
  };
})();
