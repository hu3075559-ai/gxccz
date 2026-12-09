/* 选题罗盘 — UI 逻辑 */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  /* ---------- 付费引导（无卡密：试用用完直接引导到定价区付款开通） ---------- */
  function openPaywall() {
    var el = $('#pricing');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
    toast('试用已用完，选个套餐开通后无限使用');
  }

  function refreshLicenseUI() {
    var lic = XTLicense.readLicense();
    var left = XTLicense.trialLeft();
    $$('.lic-zone').forEach(function (el) { el.style.display = lic ? '' : 'none'; });
    $$('.nolog-zone').forEach(function (el) { el.style.display = lic ? 'none' : ''; });
    if (lic) {
      $('#lic-info').textContent = lic.tierName + (lic.lifetime ? ' · 终身有效' : ' · ' + lic.expireAt.slice(0, 10) + ' 到期');
    }
    $('#trial-pill').textContent = lic ? '已开通' : '试用剩余 ' + left + ' 次';
  }
  window._refreshLicenseUI = refreshLicenseUI;

  /* ---------- 消耗试用 / 权限 ---------- */
  function consumeTrial() {
    if (XTLicense.isPro()) return true;
    if (!XTLicense.useTrial()) return false;
    refreshLicenseUI();
    return true;
  }

  /* ---------- 标签页 ---------- */
  function setTab(name) {
    $$('.tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === name); });
    $('#pane-matrix').style.display = name === 'matrix' ? '' : 'none';
    $('#pane-scan').style.display = name === 'scan' ? '' : 'none';
  }

  /* ---------- 选题矩阵 ---------- */
  function renderRels() {
    var box = $('#rel-box');
    box.innerHTML = '';
    XTTopics.RELS.forEach(function (r) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" value="' + r.id + '" checked> ' + r.label;
      box.appendChild(l);
    });
  }

  function fillPreset() {
    var sel = $('#user-sel');
    XTTopics.presetList().forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.key; o.textContent = p.label + '（' + p.who + '）';
      sel.appendChild(o);
    });
    var custom = document.createElement('option');
    custom.value = '__custom'; custom.textContent = '自定义人群（输入一句描述）';
    sel.appendChild(custom);
  }

  var LAST_TOPICS = [];

  function runMatrix() {
    if (!consumeTrial()) { openPaywall(); return; }
    var key = $('#user-sel').value;
    var opt = { presetKey: key === '__custom' ? null : key };
    if (key === '__custom') opt.customWho = $('#user-custom').value.trim() || '目标用户';
    opt.platform = $('#plat-sel') ? $('#plat-sel').value : 'douyin';
    opt.relIds = $$('#rel-box input:checked').map(function (i) { return i.value; });
    if (!opt.relIds.length) { toast('至少勾选一种关系'); return; }
    opt.sceneCount = parseInt($('#scene-count').value, 10) || 8;

    var topics = XTTopics.generate(opt);
    LAST_TOPICS = topics;
    $('#m-count').textContent = topics.length;
    var box = $('#topic-list');
    box.innerHTML = topics.map(function (t, i) {
      return '<div class="tcard">'
        + '<button class="btn btn-sm copy" data-i="' + i + '">复制</button>'
        + '<button class="btn btn-sm scan-go" data-i="' + i + '">元素扫描</button>'
        + '<div class="hook">' + esc(t.hook) + '</div>'
        + '<div class="meta">'
        +   '<span class="tag e">情绪 · ' + t.emotion + '</span>'
        +   '<span class="tag l">' + t.layer + '</span>'
        +   '<span class="tag">' + t.scene + ' × ' + t.rel + '</span>'
        + '</div>'
        + '<div class="pain">' + esc(t.pain) + '</div>'
        + '<div class="verify">算法行为：<b>' + t.action + '</b>　·　验证：去' + (t.site || '抖音') + '搜「<b>' + esc(t.verify) + '</b>」</div>'
        + '<div class="ptip">拍法（' + (t.site || '抖音') + '）：' + t.ptip + '</div>'
        + '</div>';
    }).join('');
    showOut($('#m-out'));
    bindCopy();
    bindScanGo();
    toast('已生成 ' + topics.length + ' 条选题');
  }

  function showOut(el) {
    /* 能走到这里说明本次生成已通过试用/付费校验：结果一律完整展示，
       拦截只发生在下一次点击生成时（试用用完 -> openPaywall）。 */
    var inner = el.querySelector('.out-inner');
    if (inner) inner.classList.remove('blur');
    var pw = el.querySelector('.paywall');
    if (pw) pw.remove();
    el.style.display = '';
  }

  /* ---------- 元素扫描 ---------- */
  function runScan() {
    if (!consumeTrial()) { openPaywall(); return; }
    var text = $('#scan-input').value.trim();
    if (!text) { toast('先粘贴你的标题或口播稿'); return; }
    var r = XTScanner.analyze(text);
    LAST_SCAN = r;

    var sumScore = $('#s-score');
    sumScore.textContent = r.grade;
    sumScore.className = 'v ' + (r.score >= 9 ? 'good' : r.score >= 5 ? 'mid' : 'bad');
    $('#s-hit').textContent = r.hitCount + ' / ' + r.total + ' 个元素';
    $('#s-hit').className = 'v ' + (r.hitCount >= 7 ? 'good' : r.hitCount >= 4 ? 'mid' : 'bad');
    $('#s-layer').textContent = r.layer;
    $('#s-emo').textContent = r.emotion || '未识别';

    $('#e-chips').innerHTML = XTScanner.ELEMENTS.map(function (el) {
      var hit = r.hits.some(function (h) { return h.id === el.id; });
      return '<span class="echip ' + (hit ? 'hit' : 'miss') + '" title="' + esc(el.desc) + '">'
        + (hit ? '✓ ' : '✗ ') + el.label + '</span>';
    }).join('');

    $('#s-tips').innerHTML = r.tips.length
      ? r.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('')
      : '<li>元素齐全，可以开拍。注意保留你自己的真实经历——「补个人视角」永远是最后一步。</li>';

    $('#s-hook3').innerHTML = '开头三秒钩子：<b>' + r.hook3.level + '</b>'
      + (r.hook3.feats.length ? '（命中：' + r.hook3.feats.join('、') + '）' : '（疑问/数字/警告/点名人群，一个都没用上——前三秒是最贵的）');

    $('#s-risks').innerHTML = r.risks.length
      ? '<div class="riskbox">⚠ 风险词提醒：' + r.risks.map(function (g) {
          return g.label + '「' + g.words.join('、') + '」';
        }).join('；') + '——这类词容易触发限流或广告法风险，建议换个说法。</div>'
      : '';

    $('#s-rewrites').innerHTML = r.rewrites.length
      ? r.rewrites.map(function (rw, i) {
          return '<li><span class="rw-label">' + esc(rw.label) + '</span><span class="rw-text">' + esc(rw.text) + '</span>'
            + '<button class="btn btn-sm rw-copy" data-i="' + i + '">复制</button></li>';
        }).join('')
      : '<li>元素已经齐了，不用套框改——补上你自己的真实经历就能拍。</li>';
    $$('#s-rewrites .rw-copy').forEach(function (b) {
      b.onclick = function () {
        var rw = LAST_SCAN.rewrites[+b.dataset.i];
        if (rw) navigator.clipboard.writeText(rw.text).then(function () { toast('已复制，去把【】里换成你的真实信息'); });
      };
    });

    showOut($('#s-out'));
    toast('扫描完成：' + r.grade);
  }

  var LAST_SCAN = null;

  /* ---------- 复制 / 导出 ---------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function gated(fn) {
    return function () {
      if (!XTLicense.isPro()) { openPaywall(); return; }
      fn.apply(null, arguments);
    };
  }

  function bindCopy() {
    $$('#topic-list .copy').forEach(function (b) {
      b.onclick = function () {
        if (!XTLicense.isPro() && !consumeTrial()) { openPaywall(); return; }
        var t = LAST_TOPICS[+b.dataset.i];
        var txt = t.hook + '\n\n痛点：' + t.pain + '\n情绪：' + t.emotion + '（' + t.action + '）\n层级：' + t.layer
          + '\n验证搜索词：' + t.verify;
        navigator.clipboard.writeText(txt).then(function () { toast('已复制'); });
      };
    });
  }

  function bindScanGo() {
    $$('#topic-list .scan-go').forEach(function (b) {
      b.onclick = function () {
        var t = LAST_TOPICS[+b.dataset.i];
        if (!t) return;
        $('#scan-input').value = t.hook;
        setTab('scan');
        var tool = $('#tool');
        if (tool) tool.scrollIntoView({ behavior: 'smooth' });
        toast('已填入扫描器，点「扫描」看结果');
      };
    });
  }

  function exportMatrix() {
    var rows = [['序号', '钩子开头', '人群', '场景', '关系', '痛点', '情绪', '算法行为', '层级', '验证搜索词', '平台', '拍法提示']];
    LAST_TOPICS.forEach(function (t, i) {
      rows.push([i + 1, t.hook, t.who, t.scene, t.rel, t.pain, t.emotion, t.action, t.layer, t.verify, t.site || '', t.ptip || '']);
    });
    var csv = '\ufeff' + rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '选题矩阵-' + Date.now() + '.csv';
    a.click();
    toast('已导出 CSV');
  }

  function exportScan() {
    var r = LAST_SCAN; if (!r) return;
    var txt = '【爆款元素扫描报告】\n\n评分：' + r.grade + '\n命中元素：' + r.hitCount + '/' + r.total
      + '\n需求层级：' + r.layer + '\n情绪：' + (r.emotion || '未识别')
      + '\n\n命中：' + r.hits.map(function (h) { return h.label; }).join('、') + '\n'
      + '\n改进建议：\n' + r.tips.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n')
      + '\n\n开头三秒钩子：' + r.hook3.level + (r.hook3.feats.length ? '（' + r.hook3.feats.join('、') + '）' : '')
      + (r.risks.length ? '\n风险词：' + r.risks.map(function (g) { return g.label + '「' + g.words.join('、') + '」'; }).join('；') : '')
      + (r.rewrites.length ? '\n\n改好的标题（把【】换成你的真实信息）：\n' + r.rewrites.map(function (rw, i) { return (i + 1) + '. [' + rw.label + '] ' + rw.text; }).join('\n') : '');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
    a.download = '扫描报告.txt';
    a.click();
    toast('已导出报告');
  }

  /* ---------- 绑定 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    renderRels();
    fillPreset();
    refreshLicenseUI();
    setTab('matrix');

    $$('.tab').forEach(function (b) { b.onclick = function () { setTab(b.dataset.tab); }; });
    document.addEventListener('xt:revoked', function () {
      refreshLicenseUI();
      toast('该凭证已在 3 台设备上使用，已在本机退出，换设备请联系客服');
    });
    $('#user-sel').onchange = function () {
      $('#custom-box').style.display = this.value === '__custom' ? '' : 'none';
    };
    $('#btn-gen').onclick = runMatrix;
    $('#btn-scan').onclick = runScan;
    $('#btn-export-m').onclick = gated(exportMatrix);
    $('#btn-export-s').onclick = gated(exportScan);

    /* 售后恢复通道（页面上不露出入口）：客服凭订单给用户发带 ?key= 的链接，打开即静默恢复开通 */
    var restoreKey = new URLSearchParams(location.search).get('key');
    if (restoreKey) {
      history.replaceState(null, '', location.pathname + location.hash);
      XTLicense.activate(restoreKey).then(function (rr) {
        if (rr.ok) { refreshLicenseUI(); toast('已恢复开通：' + rr.license.tierName); }
        else { toast('恢复链接无效或已过期，请联系客服（kefu@gxccz.com）'); }
      });
    }
  });
})();
