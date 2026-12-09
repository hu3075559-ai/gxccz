/* 镜语 — 共用 UI：toast / 付费开通弹窗（微信支付，付完自动开通） / 付费墙 / 售后恢复 */
(function (global) {
  'use strict';

  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('on'); }, 1900);
  }

  var TIERS_UI = {
    M: { name: '月卡', days: 30, price: '¥39' },
    Y: { name: '年卡', days: 365, price: '¥199' },
    L: { name: '终身', days: 0, price: '¥399' }
  };
  var payState = { orderId: null, timer: null, startedAt: 0 };

  function ensurePayModal() {
    var m = document.getElementById('modal-pay');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'modal-pay';
    m.className = 'modal-mask';
    m.innerHTML = [
      '<div class="modal">',
      '  <h3>开通镜语</h3>',
      '  <div id="jy-pay-tiers">',
      '    <p>选一个套餐，微信扫码支付，付款成功自动开通，不用输任何码。</p>',
      '    <div style="display:grid;gap:8px;margin-top:10px">',
      '      <button class="btn btn-ghost btn-block" data-tier="M">月卡 · 30 天 — ¥39</button>',
      '      <button class="btn btn-primary btn-block" data-tier="Y">年卡 · 365 天 — ¥199</button>',
      '      <button class="btn btn-ghost btn-block" data-tier="L">终身 · 永久 — ¥399</button>',
      '    </div>',
      '  </div>',
      '  <div id="jy-pay-qrview" style="display:none;text-align:center">',
      '    <p id="jy-pay-title" style="margin-bottom:10px">微信扫码支付</p>',
      '    <div id="jy-pay-qr" style="display:inline-block;background:#fff;padding:10px;border-radius:10px;min-width:120px;min-height:120px"></div>',
      '    <div class="hint" id="jy-pay-status" style="margin-top:10px">等待支付…付款成功后本页自动开通</div>',
      '  </div>',
      '  <div id="jy-pay-done" style="display:none;text-align:center">',
      '    <h4 style="color:var(--ok);margin-bottom:8px">✓ 已自动开通</h4>',
      '    <p id="jy-pay-info" style="color:var(--muted);font-size:14px"></p>',
      '  </div>',
      '  <div class="bar">',
      '    <button class="btn btn-ghost btn-sm" data-close>关闭</button>',
      '  </div>',
      '  <div class="hint">开通后 7 天内不满意，联系客服全额退款。</div>',
      '</div>'
    ].join('\n');
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.hasAttribute('data-close')) { closePay(); }
      var t = e.target.closest('[data-tier]');
      if (t) startOrder(t.getAttribute('data-tier'));
    });
    return m;
  }

  function showPayView(m, which) {
    m.querySelector('#jy-pay-tiers').style.display = which === 'tiers' ? '' : 'none';
    m.querySelector('#jy-pay-qrview').style.display = which === 'qr' ? '' : 'none';
    m.querySelector('#jy-pay-done').style.display = which === 'done' ? '' : 'none';
  }

  function closePay() {
    var m = document.getElementById('modal-pay');
    if (m) m.classList.remove('on');
    if (payState.timer) { clearInterval(payState.timer); payState.timer = null; }
    payState.orderId = null;
  }

  function openPay(tier) {
    var m = ensurePayModal();
    showPayView(m, 'tiers');
    m.classList.add('on');
    if (tier && TIERS_UI[tier]) startOrder(tier);
  }

  function startOrder(tier) {
    var m = ensurePayModal();
    showPayView(m, 'qr');
    m.querySelector('#jy-pay-title').textContent = '微信扫码支付 · ' + TIERS_UI[tier].name + ' ' + TIERS_UI[tier].price;
    var qrBox = m.querySelector('#jy-pay-qr');
    qrBox.innerHTML = '';
    var st = m.querySelector('#jy-pay-status');
    st.textContent = '正在下单…';
    fetch('api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier: tier, channel: 'wxpay' })
    }).then(function (r) { return r.json(); }).then(function (o) {
      if (!o.qr) { st.textContent = '下单失败，请稍后再试'; return; }
      if (window.QRCode) new QRCode(qrBox, { text: o.qr, width: 200, height: 200, colorDark: '#141414', colorLight: '#ffffff' });
      else qrBox.innerHTML = '<p style="color:#333;font-size:12px">' + o.qr + '</p>';
      st.textContent = '等待支付…付款成功后本页自动开通';
      startPolling(o.orderId);
    }).catch(function () { st.textContent = '下单失败，请检查网络后重试'; });
  }

  function startPolling(orderId) {
    payState.orderId = orderId;
    payState.startedAt = Date.now();
    if (payState.timer) clearInterval(payState.timer);
    payState.timer = setInterval(function () {
      fetch('api/order/' + orderId).then(function (r) { return r.json(); }).then(function (o) {
        if (o.status === 'paid') {
          clearInterval(payState.timer); payState.timer = null;
          var m = document.getElementById('modal-pay');
          if (m) { var pst = m.querySelector('#jy-pay-status'); if (pst) pst.textContent = '付款成功，正在开通…'; }
          JYLicense.activate(o.key).then(function (r) {
            if (r.ok && m) {
              showPayView(m, 'done');
              m.querySelector('#jy-pay-info').textContent = r.license.tierName
                + (r.license.lifetime ? ' · 终身有效' : ' · 有效期至 ' + (r.license.expireAt || '').slice(0, 10));
              document.dispatchEvent(new CustomEvent('jy:license'));
              toast('已开通：' + r.license.tierName);
            } else if (m) {
              m.querySelector('#jy-pay-status').textContent = '付款已成功，但自动开通异常，请刷新页面；仍未开通请联系客服（kefu@gxccz.com）。';
            }
          });
        } else if (o.status === 'expired' || o.status === 'failed') {
          clearInterval(payState.timer); payState.timer = null;
          var s = document.querySelector('#jy-pay-status');
          if (s) s.textContent = '订单已失效，请关闭后重新下单';
        }
      }).catch(function () {});
      if (Date.now() - payState.startedAt > 600000) {
        clearInterval(payState.timer); payState.timer = null;
        var s2 = document.querySelector('#jy-pay-status');
        if (s2) s2.textContent = '等待超时，如已付款请刷新页面查看开通状态';
      }
    }, 2500);
  }

  function openPaywall() {
    var m = document.getElementById('modal-paywall');
    if (!m) {
      m = document.createElement('div');
      m.id = 'modal-paywall';
      m.className = 'modal-mask';
      m.innerHTML = [
        '<div class="modal">',
        '  <h3>免费额度已用完</h3>',
        '  <p>免费体验 3 次整组输出。开通后不限次数，微信扫码支付、付完自动开通。</p>',
        '  <div style="display:grid;gap:8px;font-size:13.5px;color:var(--muted)">',
        '    <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:8px"><span>月卡 · 30 天</span><b style="color:var(--text)">¥39</b></div>',
        '    <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:8px"><span>年卡 · 365 天</span><b style="color:var(--text)">¥199</b></div>',
        '    <div style="display:flex;justify-content:space-between"><span>终身 · 永久</span><b style="color:var(--text)">¥399</b></div>',
        '  </div>',
        '  <div class="bar">',
        '    <button class="btn btn-ghost btn-sm" data-close>稍后</button>',
        '    <button class="btn btn-primary btn-sm" id="pw-go">去开通</button>',
        '  </div>',
        '</div>'
      ].join('\n');
      document.body.appendChild(m);
      m.addEventListener('click', function (e) {
        if (e.target === m || e.target.hasAttribute('data-close')) m.classList.remove('on');
      });
      m.querySelector('#pw-go').addEventListener('click', function () {
        m.classList.remove('on');
        openPay();
      });
    }
    m.classList.add('on');
  }

  function copy(text, okMsg) {
    var done = function () { toast(okMsg || '已复制'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择'); }
      document.body.removeChild(ta);
    }
  }

  global.JYUI = { toast: toast, openPay: openPay, openActivate: openPay, openPaywall: openPaywall, copy: copy };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-buy]');
    if (b) { e.preventDefault(); openPay(b.getAttribute('data-buy')); return; }
    var t = e.target.closest('[data-activate]');
    if (t) { e.preventDefault(); openPay(); }
  });

  /* 售后恢复通道（页面上不露出入口）：客服凭订单发带 ?key= 的链接，打开即静默恢复开通 */
  document.addEventListener('DOMContentLoaded', function () {
    var rk = new URLSearchParams(location.search).get('key');
    if (rk && global.JYLicense) {
      history.replaceState(null, '', location.pathname + location.hash);
      JYLicense.activate(rk).then(function (rr) {
        if (rr.ok) {
          document.dispatchEvent(new CustomEvent('jy:license'));
          toast('已恢复开通：' + rr.license.tierName);
        } else {
          toast('恢复链接无效或已过期，请联系客服（kefu@gxccz.com）');
        }
      });
    }
  });
})(window);
