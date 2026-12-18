// 每日枣报 · 阅读行为埋点：可见停留时长 + 读到底完成量
// 按 rid(浏览器本地随机 ID) + 期号去重；仅统计页面可见时间；离开/切后台时一次性上报。
(function () {
  'use strict';
  if (window.__zaobaoReadTrack) return;
  window.__zaobaoReadTrack = true;

  var KEY = 'zaobao:rid';
  var rid = null;
  try { rid = localStorage.getItem(KEY); } catch (e) {}
  if (!rid) {
    rid = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(KEY, rid); } catch (e) {}
  }
  if (!rid) return;

  var MAX_SEC = 3600; // 单期最多计 1 小时，防止挂着过夜
  var MIN_SEC = 3;    // 少于 3 秒视为误触，不上报
  var DONE_SEC = 8;   // 至少读 8 秒且滚动到底才算完成，避免秒拉到底

  var state = { date: '', sec: 0, done: false, sent: false, timer: null };

  function currentDate() {
    var el = document.querySelector('[data-read-date]');
    return el ? (el.getAttribute('data-read-date') || '') : '';
  }

  function report() {
    if (!state.date || state.sent) return;
    if (state.sec < MIN_SEC && !state.done) return;
    state.sent = true;
    var payload = JSON.stringify({
      date: state.date,
      seconds: Math.round(state.sec),
      complete: !!state.done,
      rid: rid
    });
    try {
      var blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      if (navigator.sendBeacon && navigator.sendBeacon('/api/read', blob)) return;
    } catch (e) {}
    try {
      var x = new XMLHttpRequest();
      x.open('POST', '/api/read', false);
      x.setRequestHeader('Content-Type', 'application/json;charset=utf-8');
      x.send(payload);
    } catch (e) {}
  }

  function reset(date) {
    report(); // 先结算上一期
    state.date = date || '';
    state.sec = 0;
    state.done = false;
    state.sent = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    if (state.date) state.timer = setInterval(tick, 1000);
  }

  function checkDone() {
    if (!state.date || state.done || state.sec < DONE_SEC) return;
    var el = document.querySelector('[data-read-date]');
    if (!el) return;
    var rect = el.getBoundingClientRect();
    var nearBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 160);
    var reachedEnd = rect.height > 0 && rect.bottom <= window.innerHeight + 160;
    if (nearBottom || reachedEnd) state.done = true;
  }

  function tick() {
    if (state.sent) return;
    if (document.visibilityState === 'visible' && state.sec < MAX_SEC) state.sec += 1;
  }

  reset(currentDate());
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') report();
  });
  window.addEventListener('pagehide', function () { report(); });
  window.addEventListener('scroll', function () { checkDone(); }, { passive: true });

  // SPA：hash 路由会整体替换文章容器，检测 data-read-date 变化以结算旧期、开启新期
  try {
    var mo = new MutationObserver(function () {
      var d = currentDate();
      if (d && d !== state.date) {
        reset(d);
      } else if (!d && state.date) {
        report();
        reset('');
      }
    });
    mo.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['data-read-date']
    });
  } catch (e) {}
})();
