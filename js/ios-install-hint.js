// js/ios-install-hint.js — gentle "add to Home Screen" hint for iPhone/iPad Safari.
//
// iOS never shows an install prompt (there is no beforeinstallprompt), so people who like the
// site have no idea they can keep it as an app icon. This adds ONE small, dismissible,
// in-flow banner (it pushes content down; it never overlays the page or any ad).
//
// Shown only when ALL of these are true:
//   - iPhone/iPad in real Safari (the Share → "Add to Home Screen" steps are accurate there)
//   - not already running as an installed app
//   - this is the visitor's 2nd+ visit (not a first impression)
//   - they have not dismissed it in the last 30 days
// It also records a GA4 event when the site is opened from the Home Screen, so adoption is measurable.
(function () {
  'use strict';

  var KEY_VISITS = 'srp_visits';
  var KEY_DISMISSED = 'srp_ios_hint_dismissed';
  var DISMISS_DAYS = 30;

  function store(op, key, value) {
    try {
      if (op === 'get') return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { /* private mode / blocked storage: behave as "no memory" */ }
    return null;
  }

  function track(name) {
    try { if (typeof window.gtag === 'function') window.gtag('event', name, { non_interaction: true }); } catch (e) {}
  }

  var ua = navigator.userAgent || '';
  var isIPhoneOrIPod = /iPhone|iPod/.test(ua);
  // iPadOS 13+ reports itself as a Mac, so tell it apart by touch support.
  var isIPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIPhoneOrIPod && !isIPad) return;

  var standalone = window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (standalone) {
    // Opened from the Home Screen icon. Count once per browsing session.
    try {
      if (!window.sessionStorage.getItem('srp_standalone_seen')) {
        window.sessionStorage.setItem('srp_standalone_seen', '1');
        window.addEventListener('load', function () { track('ios_standalone_launch'); });
      }
    } catch (e) {}
    return;
  }

  // Real Safari only: other iOS browsers and in-app browsers (Instagram, Facebook, Google app...)
  // have different or missing "Add to Home Screen" menus, so the steps below would be wrong.
  var isSafari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Twitter|Snapchat|TikTok/i.test(ua);
  if (!isSafari) return;

  // Visit counter: a "visit" is one browsing session (tab session), not one page view.
  var visits = parseInt(store('get', KEY_VISITS) || '0', 10) || 0;
  try {
    if (!window.sessionStorage.getItem('srp_visit_counted')) {
      window.sessionStorage.setItem('srp_visit_counted', '1');
      visits += 1;
      store('set', KEY_VISITS, String(visits));
    }
  } catch (e) {}
  if (visits < 2) return;

  var dismissedAt = parseInt(store('get', KEY_DISMISSED) || '0', 10) || 0;
  if (dismissedAt && (Date.now() - dismissedAt) < DISMISS_DAYS * 86400000) return;

  function build() {
    if (document.getElementById('srp-ios-hint')) return;

    var bar = document.createElement('div');
    bar.id = 'srp-ios-hint';
    bar.setAttribute('role', 'note');
    bar.style.cssText = 'display:flex;align-items:center;gap:10px;box-sizing:border-box;width:100%;' +
      'padding:10px 12px;background:#f5f0ff;color:#2d1b5a;border-bottom:1px solid #d9ccff;' +
      'font:500 14px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';

    var icon = document.createElement('img');
    icon.src = '/assets/logo-160.png';
    icon.alt = '';
    icon.width = 36; icon.height = 36;
    icon.style.cssText = 'flex:none;border-radius:8px;';

    var text = document.createElement('div');
    text.style.cssText = 'flex:1;min-width:0;';
    // Share glyph (square with up arrow) drawn inline so it matches what the user sees in Safari.
    text.innerHTML = 'Keep SpellRightPro on your Home Screen: tap ' +
      '<svg width="14" height="18" viewBox="0 0 14 18" aria-label="Share" style="vertical-align:-3px" fill="none" stroke="#7b2ff7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M7 1v10M3.8 4.2L7 1l3.2 3.2"/><path d="M4 7H2.5A1.5 1.5 0 0 0 1 8.5v7A1.5 1.5 0 0 0 2.5 17h9a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 11.5 7H10"/></svg>' +
      ' then <strong>Add to Home Screen</strong>.';

    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss');
    close.textContent = '×';
    close.style.cssText = 'flex:none;min-width:44px;min-height:44px;margin:-8px -6px -8px 0;border:0;background:transparent;' +
      'color:#5b3fa0;font-size:26px;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent;';
    close.addEventListener('click', function () {
      store('set', KEY_DISMISSED, String(Date.now()));
      track('ios_install_hint_dismissed');
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });

    bar.appendChild(icon);
    bar.appendChild(text);
    bar.appendChild(close);
    document.body.insertBefore(bar, document.body.firstChild);
    track('ios_install_hint_shown');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
