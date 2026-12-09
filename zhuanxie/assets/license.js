/* 转写纪要 — 权益校验 / 试用额度
 * 权益以服务端为唯一权威：本地不持有签名 SECRET、不本地验卡。
 * 开通 = 服务端卡库里有这张卡、未过期、设备未超限（POST /zhuanxie/api/license/verify）。
 * 本地只缓存服务端确认过的权益，每次打开页面都会向服务端复核，伪造即清除。
 * 付费额度（分钟）以服务端 /api/quota 为准；免费试用为每设备 300 秒，服务端记账。
 */
(function (global) {
  'use strict';

  var LS_LICENSE = 'zx_license_v1';
  var LS_TRIAL = 'zx_trial_v1';
  var FP_KEY = 'zx_fp_v1';
  var API = '/zhuanxie/api';
  var TIERS = {
    M: { name: '月卡', minutes: 600 },
    Y: { name: '年卡', minutes: 4000 },
    L: { name: '终身卡', minutes: 12000 }
  };
  var TRIAL_SECONDS = 300;

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  function readLicense() {
    try {
      var raw = localStorage.getItem(LS_LICENSE);
      if (!raw) return null;
      var lic = JSON.parse(raw);
      if (lic.expireAt && new Date(lic.expireAt).getTime() < Date.now()) return null;
      return lic;
    } catch (e) { return null; }
  }

  function activate(key) {
    key = String(key || '').toUpperCase().trim();
    if (!key) return Promise.resolve({ ok: false, reason: 'empty-key' });
    return postJson('/license/verify', { key: key, fp: fingerprint() }).then(function (r) {
      if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || 'verify-failed' };
      var lic = {
        key: key,
        tier: r.tier,
        tierName: (TIERS[r.tier] || {}).name || r.tier,
        expireAt: r.expire || null,
        lifetime: r.tier === 'L',
        minutesLeft: (typeof r.minutesLeft === 'number') ? r.minutesLeft : null,
        activatedAt: new Date().toISOString()
      };
      try { localStorage.setItem(LS_LICENSE, JSON.stringify(lic)); } catch (e) {}
      notifyGate();
      return { ok: true, license: lic };
    }).catch(function () { return { ok: false, reason: 'network' }; });
  }

  function deactivate() { try { localStorage.removeItem(LS_LICENSE); } catch (e) {} }

  function isPro() { return !!readLicense(); }

  /* ---------- 额度（分钟/秒，服务端为准，本地只做展示缓存） ---------- */
  var _quota = null;      // {minutesTotal, minutesUsed, minutesLeft}
  var _trialLeftSec = null;
  function quota() { return _quota; }
  function trialLeftSec() {
    if (typeof _trialLeftSec === 'number') return _trialLeftSec;
    try {
      var v = parseInt(localStorage.getItem(LS_TRIAL) || '', 10);
      if (!isNaN(v)) return v;
    } catch (e) {}
    return TRIAL_SECONDS;
  }
  function fetchQuota() {
    var lic = readLicense();
    if (!lic || !lic.key) return Promise.resolve(null);
    return postJson('/quota', { key: lic.key, fp: fingerprint() }).then(function (r) {
      if (r && r.ok) {
        _quota = { minutesTotal: r.minutesTotal, minutesUsed: r.minutesUsed, minutesLeft: r.minutesLeft };
        lic.minutesLeft = r.minutesLeft;
        try { localStorage.setItem(LS_LICENSE, JSON.stringify(lic)); } catch (e) {}
      } else if (r && !r.ok) {
        deactivate();
        try { document.dispatchEvent(new Event('zx:revoked')); } catch (e) {}
        notifyGate();
      }
      return r;
    }).catch(function () { return null; });
  }
  function fetchTrialStatus() {
    return postJson('/trial/status', { fp: fingerprint() })
      .then(function (r) {
        if (r && typeof r.trialLeftSec === 'number') {
          _trialLeftSec = r.trialLeftSec;
          try { localStorage.setItem(LS_TRIAL, String(r.trialLeftSec)); } catch (e) {}
        }
        return r;
      })
      .catch(function () { return null; });
  }

  /* ---------- 设备指纹（与兄弟工具同法） ---------- */
  function canvasHash() {
    try {
      var c = document.createElement('canvas'); c.width = 220; c.height = 40;
      var x = c.getContext('2d');
      x.textBaseline = 'top'; x.font = '14px Arial';
      x.fillStyle = '#f60'; x.fillRect(10, 5, 80, 20);
      x.fillStyle = '#069'; x.fillText('gxccz-fp', 12, 8);
      x.fillStyle = 'rgba(102,204,0,0.7)'; x.fillText('gxccz tools', 90, 20);
      return c.toDataURL().slice(-300);
    } catch (e) { return 'nocanvas'; }
  }
  function webglInfo() {
    try {
      var cv = document.createElement('canvas');
      var gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
      if (!gl) return 'nowebgl';
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var v = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      var r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return String(v) + '|' + String(r);
    } catch (e) { return 'nowebgl'; }
  }
  var _fp = null;
  function fingerprint() {
    if (_fp) return _fp;
    try { var saved = localStorage.getItem(FP_KEY); if (saved) { _fp = saved; return _fp; } } catch (e) {}
    var parts = [
      navigator.userAgent || '',
      navigator.language || '',
      (navigator.languages || []).join(','),
      screen.width + 'x' + screen.height + 'x' + screen.colorDepth,
      String(new Date().getTimezoneOffset()),
      (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || '',
      String(navigator.hardwareConcurrency || ''),
      String(navigator.deviceMemory || ''),
      navigator.platform || '',
      webglInfo(),
      canvasHash()
    ];
    _fp = 'fp1_' + fnv1a(parts.join('||')).toString(36) + fnv1a(parts.join('||') + '|b').toString(36);
    try { localStorage.setItem(FP_KEY, _fp); } catch (e) {}
    return _fp;
  }
  function postJson(path, data) {
    return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); });
  }
  function notifyGate() {
    try { document.dispatchEvent(new Event('zx:license')); } catch (e) {}
    if (global._refreshLicenseUI) { try { global._refreshLicenseUI(); } catch (e) {} }
  }
  /* 打开页面时向服务端复核本地缓存的权益：卡不存在/过期/设备超限 -> 立即清除 */
  function checkDeviceBinding() {
    var lic = readLicense();
    if (!lic || !lic.key) return Promise.resolve(null);
    return fetchQuota();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      fetchTrialStatus().then(function () { notifyGate(); });
      checkDeviceBinding();
    });
  }
  global.ZXLicense = {
    TIERS: TIERS,
    TRIAL_SECONDS: TRIAL_SECONDS,
    API: API,
    readLicense: readLicense,
    activate: activate,
    deactivate: deactivate,
    isPro: isPro,
    fingerprint: fingerprint,
    postJson: postJson,
    fetchTrialStatus: fetchTrialStatus,
    fetchQuota: fetchQuota,
    quota: quota,
    trialLeftSec: trialLeftSec,
    checkDeviceBinding: checkDeviceBinding
  };
})(window);
