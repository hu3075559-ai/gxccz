/* 简历优化 — UI 逻辑
 * 流程：粘贴简历（+可选目标岗位）→ POST /jianli/api/optimize
 * 免费：服务端按试用计次，只回「问题清单」；付费：服务端验权益+扣精修次数，回完整改写稿。
 * 前端不自行判权益，扣次与校验全在服务端。
 */
(function () {
  'use strict';
  var API = '/jianli/api';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 顶部状态 ---------- */
  function refreshLicenseUI() {
    var lic = JLLicense.readLicense();
    var left = JLLicense.trialLeft();
    $$('.lic-zone').forEach(function (el) { el.style.display = lic ? '' : 'none'; });
    $$('.nolog-zone').forEach(function (el) { el.style.display = lic ? 'none' : ''; });
    if (lic) {
      var q = lic.quotaLeft === null || typeof lic.quotaLeft === 'undefined' ? '精修不限次' : '精修剩余 ' + lic.quotaLeft + ' 次';
      $('#lic-info').textContent = lic.tierName + (lic.lifetime ? ' · 终身有效' : ' · ' + String(lic.expireAt || '').slice(0, 10) + ' 到期') + ' · ' + q;
      $('#trial-pill').textContent = '已开通';
    } else {
      $('#trial-pill').textContent = '免费诊断剩余 ' + left + ' 次';
    }
  }
  window._refreshLicenseUI = refreshLicenseUI;

  function openPaywall(msg) {
    toast(msg || '免费诊断已用完，开通后可看完整改写稿');
    var el = $('#pricing');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  /* ---------- 渲染结果 ---------- */
  function renderDiagnosis(d) {
    var box = $('#issues-box');
    if (!d || !d.issues || !d.issues.length) { box.innerHTML = ''; return; }
    var html = '';
    if (d.summary) html += '<div class="sumcard"><b>总评</b><p>' + esc(d.summary) + '</p></div>';
    html += '<ol class="issues">';
    d.issues.forEach(function (it) {
      html += '<li><div class="issue-head"><span class="echip">' + esc(it.category || '问题') + '</span></div>'
        + '<p class="issue-problem">' + esc(it.problem || '') + '</p>'
        + '<p class="issue-dir"><span>改法</span>' + esc(it.direction || '') + '</p></li>';
    });
    html += '</ol>';
    box.innerHTML = html;
  }

  function renderRewrite(rw) {
    var area = $('#rewrite-zone');
    var sheet = $('#resume-sheet');
    if (!rw || !rw.sections || !rw.sections.length) { area.style.display = 'none'; return; }
    var html = '';
    rw.sections.forEach(function (sec) {
      html += '<div class="rs-sec"><h3>' + esc(sec.title || '') + '</h3>';
      String(sec.body || '').split('\n').forEach(function (line) {
        line = line.trim();
        if (!line) return;
        if (line.indexOf('· ') === 0) html += '<p class="rs-li">' + esc(line.slice(2)) + '</p>';
        else html += '<p>' + esc(line) + '</p>';
      });
      html += '</div>';
    });
    sheet.innerHTML = html;
    var notes = $('#rewrite-notes');
    if (rw.notes && rw.notes.length) {
      notes.innerHTML = '<b>改写说明</b>' + rw.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('');
      notes.style.display = '';
    } else { notes.style.display = 'none'; }
    area.style.display = '';
  }

  /* ---------- 提交优化 ---------- */
  var busy = false;
  function optimize() {
    if (busy) return;
    var resume = $('#resume-input').value.trim();
    var target = $('#target-input').value.trim();
    if (resume.length < 30) { toast('先把简历粘贴完整（至少 30 字）'); $('#resume-input').focus(); return; }
    var lic = JLLicense.readLicense();
    if (!lic && JLLicense.trialLeft() <= 0) { openPaywall(); return; }

    busy = true;
    var btn = $('#btn-optimize');
    btn.disabled = true;
    btn.textContent = lic ? '正在精修（约 30-60 秒）…' : '正在诊断（约 20 秒）…';
    $('#result-empty').style.display = 'none';

    fetch(API + '/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume: resume, target: target, fp: JLLicense.fingerprint(), key: lic ? lic.key : '' })
    }).then(function (r) {
      return r.json().then(function (j) { return { code: r.status, j: j }; });
    }).then(function (r) {
      var j = r.j || {};
      if (r.code !== 200 || j.ok === false) {
        if (j.reason === 'trial-exhausted' || j.reason === 'ip') {
          JLLicense.fetchTrialStatus().then(refreshLicenseUI);
          openPaywall(j.reason === 'ip' ? '今日试用次数已达上限，开通后可继续' : undefined);
        } else if (j.reason === 'quota-exceeded') {
          toast('本档精修次数已用完，续费或升级后可继续');
          refreshLicenseUI();
          var el = $('#pricing'); if (el) el.scrollIntoView({ behavior: 'smooth' });
        } else if (j.reason === 'unknown-key' || j.reason === 'expired' || j.reason === 'device-limit') {
          JLLicense.deactivate();
          refreshLicenseUI();
          toast('开通状态已失效，请重新付款开通；如已付款请联系客服（kefu@gxccz.com）恢复');
        } else {
          toast(j.error || '生成失败，请重试');
        }
        return;
      }
      renderDiagnosis(j.diagnosis);
      if (j.mode === 'full') {
        renderRewrite(j.rewritten);
        if (lic) { lic.quotaLeft = j.quotaLeft; try { localStorage.setItem('jl_license_v1', JSON.stringify(lic)); } catch (e) {} }
        toast('精修完成');
      } else {
        $('#rewrite-zone').style.display = 'none';
        $('#diag-cta').style.display = '';
        toast('诊断完成：这是问题清单，开通后可看完整改写稿');
      }
      if (typeof j.left === 'number') JLLicense.fetchTrialStatus().then(refreshLicenseUI); else refreshLicenseUI();
      $('#result-zone').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () {
      toast('网络异常，请重试');
    }).then(function () {
      busy = false;
      btn.disabled = false;
      btn.textContent = '开始优化';
    });
  }

  /* ---------- 绑定 ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $('#btn-optimize').onclick = optimize;
    var cnt = $('#char-count');
    var input = $('#resume-input');
    var upd = function () { cnt.textContent = input.value.length + ' 字'; };
    input.addEventListener('input', upd); upd();

    var pb = $('#btn-print');
    if (pb) pb.onclick = function () { window.print(); };

    /* 售后恢复：客服凭订单发的 ?key= 链接 */
    var rk = new URLSearchParams(location.search).get('key');
    if (rk) {
      history.replaceState(null, '', location.pathname + location.hash);
      JLLicense.activate(rk).then(function (rr) {
        if (rr.ok) { refreshLicenseUI(); toast('已恢复开通：' + rr.license.tierName); }
        else toast('恢复链接无效或已过期，请联系客服（kefu@gxccz.com）');
      });
    }
    refreshLicenseUI();
  });
  document.addEventListener('jl:license', refreshLicenseUI);
})();
