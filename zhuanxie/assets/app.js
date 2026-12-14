/* 转写纪要 — 工具逻辑：上传 → 建任务 → 轮询 → 渲染纪要/转写稿 → 复制/下载 */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var API = ZXLicense.API;
  var MAX_BYTES = 100 * 1024 * 1024;
  var ALLOWED = ['mp3', 'm4a', 'wav', 'ogg'];

  var file = null;
  var localDurationSec = null;
  var jobTimer = null;
  var lastResult = null;

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtMin(sec) {
    if (typeof sec !== 'number') return '—';
    if (sec < 60) return sec + ' 秒';
    return Math.round(sec / 60) + ' 分钟';
  }
  function fmtSize(b) {
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1024 / 1024).toFixed(1) + ' MB';
  }

  /* ---------- 顶栏权益/额度展示 ---------- */
  function refreshLicenseUI() {
    var lic = ZXLicense.readLicense();
    var info = $('#lic-info');
    var pill = $('#quota-pill');
    if (lic) {
      info.style.display = '';
      info.textContent = lic.tierName + (lic.lifetime ? ' · 终身' : ' · 至 ' + String(lic.expireAt || '').slice(0, 10));
      ZXLicense.fetchQuota().then(function () {
        var q = ZXLicense.quota();
        if (q) pill.textContent = '剩余额度 ' + q.minutesLeft + ' 分钟';
        refreshQuotaLine();
      });
    } else {
      info.style.display = 'none';
      ZXLicense.fetchTrialStatus().then(function () {
        pill.textContent = '免费试用剩余 ' + fmtMin(ZXLicense.trialLeftSec());
        refreshQuotaLine();
      });
    }
    refreshQuotaLine();
  }
  function refreshQuotaLine() {
    var el = $('#quota-line');
    if (!el) return;
    var lic = ZXLicense.readLicense();
    if (lic) {
      var q = ZXLicense.quota();
      el.textContent = q
        ? '已开通 ' + lic.tierName + '：共 ' + q.minutesTotal + ' 分钟，已用 ' + q.minutesUsed + ' 分钟，剩余 ' + q.minutesLeft + ' 分钟（按音频时长向上取整到分钟扣减）。'
        : '已开通 ' + lic.tierName + '，额度查询中…';
    } else {
      el.textContent = '未开通：可免费试用 ' + fmtMin(ZXLicense.trialLeftSec()) + '（每台设备共 5 分钟）。开通后按分钟扣额度，转写失败自动退回。';
    }
  }
  window._refreshLicenseUI = refreshLicenseUI;
  document.addEventListener('zx:revoked', function () { toast('开通状态已被服务端撤销，请重新开通或联系客服'); refreshLicenseUI(); });

  /* ---------- 文件选择 ---------- */
  function setFile(f) {
    if (!f) return;
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    if (ALLOWED.indexOf(ext) < 0) { toast('只支持 mp3 / m4a / wav / ogg'); return; }
    if (f.size > MAX_BYTES) { toast('文件超过 100MB 上限'); return; }
    file = f;
    localDurationSec = null;
    $('#file-name').textContent = f.name;
    $('#file-meta').textContent = fmtSize(f.size) + ' · 时长读取中…';
    $('#file-card').style.display = '';
    $('#btn-start').disabled = false;
    try {
      var url = URL.createObjectURL(f);
      var au = new Audio();
      au.preload = 'metadata';
      au.onloadedmetadata = function () {
        localDurationSec = au.duration;
        $('#file-meta').textContent = fmtSize(f.size) + ' · 约 ' + fmtMin(Math.round(au.duration)) + '（上传后由服务器精确计算）';
        URL.revokeObjectURL(url);
      };
      au.onerror = function () {
        $('#file-meta').textContent = fmtSize(f.size) + ' · 时长将在上传后由服务器计算';
        URL.revokeObjectURL(url);
      };
      au.src = url;
    } catch (e) {
      $('#file-meta').textContent = fmtSize(f.size) + ' · 时长将在上传后由服务器计算';
    }
  }
  function bindUpload() {
    var dz = $('#drop'), input = $('#file-input');
    dz.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () { setFile(input.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); });
    });
    dz.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      setFile(f);
    });
    $('#btn-start').addEventListener('click', startJob);
  }

  /* ---------- 建任务（XHR 上传带进度） ---------- */
  function setProgress(pct, text) {
    $('#job-zone').style.display = '';
    $('#job-bar').style.width = (pct == null ? 100 : pct) + '%';
    $('#job-bar-wrap').classList.toggle('indet', pct == null);
    $('#job-status').textContent = text;
  }
  function startJob() {
    if (!file) { toast('先选择音频文件'); return; }
    var lic = ZXLicense.readLicense();
    var fd = new FormData();
    fd.append('file', file);
    fd.append('fp', ZXLicense.fingerprint());
    if (lic && lic.key) fd.append('key', lic.key);
    $('#btn-start').disabled = true;
    $('#result-zone').style.display = 'none';
    setProgress(0, '上传中… 0%');
    var xhr = new XMLHttpRequest();
    xhr.open('POST', API + '/transcribe');
    xhr.upload.onprogress = function (e) {
      if (e.lengthComputable) {
        var pct = Math.round(e.loaded / e.total * 100);
        setProgress(pct, '上传中… ' + pct + '%');
      }
    };
    xhr.onload = function () {
      var j = null;
      try { j = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status === 200 && j && j.jobId) {
        setProgress(null, '已提交，排队中…（本次约 ' + j.minutes + ' 分钟' + (j.durationEstimated ? '，时长为估算' : '') + '）');
        pollJob(j.jobId);
      } else {
        $('#btn-start').disabled = false;
        var msg = (j && (j.message || j.error)) || ('提交失败（HTTP ' + xhr.status + '）');
        setProgress(0, '✗ ' + msg);
        toast(msg);
        if (j && (j.error === 'insufficient-minutes' || j.error === 'trial-insufficient')) {
          document.getElementById('pricing').scrollIntoView({ behavior: 'smooth' });
        }
        refreshLicenseUI();
      }
    };
    xhr.onerror = function () {
      $('#btn-start').disabled = false;
      setProgress(0, '✗ 上传网络失败，请重试');
    };
    xhr.send(fd);
  }
  function pollJob(jobId) {
    if (jobTimer) clearInterval(jobTimer);
    jobTimer = setInterval(function () {
      fetch(API + '/job/' + jobId).then(function (r) { return r.json(); }).then(function (j) {
        if (j.status === 'queued') setProgress(null, '排队中…');
        else if (j.status === 'processing') setProgress(null, '处理中：' + (j.progress || '转写中…'));
        else if (j.status === 'done') {
          clearInterval(jobTimer); jobTimer = null;
          $('#btn-start').disabled = false;
          setProgress(100, '✓ 完成（扣减 ' + j.minutes + ' 分钟）');
          lastResult = j;
          renderResult(j);
          refreshLicenseUI();
        } else if (j.status === 'failed') {
          clearInterval(jobTimer); jobTimer = null;
          $('#btn-start').disabled = false;
          setProgress(0, '✗ ' + (j.error || '处理失败') + '（额度已自动退回）');
          refreshLicenseUI();
        }
      }).catch(function () {});
    }, 2500);
  }

  /* ---------- 结果渲染与导出 ---------- */
  function renderResult(j) {
    var z = $('#result-zone');
    z.style.display = '';
    var m = j.minutesDoc || {};
    var html = '';
    html += '<div class="tcard"><h3 class="rtitle">会议纪要</h3>';
    if (m.summary) html += '<p class="sum">' + esc(m.summary) + '</p>';
    if (m.conclusions && m.conclusions.length) {
      html += '<h5>结论 / 决定</h5><ul class="rlist">' + m.conclusions.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>';
    }
    if (m.todos && m.todos.length) {
      html += '<h5>待办事项</h5><ul class="rlist">' + m.todos.map(function (t) {
        var extra = [t.owner, t.due].filter(Boolean).join(' · ');
        return '<li>' + esc(t.task) + (extra ? ' <span class="dim">（' + esc(extra) + '）</span>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    if (m.timeline && m.timeline.length) {
      html += '<h5>议题时间轴</h5><ul class="rlist tl">' + m.timeline.map(function (t) {
        return '<li><b>' + esc(t.time) + '</b> ' + esc(t.text) + '</li>';
      }).join('') + '</ul>';
    }
    var quiz = Array.isArray(m.quiz) ? m.quiz : [];
    html += '<div class="rbtns"><button class="btn btn-sm" id="cp-minutes">复制纪要</button>'
      + '<button class="btn btn-sm" id="dl-minutes">下载纪要 .txt</button>'
      + '<button class="btn btn-sm" id="cp-trans">复制转写全文</button>'
      + '<button class="btn btn-sm" id="dl-trans">下载转写稿 .txt</button>'
      + (quiz.length ? '<button class="btn btn-sm" id="cp-quiz">复制自测题</button>'
      + '<button class="btn btn-sm" id="dl-quiz">下载自测题 .txt</button>' : '')
      + '</div></div>';
    if (quiz.length) {
      html += '<div class="tcard"><h3 class="rtitle">自测题（据本段录音生成 · ' + quiz.length + ' 题）</h3>';
      quiz.forEach(function (q, i) {
        html += '<div class="quiz-q"><b>' + (i + 1) + '. ' + esc(q.q) + '</b><ul class="quiz-opts">'
          + (q.options || []).map(function (o, oi) { return '<li>' + 'ABCD'[oi] + '. ' + esc(o) + '</li>'; }).join('')
          + '</ul><p class="quiz-ans">答案：' + 'ABCD'[q.answer] + '　' + esc(q.explain || '') + '</p></div>';
      });
      html += '</div>';
    }
    html += '<details class="tcard trans"><summary>转写全文（带时间戳）</summary><pre>' + esc(j.timelineText || j.transcript || '') + '</pre></details>';
    z.innerHTML = html;
    $('#cp-minutes').onclick = function () { copyText(minutesText(j)); };
    $('#cp-trans').onclick = function () { copyText(j.timelineText || j.transcript || ''); };
    $('#dl-minutes').onclick = function () { download('会议纪要.txt', minutesText(j)); };
    $('#dl-trans').onclick = function () { download('转写稿.txt', (j.timelineText || j.transcript || '')); };
    if (quiz.length) {
      $('#cp-quiz').onclick = function () { copyText(quizText(j)); };
      $('#dl-quiz').onclick = function () { download('自测题.txt', quizText(j)); };
    }
    z.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function minutesText(j) {
    var m = j.minutesDoc || {};
    var out = ['会议纪要', '================', ''];
    if (m.summary) out.push('【摘要】', m.summary, '');
    if (m.conclusions && m.conclusions.length) {
      out.push('【结论 / 决定】');
      m.conclusions.forEach(function (c, i) { out.push((i + 1) + '. ' + c); });
      out.push('');
    }
    if (m.todos && m.todos.length) {
      out.push('【待办事项】');
      m.todos.forEach(function (t, i) {
        var extra = [t.owner, t.due].filter(Boolean).join(' · ');
        out.push((i + 1) + '. ' + t.task + (extra ? '（' + extra + '）' : ''));
      });
      out.push('');
    }
    if (m.timeline && m.timeline.length) {
      out.push('【议题时间轴】');
      m.timeline.forEach(function (t) { out.push(t.time + ' ' + t.text); });
      out.push('');
    }
    return out.join('\n');
  }
  function quizText(j) {
    var quiz = (j.minutesDoc && Array.isArray(j.minutesDoc.quiz)) ? j.minutesDoc.quiz : [];
    var out = ['自测题（据本段录音生成）', '================', ''];
    quiz.forEach(function (q, i) {
      out.push((i + 1) + '. ' + q.q);
      (q.options || []).forEach(function (o, oi) { out.push('   ' + 'ABCD'[oi] + '. ' + o); });
      out.push('   答案：' + 'ABCD'[q.answer] + '　' + (q.explain || ''));
      out.push('');
    });
    return out.join('\n');
  }
  function copyText(text) {
    function done() { toast('已复制'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择'); }
      document.body.removeChild(ta);
    }
  }
  function download(name, text) {
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- ?key= 售后恢复（客服凭订单发链接） ---------- */
  function restoreFromQuery() {
    var rk = new URLSearchParams(location.search).get('key');
    if (!rk) return;
    history.replaceState(null, '', location.pathname + location.hash);
    ZXLicense.activate(rk).then(function (rr) {
      if (rr.ok) { toast('已恢复开通：' + rr.license.tierName); refreshLicenseUI(); }
      else toast('恢复链接无效或已过期，请联系客服（kefu@gxccz.com）');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindUpload();
    restoreFromQuery();
    refreshLicenseUI();
  });
})();
