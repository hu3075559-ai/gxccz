/* 简历优化 — 在线支付流程（自动收款）
 * 依赖后端：POST /jianli/api/order → GET /jianli/api/order/:id 轮询 → 支付成功本页自动开通
 * 开通凭证由后端签发、前端静默写入本地，用户无感、无需输入任何码。
 */
(function () {
  'use strict';
  var API = '/jianli/api';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var state = { orderId: null, timer: null, startedAt: 0 };
  var CHANNEL_NAMES = { mock: '测试支付', wxpay: '微信支付', alipay: '支付宝' };

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---- 配置：后端渠道 ---- */
  var CFG = { channels: [], loaded: false };
  fetch(API + '/config').then(function (r) { return r.json(); }).then(function (c) {
    CFG.channels = c.channels || [];
    CFG.loaded = true;
  }).catch(function () { CFG.channels = []; CFG.loaded = false; });

  /* ---- 打开支付弹窗 ---- */
  function openPay(tier) {
    $('#pay-tier-name').textContent = tierName(tier);
    $('#pay-tier-price').textContent = tierPrice(tier);
    $('#pay-step1').style.display = '';
    $('#pay-step2').style.display = 'none';
    $('#pay-step3').style.display = 'none';
    var box = $('#pay-channels');
    box.innerHTML = '';
    var chans = CFG.loaded && CFG.channels.length ? CFG.channels : [];
    if (!chans.length) {
      box.innerHTML = '<p class="hint">在线支付暂时不可用，请稍后再试。</p>';
    } else {
      chans.forEach(function (c) {
        var b = document.createElement('button');
        b.className = 'btn btn-primary btn-block';
        b.style.marginBottom = '10px';
        b.textContent = (CHANNEL_NAMES[c] || c) + ' · ' + tierPrice(tier);
        b.onclick = function () { createOrder(tier, c); };
        box.appendChild(b);
      });
    }
    $('#pay-mask').style.display = 'flex';
  }

  function tierName(t) { return { M: '月卡', Y: '年卡', L: '终身卡' }[t] || t; }
  function tierPrice(t) { return { M: '¥19', Y: '¥99', L: '¥199' }[t] || ''; }

  function closePay() {
    $('#pay-mask').style.display = 'none';
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    state.orderId = null;
  }

  /* ---- 下单 ---- */
  function createOrder(tier, channel) {
    $('#pay-channels').innerHTML = '<p class="hint">正在创建订单…</p>';
    fetch(API + '/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier: tier, channel: channel })
    }).then(function (r) { return r.json().then(function (j) { return { code: r.status, j: j }; }); })
      .then(function (r) {
        if (r.code !== 200) throw new Error(r.j.error || '下单失败');
        startPolling(r.j.orderId);
        if (channel === 'wxpay') showQr(r.j.qr);
        else if (channel === 'alipay') showRedirect(r.j.redirect);
        else showMock(r.j.mock);
      })
      .catch(function (e) {
        $('#pay-channels').innerHTML = '<p class="hint" style="color:var(--red)">' + e.message + '</p>';
      });
  }

  function showStep2(title) {
    $('#pay-step1').style.display = 'none';
    $('#pay-step2').style.display = '';
    $('#pay-step3').style.display = 'none';
    $('#pay-step2-title').textContent = title;
    $('#pay-status').textContent = '等待支付…';
  }

  function showQr(codeUrl) {
    showStep2('微信扫码支付');
    var box = $('#pay-qr');
    box.innerHTML = '';
    if (window.QRCode) {
      new QRCode(box, { text: codeUrl, width: 200, height: 200, colorDark: '#141414', colorLight: '#ffffff' });
    } else {
      box.innerHTML = '<p class="hint">' + codeUrl + '</p>';
    }
  }

  function showRedirect(url) {
    showStep2('支付宝支付');
    $('#pay-qr').innerHTML = '<p class="hint">已跳转支付宝收银页，付款后回到本页自动发货。</p>';
    window.open(url, '_blank');
  }

  function showMock(url) {
    showStep2('测试支付（模拟收银台）');
    $('#pay-qr').innerHTML = '<p class="hint">测试模式：点击下面的按钮模拟付款。</p>';
    var b = document.createElement('a');
    b.className = 'btn btn-primary';
    b.href = url;
    b.target = '_blank';
    b.textContent = '打开模拟收银台 →';
    $('#pay-qr').appendChild(b);
  }

  /* ---- 轮询 ---- */
  function startPolling(orderId) {
    state.orderId = orderId;
    state.startedAt = Date.now();
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(function () {
      fetch(API + '/order/' + orderId)
        .then(function (r) { return r.json(); })
        .then(function (o) {
          if (o.status === 'paid') { clearInterval(state.timer); state.timer = null; showDone(o.key); }
          else if (o.status === 'expired' || o.status === 'failed') {
            clearInterval(state.timer); state.timer = null;
            $('#pay-status').textContent = '订单' + (o.status === 'expired' ? '已超时' : '失败') + '，请重新下单';
          }
        }).catch(function () {});
      if (Date.now() - state.startedAt > 600000) {
        clearInterval(state.timer); state.timer = null;
        $('#pay-status').textContent = '等待超时，如已付款请刷新页面查看开通状态';
      }
    }, 2500);
  }

  /* ---- 支付成功：静默写入开通凭证，用户无感 ---- */
  function showDone(key) {
    $('#pay-step1').style.display = 'none';
    $('#pay-step2').style.display = 'none';
    $('#pay-step3').style.display = '';
    $('#pay-done-info').textContent = '付款成功，正在开通…';
    JLLicense.activate(key).then(function (r) {
      if (r.ok) {
        var q = r.license.quotaLeft === null ? '精修不限次' : '含精修 ' + r.license.quotaLeft + ' 次';
        $('#pay-done-info').textContent = r.license.tierName
          + (r.license.lifetime ? ' · 终身有效' : ' · 有效期至 ' + String(r.license.expireAt || '').slice(0, 10))
          + ' · ' + q;
        refreshLicenseUI();
      } else {
        $('#pay-done-info').textContent = '付款已成功，但自动开通异常，请刷新页面；仍未开通请联系客服（kefu@gxccz.com）。';
      }
    });
    $('#btn-done-close').onclick = closePay;
  }

  /* ---- 绑定 ---- */
  document.addEventListener('DOMContentLoaded', function () {
    $$('[data-buy]').forEach(function (b) {
      b.onclick = function () {
        if (JLLicense.isPro()) { toast('当前已开通'); return; }
        openPay(b.dataset.buy);
      };
    });
    var c = $('#pay-close');
    if (c) c.onclick = closePay;
    var m = $('#pay-mask');
    if (m) m.onclick = function (e) { if (e.target === m && !state.orderId) closePay(); };
  });

  /* 兜底：refreshLicenseUI 可能定义在 app.js，这里防未定义 */
  function refreshLicenseUI() {
    if (typeof window._refreshLicenseUI === 'function') window._refreshLicenseUI();
  }
})();
