/* 简历优化 — 权益校验 / 试用次数 v3
 * 权益以服务端为唯一权威：本地不持有签名 SECRET、不本地验卡。
 * 开通 = 服务端卡库里有这张卡、未过期、设备未超限（POST /jianli/api/license/verify）。
 * 本地只缓存服务端确认过的权益，每次打开页面都会向服务端复核，伪造即清除。
 * （结构克隆自爆款选题 v3；常量在本文件内自带，不依赖外部全局定义。）
 */
(function (global) {
  'use strict';

  var API_BASE = '/jianli/api';
  var LS_LICENSE = 'jl_license_v1';
  var LS_TRIAL = 'jl_trial_v1';
  var FP_KEY = 'jl_fp_v1';
  var FREE_TRIALS = 3;
  var TIERS = {
    M: { name: '月卡' },
    Y: { name: '年卡' },
    L: { name: '终身卡' }
  };

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  function quotaLeftFrom(r, lic) {
    if (typeof r.quota !== 'number') return lic && typeof lic.quotaLeft !== 'undefined' ? lic.quotaLeft : null;
    if (r.quota === 0) return null;               // 0 = 不限次
    return Math.max(0, r.quota - (r.used || 0));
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
        quotaLeft: quotaLeftFrom(r, null),
        activatedAt: new Date().toISOString()
      };
      try { localStorage.setItem(LS_LICENSE, JSON.stringify(lic)); } catch (e) {}
      notifyGate();
      return { ok: true, license: lic };
    }).catch(function () { return { ok: false, reason: 'network' }; });
  }

  function deactivate() { localStorage.removeItem(LS_LICENSE); }

  function trialLeft() {
    var used = 0;
    try { used = parseInt(localStorage.getItem(LS_TRIAL) || '0', 10) || 0; } catch (e) {}
    var left = Math.max(0, FREE_TRIALS - used);
    if (_remoteLeft !== null && _remoteLeft !== undefined) left = Math.min(left, _remoteLeft);
    return left;
  }

  function useTrial() {
    var left = trialLeft();
    if (left <= 0) return false;
    try { localStorage.setItem(LS_TRIAL, String(FREE_TRIALS - left + 1)); } catch (e) {}
    consumeRemote();
    return true;
  }

  /* ---------- 设备指纹 + 后端计次（轻档防白嫖） ---------- */
  var _remoteLeft = null;
  function canvasHash() {
    try {
      var c = document.createElement('canvas'); c.width = 220; c.height = 40;
      var x = c.getContext('2d');
      x.textBaseline = 'top'; x.font = '14px Arial';
      x.fillStyle = '#f60'; x.fillRect(10, 5, 80, 20);
      x.fillStyle = '#069'; x.fillText('gxccz-jl', 12, 8);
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
    return fetch(API_BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); });
  }
  function syncFromServerLeft(left) {
    if (typeof left !== 'number') return;
    _remoteLeft = left;
    try { localStorage.setItem(LS_TRIAL, String(FREE_TRIALS - Math.max(0, Math.min(FREE_TRIALS, left)))); } catch (e) {}
  }
  function notifyGate() {
    try { document.dispatchEvent(new Event('jl:license')); } catch (e) {}
    if (global._refreshLicenseUI) { try { global._refreshLicenseUI(); } catch (e) {} }
  }
  function fetchTrialStatus() {
    return postJson('/trial/status', { fp: fingerprint() })
      .then(function (r) { if (r) syncFromServerLeft(r.left); return r; })
      .catch(function () { return null; });
  }
  function consumeRemote() {
    return postJson('/trial/consume', { fp: fingerprint() })
      .then(function (r) {
        if (r) {
          syncFromServerLeft(r.left);
          if (!r.ok) { _remoteLeft = 0; try { localStorage.setItem(LS_TRIAL, String(FREE_TRIALS)); } catch (e) {} notifyGate(); }
        }
        return r;
      })
      .catch(function () { return null; });
  }
  function bindDevice(key) {
    return postJson('/license/verify', { key: key, fp: fingerprint() }).catch(function () { return null; });
  }
  /* 打开页面时向服务端复核本地缓存的权益：卡不存在/过期/设备超限 -> 立即清除 */
  function checkDeviceBinding() {
    var lic = readLicense();
    if (!lic || !lic.key) return Promise.resolve(null);
    return postJson('/license/verify', { key: lic.key, fp: fingerprint() }).then(function (r) {
      if (r && !r.ok) {
        deactivate();
        try { document.dispatchEvent(new Event('jl:revoked')); } catch (e) {}
        notifyGate();
      } else if (r && r.ok) {
        lic.tier = r.tier;
        lic.tierName = (TIERS[r.tier] || {}).name || r.tier;
        lic.expireAt = r.expire || null;
        lic.lifetime = r.tier === 'L';
        lic.quotaLeft = quotaLeftFrom(r, lic);
        try { localStorage.setItem(LS_LICENSE, JSON.stringify(lic)); } catch (e) {}
      }
      return r;
    }).catch(function () { return null; });
  }

  function isPro() { return !!readLicense(); }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      fetchTrialStatus().then(function () { notifyGate(); });
      checkDeviceBinding();
    });
  }
  global.JLLicense = {
    TIERS: TIERS,
    FREE_TRIALS: FREE_TRIALS,
    API_BASE: API_BASE,
    readLicense: readLicense,
    activate: activate,
    deactivate: deactivate,
    trialLeft: trialLeft,
    useTrial: useTrial,
    isPro: isPro,
    fingerprint: fingerprint,
    fetchTrialStatus: fetchTrialStatus,
    consumeRemote: consumeRemote,
    bindDevice: bindDevice,
    checkDeviceBinding: checkDeviceBinding
  };
})(window);
