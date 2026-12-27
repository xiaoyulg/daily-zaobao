// 每日枣报后端：浏览量、留言、管理后台。静态资源由 ASSETS binding 提供。

var SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
};

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign(
      { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      SEC_HEADERS,
      headers || {}
    )
  });
}

function withSecHeaders(res) {
  var h = new Headers(res.headers);
  Object.keys(SEC_HEADERS).forEach(function (k) { if (!h.has(k)) h.set(k, SEC_HEADERS[k]); });
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// 仅允许 http/https，阻断 javascript: / data: 等 URL 直入 href
function safeUrl(u) {
  var s = String(u == null ? '' : u).trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function clientIP(req) {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'unknown';
}

async function rateLimit(kv, req, bucket, limit, ttl) {
  var minute = Math.floor(Date.now() / 60000);
  var k = 'rl:' + bucket + ':' + clientIP(req) + ':' + minute;
  var used = parseInt(await kv.get(k) || '0', 10) || 0;
  if (used >= limit) return true;
  await kv.put(k, String(used + 1), { expirationTtl: ttl || 120 });
  return false;
}

// 统一内部密钥：仅从 Cloudflare Worker Secrets 读取，仓库不存明文
function subKey(env) {
  return (env && (env.ZAOBAO_SUB_KEY || env.RULES_REFRESH_KEY || env.SUB_LIST_KEY)) || '';
}

async function hashPw(salt, pw) {
  var enc = new TextEncoder();
  var base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  var bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, base, 256);
  return Array.from(new Uint8Array(bits)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

async function sha256(text) {
  var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}

function getCookie(req, name) {
  var raw = req.headers.get('Cookie') || '';
  var parts = raw.split(';');
  for (var i = 0; i < parts.length; i++) {
    var seg = parts[i].trim();
    var eq = seg.indexOf('=');
    if (eq > 0 && seg.slice(0, eq) === name) return seg.slice(eq + 1);
  }
  return null;
}

function beijingStamp() {
  var d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

function validDate(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s || '');
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function shareHTML(o) {
  var site = '每日枣报';
  var desc = o.desc || '每天十条要闻，附枣评。独立、克制、有态度。';
  var body = '';
  if (o.lead) body += '<p class="lead">' + esc(o.lead) + '</p>';
  if (o.quote) body += '<blockquote>' + esc(o.quote) + '</blockquote>';
  if (o.extra) body += '<p class="extra">' + esc(o.extra) + '</p>';
  body += '<a class="cta" href="' + esc(o.back) + '">阅读全文 →</a>';
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
    '<title>' + esc(o.title) + ' · ' + site + '</title>' +
    '<meta name="description" content="' + esc(desc) + '">' +
    '<meta property="og:type" content="article">' +
    '<meta property="og:site_name" content="' + site + '">' +
    '<meta property="og:title" content="' + esc(o.title) + ' · ' + site + '">' +
    '<meta property="og:description" content="' + esc(desc) + '">' +
    '<meta property="og:image" content="' + esc(o.image) + '">' +
    '<meta property="og:url" content="' + esc(o.canonical) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:title" content="' + esc(o.title) + ' · ' + site + '">' +
    '<meta name="twitter:description" content="' + esc(desc) + '">' +
    '<meta name="twitter:image" content="' + esc(o.image) + '">' +
    '<link rel="icon" type="image/svg+xml" href="/assets/zao.svg">' +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;background:#faf7f2;color:#2a2520}' +
    '.hero{background:linear-gradient(135deg,#7a1a16,#b33028);color:#fff;padding:38px 24px 34px;text-align:center}' +
    '.mark{display:inline-flex;align-items:center;gap:8px;font-size:13px;letter-spacing:2px;opacity:.85;margin-bottom:18px}' +
    '.mark i{width:22px;height:22px;border-radius:50%;background:#fff;color:#b33028;font-style:normal;display:inline-flex;align-items:center;justify-content:center;font-family:serif;font-weight:700}' +
    'h1{font-family:Georgia,"Songti SC","SimSun",serif;font-size:30px;line-height:1.35;margin:0 auto;max-width:680px;font-weight:600}' +
    '.date{margin-top:14px;font-size:13px;opacity:.8;letter-spacing:1px}' +
    'main{max-width:680px;margin:0 auto;padding:30px 24px 60px}' +
    '.lead{font-size:17px;line-height:1.8;color:#4a423a;margin:0 0 18px}' +
    'blockquote{margin:0 0 20px;padding:18px 20px;background:#fff;border-left:4px solid #b33028;border-radius:0 10px 10px 0;font-family:Georgia,"Songti SC",serif;font-size:22px;line-height:1.6;color:#8f201b;box-shadow:0 2px 12px rgba(120,40,30,.06)}' +
    '.extra{font-size:15px;line-height:1.85;color:#4a423a;margin:0 0 28px}' +
    '.cta{display:inline-block;background:#b33028;color:#fff;text-decoration:none;padding:12px 28px;border-radius:999px;font-size:15px}' +
    '.cta:hover{background:#8f201b}' +
    '@media(max-width:480px){h1{font-size:25px}blockquote{font-size:20px}}' +
    '</style></head><body>' +
    '<div class="hero"><div class="mark"><i>枣</i> ZAOBAO DAILY</div>' +
    '<h1>' + esc(o.title) + '</h1><div class="date">' + esc(o.date) + (o.no ? ' · 第 ' + o.no + ' 条' : '') + '</div></div>' +
    '<main>' + body + '</main></body></html>';
}

async function handleShare(req, env, url) {
  var date = (url.searchParams.get('date') || '').slice(0, 10);
  var no = parseInt(url.searchParams.get('no') || '0', 10) || 0;
  if (!validDate(date)) return new Response('bad date', { status: 400 });

  var assetReq = new Request(new URL('/posts/' + date + '.json', url.origin).toString());
  var res = await env.ASSETS.fetch(assetReq);
  if (!res.ok) return new Response('not found', { status: 404 });
  var issue;
  try { issue = await res.json(); } catch (e) { return new Response('bad json', { status: 500 }); }

  var item = no > 0 && issue.items && issue.items[no - 1] ? issue.items[no - 1] : null;
  var origin = url.origin;
  var image = origin + '/assets/cover.png';
  var back = origin + '/#/' + date;
  var title, desc, extra = '';
  if (item) {
    title = item.title || ('每日枣报 · ' + date);
    desc = item.quote || (item.facts || '').slice(0, 110) || ('每日枣报 · ' + date);
    if (item.facts) extra = item.facts;
    back = origin + '/#/' + date;
  } else {
    title = issue.subtitle || ('每日枣报 · ' + date);
    desc = issue.lead || (issue.editorNote || '').slice(0, 90) || (issue.goldenQuotes && issue.goldenQuotes[0]) || ('每日枣报 · ' + date);
  }
  var canonical = origin + '/s?date=' + date + (no ? '&no=' + no : '');
  var html = shareHTML({
    title: title, desc: desc, quote: item ? (item.quote || '') : ((issue.editorNote || '').slice(0, 70) || (issue.goldenQuotes && issue.goldenQuotes[0]) || ''),
    lead: item ? '' : (issue.lead || ''), extra: extra, date: date, no: no,
    image: image, canonical: canonical, back: back
  });
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
  });
}

// ============ 搜索引擎收录：服务端渲染的可索引静态页 ============
// 首页是 hash 路由 SPA，爬虫只能拿到空壳。这里为每一期生成一份带全文的静态 HTML，
// 放在 /p/YYYY-MM-DD，配 canonical / og / JSON-LD，供 Google、百度抓取。

function srcLink(s) {
  if (s && typeof s === 'object') {
    var name = esc(s.name || s.title || s.url || '来源');
    var u = safeUrl(s.url);
    return u ? '<a href="' + esc(u) + '" rel="noopener noreferrer">' + name + '</a>' : name;
  }
  var nm = esc(String(s || '来源'));
  return '<a href="https://www.baidu.com/s?wd=' + encodeURIComponent(String(s || '')) + '" rel="noopener noreferrer">' + nm + '</a>';
}

function markQuote(text, q) {
  var t = esc(text);
  var qe = q ? esc(q) : '';
  if (!qe) return t;
  var i = t.indexOf(qe);
  if (i < 0) return t;
  return t.slice(0, i) + '<span class="hl">' + qe + '</span>' + t.slice(i + qe.length);
}

function hasSourceSpans(it) {
  return !!(it && Array.isArray(it.sourceSpans) && it.sourceSpans.length);
}

function inlineSourceHTML(it, span) {
  var sources = (it && it.sources) || [];
  var picked = [];
  (Array.isArray(span.sourceIndexes) ? span.sourceIndexes : []).forEach(function (ix) {
    if (typeof ix === 'number' && ix % 1 === 0 && ix >= 0 && sources[ix]) picked.push(sources[ix]);
  });
  var names = picked.map(function (s) {
    return (s && typeof s === 'object') ? (s.name || s.title || s.url || '来源') : String(s || '来源');
  }).filter(Boolean);
  if (!names.length) return '';
  var label = '源<sup>' + names.length + '</sup>';
  var title = '该段信息源 · ' + names.length + ' 家：' + names.join('、');
  for (var i = 0; i < picked.length; i++) {
    var url = (picked[i] && typeof picked[i] === 'object') ? picked[i].url : null;
    if (url) {
      var su = safeUrl(url);
      if (su) return '<a class="src-inl" href="' + esc(su) + '" title="' + esc(title) + '" rel="noopener noreferrer">' + label + '</a>';
    }
  }
  return '<span class="src-inl" title="' + esc(title) + '">' + label + '</span>';
}

function renderFactsHTML(it, prefix) {
  var raw = String((it && it.facts) || '');
  if (!raw) return '';
  var spans = (it && Array.isArray(it.sourceSpans)) ? it.sourceSpans : [];
  if (!spans.length) return esc(raw);
  var out = '', pos = 0, seq = 0;
  spans.forEach(function (sp) {
    if (!sp || typeof sp.after !== 'string' || !sp.after) return;
    var at = raw.indexOf(sp.after, pos);
    if (at < 0) return;
    var end = at + sp.after.length;
    out += esc(raw.slice(pos, end));
    seq += 1;
    out += inlineSourceHTML(it, sp);
    pos = end;
  });
  return out + esc(raw.slice(pos));
}

function articleHTML(issue, date, origin) {
  var title = issue.subtitle || issue.title || ('每日枣报 · ' + date);
  var fullTitle = title + ' · 每日枣报';
  var desc = issue.lead || (issue.editorNote || '').slice(0, 90) || (issue.goldenQuotes && issue.goldenQuotes[0]) || ('每日枣报 ' + date + ' 十条要闻与枣评');
  var canonical = origin + '/p/' + date;
  var image = origin + '/assets/cover.png';

  var items = issue.items || [];
  var body = '';
  var edu = issue.education;
  if (edu && edu.items && edu.items.length) {
    body += '<section class="education"><h2>' + esc(edu.title || '教育观察 · 中外要闻') + '</h2>';
    var eduNew = false;
    edu.items.forEach(function (it) {
      if (it && it.comment) eduNew = true;
    });
    edu.items.forEach(function (it, i) {
      if (!it) return;
      body += '<article class="news-item"><h2>' + esc(it.title || it.headline || '') + '</h2>';
      if (it.facts) body += '<p class="facts">' + renderFactsHTML(it, 'e-' + (i + 1)) + '</p>';
      if (it.comment) body += '<div class="comment"><span class="comment-label">枣 评</span>' + markQuote(it.comment, it.quote) + '</div>';
      if (!hasSourceSpans(it) && it.sources && it.sources.length) {
        body += '<p class="sources">来源：' + it.sources.map(srcLink).join(' · ') + '</p>';
      }
      body += '</article>';
    });
    if (edu.analysis && !eduNew) {
      body += '<div class="comment"><span class="comment-label">汇 总 点 评</span>' + esc(edu.analysis) + '</div>';
      if (edu.quote) body += '<blockquote>' + esc(edu.quote) + '</blockquote>';
    }
    body += '</section>';
  }
  items.forEach(function (it, i) {
    body += '<article class="news-item"><h2>' + pad2(i + 1) + ' ' + esc(it.title || '') + '</h2>';
    if (it.facts) body += '<p class="facts">' + renderFactsHTML(it, 'n-' + (i + 1)) + '</p>';
    if (it.comment) body += '<div class="comment"><span class="comment-label">' + (i === items.length - 1 ? '轻松收尾' : '枣 评 · 吐槽') + '</span>' + markQuote(it.comment, it.quote) + '</div>';
    if (!hasSourceSpans(it) && it.sources && it.sources.length) {
      body += '<p class="sources">来源：' + it.sources.map(srcLink).join(' · ') + '</p>';
    }
    body += '</article>';
  });
  // 7.3.2 总编辑时间：一段成文色块，不再用编号列表
  var editorNote = String((issue.editorNote || '').toString()).trim();
  if (!editorNote && issue.goldenQuotes && issue.goldenQuotes.length) {
    var merged = '';
    issue.goldenQuotes.forEach(function (q) {
      q = String(q || '').trim();
      if (q) merged += q + (/[。！？…]$/.test(q) ? '' : '。');
    });
    editorNote = merged;
  }
  if (editorNote) {
    body += '<section class="editor-note"><div class="editor-kicker">总 编 辑 时 间</div>' +
      '<div class="manifesto-quote">' + esc(editorNote) + '</div></section>';
  }
  var quoteArr = (issue.goldenQuotes || []).slice(0, 5);
  var ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: title,
    description: desc,
    datePublished: date,
    dateModified: date,
    image: image,
    author: { '@type': 'Organization', name: '每日枣报' },
    publisher: { '@type': 'Organization', name: '每日枣报', logo: { '@type': 'ImageObject', url: image } },
    mainEntityOfPage: canonical
  };

  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
    '<title>' + esc(fullTitle) + '</title>' +
    '<meta name="description" content="' + esc(desc) + '">' +
    '<link rel="canonical" href="' + esc(canonical) + '">' +
    '<meta property="og:type" content="article">' +
    '<meta property="og:site_name" content="每日枣报">' +
    '<meta property="og:title" content="' + esc(fullTitle) + '">' +
    '<meta property="og:description" content="' + esc(desc) + '">' +
    '<meta property="og:image" content="' + esc(image) + '">' +
    '<meta property="og:url" content="' + esc(canonical) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:title" content="' + esc(fullTitle) + '">' +
    '<meta name="twitter:description" content="' + esc(desc) + '">' +
    '<meta name="twitter:image" content="' + esc(image) + '">' +
    '<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">' +
    '<link rel="icon" type="image/svg+xml" href="/assets/zao.svg">' +
    '<script src="/assets/readtrack.js" defer></script>' +
    '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>' +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;background:#faf7f2;color:#2a2520;line-height:1.8}' +
    '.wrap{max-width:720px;margin:0 auto;padding:0 20px}' +
    'header{background:linear-gradient(135deg,#7a1a16,#b33028);color:#fff;padding:34px 20px 30px}' +
    'header .wrap{padding:0}.brand{font-size:13px;letter-spacing:2px;opacity:.85;text-decoration:none;color:#fff}' +
    'h1{font-family:Georgia,"Songti SC","SimSun",serif;font-size:28px;line-height:1.4;margin:14px 0 8px;font-weight:600}' +
    '.date{font-size:13px;opacity:.8;letter-spacing:1px}' +
    'main{padding:26px 20px 60px}.lead-block{margin:28px 0 34px}' +
    '.news-item{padding:20px 0;border-bottom:1px solid #e8e0d5}.news-item h2{font-size:19px;line-height:1.5;margin:0 0 12px;color:#7a1a16}' +
    '.facts{font-size:15px;color:#3a342d;margin:0 0 10px}.comment{font-size:15px;color:#4a423a;margin:0 0 10px;padding:14px 16px;background:#fff;border:1px solid #e6e2d9;border-radius:10px;line-height:2.05}.comment-label{display:inline-block;font-size:12px;font-weight:600;color:#9c2b25;letter-spacing:1px;margin-bottom:6px}.manifesto-quote{margin:26px 0;padding:18px 22px;background:#f7ece9;border-left:3px solid #9c2b25;border-radius:0 8px 8px 0;font-size:16px;line-height:1.85;color:#1c1a17}.hl{background:linear-gradient(transparent 62%,rgba(156,43,37,.14) 62%);font-weight:600}.editor-note{margin-top:30px}.editor-kicker{font-size:13px;color:#9c2b25;letter-spacing:2px;font-weight:600;margin-bottom:12px}' +
    '' +
    '.sources{font-size:12px;color:#8a8075}.sources a{color:#b33028;text-decoration:none}' +
    '.src-inl{color:#b33028;border-bottom:1px dashed #b33028;font-size:12px;text-decoration:none;padding:0 1px}' +
    '.education{margin:26px 0;padding:20px;background:#fff;border-radius:12px}.education h2{font-size:18px;color:#7a1a16;margin:0 0 12px}' +
    '' +
    '.back{display:inline-block;margin-top:30px;background:#b33028;color:#fff;text-decoration:none;padding:11px 24px;border-radius:999px;font-size:14px}' +
    'footer{text-align:center;color:#9a9085;font-size:12px;padding:24px 20px 40px}' +
    '@media(max-width:480px){h1{font-size:23px}.news-item h2{font-size:17px}.manifesto-quote{padding:14px 16px;font-size:15px}}' +
    '</style></head><body>' +
    '<header><div class="wrap"><a class="brand" href="' + esc(origin + '/') + '">枣 ZAOBAO DAILY · 每日枣报</a>' +
    '<h1>' + esc(title) + '</h1><div class="date">' + esc(date) + ' · 每天十条要闻，附枣评</div></div></header>' +
    '<main class="wrap" data-read-date="' + esc(date) + '">' + (issue.lead ? '<div class="manifesto-quote lead-block">' + esc(issue.lead) + '</div>' : '') + body +
    '<a class="back" href="' + esc(origin + '/#/' + date) + '">在枣报 site 查看互动版与留言 →</a></main>' +
    '<footer>每日枣报 · 独立 · 克制 · 有态度</footer></body></html>';
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }

async function handleArticle(env, url) {
  var date = (url.pathname.replace(/^\/p\//, '').replace(/\.html$/, '') || '').slice(0, 10);
  if (!validDate(date)) return new Response('bad date', { status: 400 });
  var assetReq = new Request(new URL('/posts/' + date + '.json', url.origin).toString());
  var res = await env.ASSETS.fetch(assetReq);
  if (!res.ok) return new Response('not found', { status: 404 });
  var issue;
  try { issue = await res.json(); } catch (e) { return new Response('bad json', { status: 500 }); }
  return new Response(articleHTML(issue, date, url.origin), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=600' }
  });
}

async function handleSitemap(env, url) {
  var assetReq = new Request(new URL('/posts/index.json', url.origin).toString());
  var res = await env.ASSETS.fetch(assetReq);
  var issues = [];
  if (res.ok) {
    try { issues = (await res.json()).issues || []; } catch (e) {}
  }
  var origin = url.origin;
  var urls = [{ loc: origin + '/', pri: '1.0' }];
  issues.forEach(function (x) {
    if (validDate(x.date)) urls.push({ loc: origin + '/p/' + x.date, pri: '0.9' });
  });
  urls.push({ loc: origin + '/manifesto', pri: '0.5' });
  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
  urls.forEach(function (u) {
    xml += '<url><loc>' + esc(u.loc) + '</loc><priority>' + u.pri + '</priority></url>';
  });
  xml += '</urlset>';
  return new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}

function handleRobots(url) {
  var txt = 'User-agent: *\nAllow: /\nSitemap: ' + url.origin + '/sitemap.xml\n';
  return new Response(txt, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}

// ===== IndexNow 主动推送：新一期发布后通知 Bing/Yandex/Naver 等 =====
var INDEXNOW_KEY = 'd0ffa14eae0540c69a4c70f8cfba92d0';
var INDEXNOW_ORIGIN = 'https://zaobao.sdgzu.edu.kg';

async function pushIndexNow(env, origin) {
  origin = origin || INDEXNOW_ORIGIN;
  var assetReq = new Request(new URL('/posts/index.json', origin).toString());
  var res = await env.ASSETS.fetch(assetReq);
  var issues = [];
  if (res.ok) {
    try { issues = (await res.json()).issues || []; } catch (e) {}
  }
  var urls = [origin + '/'];
  // 推送最近 3 期（都指向静态可索引文章页）
  issues.slice(0, 3).forEach(function (x) {
    if (x && validDate(x.date)) urls.push(origin + '/p/' + x.date);
  });
  var payload = {
    host: new URL(origin).host,
    key: INDEXNOW_KEY,
    keyLocation: origin + '/' + INDEXNOW_KEY + '.txt',
    urlList: urls
  };
  var r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload)
  });
  var text = await r.text();
  return { status: r.status, ok: (r.status === 200 || r.status === 202), body: text.slice(0, 300), urls: urls };
}

async function handleViews(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ count: 0, degraded: true });
  // 允许非日期.slug（当前仅 manifesto=创刊词）；其余仍须为 YYYY-MM-DD
  var date = (url.searchParams.get('date') || '').slice(0, 32);
  if (date !== 'manifesto' && !validDate(date)) return json({ error: 'bad date' }, 400);

  if (await rateLimit(kv, req, 'views', 40, 120)) return json({ error: 'too many requests' }, 429);
  var vid = getCookie(req, 'zb_vid');
  var setCookie = '';
  if (!vid) {
    vid = crypto.randomUUID();
    setCookie = 'zb_vid=' + vid + '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax';
  }

  var seenKey = 'view:' + date + ':' + vid;
  var seen = await kv.get(seenKey);
  var count = parseInt(await kv.get('viewcount:' + date) || '0', 10) || 0;
  if (!seen) {
    count += 1;
    await kv.put(seenKey, '1', { expirationTtl: 172800 });
    await kv.put('viewcount:' + date, String(count));
  }
  return json({ count: count }, 200, setCookie ? { 'Set-Cookie': setCookie } : {});
}

// ===== 阅读行为埋点：可见停留时长 + 读到底完成量（按 rid+期号去重，可续报取更大值）=====
async function handleRead(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ ok: false, degraded: true });
  if (await rateLimit(kv, req, 'read', 30, 120)) return json({ ok: false, error: 'too many requests' }, 429);
  var body = await req.json().catch(function () { return {}; });
  if (!body || typeof body !== 'object') return json({ error: 'bad body' }, 400);
  var date = String(body.date || '').slice(0, 32);
  if (date !== 'manifesto' && !validDate(date)) return json({ error: 'bad date' }, 400);
  var rid = String(body.rid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!rid) return json({ error: 'no rid' }, 400);
  var sec = Math.max(0, Math.min(3600, parseInt(body.seconds, 10) || 0));
  var done = body.complete === true || body.complete === 'true' ? 1 : 0;

  var key = 'read:' + date + ':' + rid;
  var raw = await kv.get(key);
  var prev = { s: 0, d: 0 };
  try { var pv = JSON.parse(raw); if (pv && typeof pv === 'object') prev = { s: parseInt(pv.s, 10) || 0, d: pv.d ? 1 : 0 }; } catch (e) {}

  // 同一 rid 续报取更大的秒数、完成标记只增不减；聚合按增量累加，避免重复上报灌水
  var maxSec = Math.max(prev.s, sec);
  var newDone = (prev.d || done) ? 1 : 0;
  if (maxSec > prev.s) {
    var cur = parseInt(await kv.get('readsec:' + date) || '0', 10) || 0;
    await kv.put('readsec:' + date, String(cur + (maxSec - prev.s)));
  }
  if (newDone && !prev.d) {
    var cd = parseInt(await kv.get('readdone:' + date) || '0', 10) || 0;
    await kv.put('readdone:' + date, String(cd + 1));
  }
  if (!raw) {
    var cc = parseInt(await kv.get('readcnt:' + date) || '0', 10) || 0;
    await kv.put('readcnt:' + date, String(cc + 1));
  }
  await kv.put(key, JSON.stringify({ s: maxSec, d: newDone }), { expirationTtl: 15552000 });
  return json({ ok: true });
}

// 红心点赞：每人每期一次，KV 计数 + cookie 去重，可切换（再点取消）
async function handleLikes(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ count: 0, liked: false, degraded: true });
  var date = (url.searchParams.get('date') || '').slice(0, 10);
  if (!validDate(date)) return json({ error: 'bad date' }, 400);

  var vid = getCookie(req, 'zb_vid');
  var setCookie = '';
  if (!vid) {
    vid = crypto.randomUUID();
    setCookie = 'zb_vid=' + vid + '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax';
  }

  if (req.method === 'POST' && await rateLimit(kv, req, 'likes', 30, 120)) {
    return json({ error: 'too many requests' }, 429);
  }
  var likedKey = 'like:' + date + ':' + vid;
  var countKey = 'likecount:' + date;
  var count = parseInt(await kv.get(countKey) || '0', 10) || 0;
  var liked = !!(await kv.get(likedKey));

  if (req.method === 'POST') {
    var body = await req.json().catch(function () { return {}; });
    var want = body && (body.like === true || body.like === 'true');
    if (want && !liked) {
      liked = true;
      count += 1;
      await kv.put(likedKey, '1', { expirationTtl: 31536000 });
      await kv.put(countKey, String(count));
    } else if (!want && liked) {
      liked = false;
      count = count > 0 ? count - 1 : 0;
      await kv.delete(likedKey);
      await kv.put(countKey, String(count));
    }
  }

  return json({ count: count, liked: liked }, 200, setCookie ? { 'Set-Cookie': setCookie } : {});
}

async function handleComments(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ list: [], degraded: true });
  var date = (url.searchParams.get('date') || (req.method === 'POST' ? null : '') || '').slice(0, 10);
  if (!validDate(date)) {
    try {
      var b0 = await req.json();
      date = String(b0.date || '').slice(0, 10);
    } catch (e) {}
  }
  if (!validDate(date)) return json({ error: 'bad date' }, 400);

  var key = 'comments:' + date;
  if (req.method === 'GET') {
    var raw = await kv.get(key) || '[]';
    var list = [];
    try { list = JSON.parse(raw); } catch (e) {}
    return json({ list: Array.isArray(list) ? list : [] });
  }
  if (req.method === 'POST') {
    if (await rateLimit(kv, req, 'comments', 8, 300)) return json({ error: 'too many requests' }, 429);
    var body = await req.json().catch(function () { return {}; });
    var name = String(body.name || '').trim().slice(0, 20) || '匿名读者';
    var text = String(body.text || '').trim().slice(0, 500);
    if (!text) return json({ error: 'empty' }, 400);
    var raw2 = await kv.get(key) || '[]';
    var cur = [];
    try { cur = JSON.parse(raw2); } catch (e) {}
    if (!Array.isArray(cur)) cur = [];
    cur.push({ id: crypto.randomUUID(), name: name, text: text, time: beijingStamp() });
    if (cur.length > 300) cur = cur.slice(-300);
    await kv.put(key, JSON.stringify(cur));
    return json({ ok: true, list: cur });
  }
  return json({ error: 'method not allowed' }, 405);
}

// ============ 邮件订阅：邮箱存 KV；实际投递以 Cloudflare 已验证收件地址为准 ============
var SUB_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function handleSubscribe(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ ok: false, error: '存储暂不可用' }, 503);
  var ip = req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'unknown';
  var path = url.pathname;

  // 订阅邮箱只登记、不回显；实际投递以 Cloudflare Email Routing 的 verified 地址为准
  if (path === '/api/subscribers') return json({ error: 'not found' }, 404);

  // 查询某个邮箱是否已订阅
  if (req.method === 'GET') {
    var email0 = String(url.searchParams.get('email') || '').trim().toLowerCase();
    if (!SUB_EMAIL_RE.test(email0)) return json({ ok: true, subscribed: false });
    return json({ ok: true, subscribed: !!(await kv.get('sub:' + email0)) });
  }

  if (req.method === 'POST') {
    // 轻量限流：每 IP 每天最多 8 次订阅/退订操作，防止恶意刷 KV
    var day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    var rateKey = 'subrate:' + ip + ':' + day;
    var used = parseInt(await kv.get(rateKey) || '0', 10) || 0;
    if (used >= 8) return json({ ok: false, error: '操作太频繁，请明天再试' }, 429);

    var body = await req.json().catch(function () { return {}; });
    var email = String(body.email || '').trim().toLowerCase();
    if (!SUB_EMAIL_RE.test(email) || email.length > 120) {
      return json({ ok: false, error: '请填写有效的邮箱地址' }, 400);
    }
    var unsub = body.action === 'unsub' || body.unsubscribe === true;
    if (unsub) {
      await kv.delete('sub:' + email);
      await kv.put(rateKey, String(used + 1), { expirationTtl: 86401 });
      return json({ ok: true, subscribed: false, message: '已退订，以后不会再收到枣报。' });
    }
    var existed = !!(await kv.get('sub:' + email));
    await kv.put('sub:' + email, JSON.stringify({ email: email, ts: beijingStamp() }));
    await kv.put(rateKey, String(used + 1), { expirationTtl: 86401 });
    return json({
      ok: true, subscribed: true,
      message: '订阅已登记；仅完成 Cloudflare 邮箱验证的地址会收到每日枣报。'
    });
  }
  return json({ error: 'method not allowed' }, 405);
}

// ============ 规则分发：GitHub 为准，Worker 缓存，供各端统一读取 ============
var RULES_MANIFEST_URL = 'https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/rules/manifest.json';
var RULES_CACHE_KEY = 'rules:current';
var RULES_FILE_RE = /^zaobao-prompt-V\d+\.\d+\.md$/;

function rulesKey(env) {
  return subKey(env);
}

function safeEqual(a, b) {
  a = String(a || '');
  b = String(b || '');
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Bytes(buf) {
  var digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest)).map(function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}

async function buildRulesPayload(manifestText, ruleBuf, source) {
  var mf;
  try { mf = JSON.parse(manifestText); } catch (e) { throw new Error('manifest 不是合法 JSON'); }
  if (!mf || !RULES_FILE_RE.test(String(mf.file || ''))) throw new Error('manifest 缺少合法规则文件名');
  var bytes = ruleBuf.byteLength;
  var hash = await sha256Bytes(ruleBuf);
  if (Number(mf.bytes) !== bytes) throw new Error('规则字节数与 manifest 不一致');
  if (String(mf.sha256 || '').toLowerCase() !== hash) throw new Error('规则 SHA256 与 manifest 不一致');
  if (bytes < 40000) throw new Error('规则文件过小，可能是截断副本');
  var content = new TextDecoder('utf-8').decode(ruleBuf);
  var first = content.replace(/^\uFEFF/, '').split(/\r?\n/)[0].trim();
  if (first.indexOf('# 《每日枣报》生产提示词') !== 0) throw new Error('规则首行格式不符');
  return {
    ok: true,
    version: mf.version || '',
    file: mf.file,
    sha256: hash,
    bytes: bytes,
    updatedAt: mf.updatedAt || '',
    content: content,
    source: source,
    refreshedAt: new Date().toISOString()
  };
}

async function fetchGithubRules() {
  var cb = '?cb=' + Date.now() + '-' + Math.random().toString(36).slice(2);
  var mres = await fetch(RULES_MANIFEST_URL + cb, {
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'zaobao-rules-worker' },
    cf: { cacheTtl: 0 }
  });
  if (!mres.ok) throw new Error('GitHub manifest HTTP ' + mres.status);
  var mtext = await mres.text();
  var mf;
  try { mf = JSON.parse(mtext); } catch (e) { throw new Error('GitHub manifest 不是合法 JSON'); }
  if (!mf || !RULES_FILE_RE.test(String(mf.file || ''))) throw new Error('manifest 缺少合法规则文件名');
  var rres = await fetch('https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/rules/' + mf.file + cb, {
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'zaobao-rules-worker' },
    cf: { cacheTtl: 0 }
  });
  if (!rres.ok) throw new Error('GitHub 规则文件 HTTP ' + rres.status);
  return buildRulesPayload(mtext, await rres.arrayBuffer(), 'github');
}

async function fetchAssetManifest(env, url) {
  var res = await env.ASSETS.fetch(new Request(new URL('/rules/manifest.json?cb=' + Date.now(), url.origin).toString()));
  if (!res.ok) throw new Error('站点 manifest HTTP ' + res.status);
  var text = await res.text();
  var mf;
  try { mf = JSON.parse(text); } catch (e) { throw new Error('站点 manifest 不是合法 JSON'); }
  if (!mf || !RULES_FILE_RE.test(String(mf.file || ''))) throw new Error('站点 manifest 缺少合法规则文件名');
  return { manifest: mf, text: text };
}

async function fetchAssetRules(env, url, manifest) {
  var mm = manifest || await fetchAssetManifest(env, url);
  var res = await env.ASSETS.fetch(new Request(new URL('/rules/' + mm.manifest.file + '?cb=' + Date.now(), url.origin).toString()));
  if (!res.ok) throw new Error('站点规则文件 HTTP ' + res.status);
  return buildRulesPayload(mm.text, await res.arrayBuffer(), 'assets');
}

async function getRules(env, url) {
  var kv = env.ZAOBAO_KV;
  var cached = null;
  if (kv) {
    var raw = await kv.get(RULES_CACHE_KEY);
    if (raw) { try { cached = JSON.parse(raw); } catch (e) {} }
  }
  // 每次比对站点 manifest：部署了新规则但忘记调用 refresh 时，也能自动换到新版。
  var mm = null;
  try { mm = await fetchAssetManifest(env, url); } catch (e) {}
  if (cached && (!mm || cached.sha256 === mm.manifest.sha256)) return cached;
  if (mm) {
    var fresh = await fetchAssetRules(env, url, mm);
    if (kv) await kv.put(RULES_CACHE_KEY, JSON.stringify(fresh));
    return fresh;
  }
  if (cached) return cached;
  throw new Error('规则暂不可用');
}

async function handleRules(req, env, url) {
  var path = url.pathname;

  if (path === '/api/rules/version' || path === '/api/rules/current') {
    if (req.method !== 'GET') return json({ error: 'method not allowed' }, 405, { 'Allow': 'GET' });
    var data;
    try {
      data = await getRules(env, url);
    } catch (e) {
      return json({ ok: false, error: String(e && e.message || e) }, 503);
    }
    var out = {
      ok: true,
      version: data.version,
      file: data.file,
      sha256: data.sha256,
      bytes: data.bytes,
      updatedAt: data.updatedAt,
      refreshedAt: data.refreshedAt || ''
    };
    if (path === '/api/rules/current') out.content = data.content;
    return json(out);
  }

  if (path === '/api/rules/refresh') {
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405, { 'Allow': 'POST' });
    if (!safeEqual(req.headers.get('X-Rules-Key'), rulesKey(env))) {
      return json({ ok: false, error: 'unauthorized' }, 401);
    }
    if (!env.ZAOBAO_KV) return json({ ok: false, error: 'KV 未绑定' }, 503);
    var fresh;
    try {
      fresh = await fetchGithubRules();
    } catch (e) {
      return json({ ok: false, error: '刷新失败：' + String(e && e.message || e) }, 502);
    }
    await env.ZAOBAO_KV.put(RULES_CACHE_KEY, JSON.stringify(fresh));
    return json({
      ok: true,
      version: fresh.version,
      file: fresh.file,
      sha256: fresh.sha256,
      bytes: fresh.bytes,
      updatedAt: fresh.updatedAt,
      refreshedAt: fresh.refreshedAt,
      source: fresh.source
    });
  }

  return json({ error: 'not found' }, 404);
}

async function adminAuthed(req, kv) {
  var expected = await kv.get('admin:token');
  if (!expected) return false;
  var t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  return safeEqual(t, expected);
}

async function listPrefix(kv, prefix) {
  var out = [];
  var cursor = null;
  do {
    var res = await kv.list({ prefix: prefix, cursor: cursor || undefined });
    for (var i = 0; i < res.keys.length; i++) out.push(res.keys[i].name);
    cursor = res.list_complete ? null : res.cursor;
  } while (cursor);
  return out;
}

async function handleAdmin(req, env, url) {
  var kv = env.ZAOBAO_KV;
  if (!kv) return json({ error: 'storage unavailable' }, 503);
  var path = url.pathname;

  if (path === '/api/admin/status' && req.method === 'GET') {
    return json({ setup: !!(await kv.get('admin:salt')) });
  }

  if (path === '/api/admin/setup' && req.method === 'POST') {
    var sk = subKey(env);
    if (!sk || !safeEqual(req.headers.get('X-Setup-Token'), sk)) {
      return json({ error: 'setup disabled' }, 403);
    }
    if (await kv.get('admin:salt')) return json({ error: 'already setup' }, 409);
    var b1 = await req.json().catch(function () { return {}; });
    var pw = String(b1.password || '');
    if (pw.length < 12) return json({ error: 'password at least 12 chars' }, 400);
    var salt = crypto.randomUUID();
    await kv.put('admin:salt', salt);
    await kv.put('admin:hash', await hashPw(salt, pw));
    return json({ ok: true });
  }

  if (path === '/api/admin/login' && req.method === 'POST') {
    var salt2 = await kv.get('admin:salt');
    var hash = await kv.get('admin:hash');
    if (!salt2 || !hash) return json({ error: 'not setup' }, 400);
    if (await rateLimit(kv, req, 'adminlogin', 5, 900)) {
      return json({ error: 'too many attempts, retry later' }, 429);
    }
    var b2 = await req.json().catch(function () { return {}; });
    if (!safeEqual(await hashPw(salt2, String(b2.password || '')), hash)) {
      return json({ error: 'wrong password' }, 401);
    }
    await kv.delete('rl:adminlogin:' + clientIP(req) + ':' + Math.floor(Date.now() / 60000));
    var token = crypto.randomUUID();
    await kv.put('admin:token', token, { expirationTtl: 43200 });
    return json({ token: token });
  }

  if (!(await adminAuthed(req, kv))) return json({ error: 'unauthorized' }, 401);

  if (path === '/api/admin/data' && req.method === 'GET') {
    var viewKeys = await listPrefix(kv, 'viewcount:');
    var views = [];
    for (var i = 0; i < viewKeys.length; i++) {
      views.push({ date: viewKeys[i].slice(10), count: parseInt(await kv.get(viewKeys[i]) || '0', 10) });
    }
    views.sort(function (a, b) { return b.date.localeCompare(a.date); });

    var likeKeys = await listPrefix(kv, 'likecount:');
    var likes = [];
    for (var m = 0; m < likeKeys.length; m++) {
      likes.push({ date: likeKeys[m].slice(10), count: parseInt(await kv.get(likeKeys[m]) || '0', 10) });
    }
    likes.sort(function (a, b) { return b.date.localeCompare(a.date); });

    var cKeys = await listPrefix(kv, 'comments:');
    var comments = [];
    for (var j = 0; j < cKeys.length; j++) {
      var arr = [];
      try { arr = JSON.parse(await kv.get(cKeys[j]) || '[]'); } catch (e) {}
      if (arr.length) comments.push({ date: cKeys[j].slice(9), list: arr });
    }
    comments.sort(function (a, b) { return b.date.localeCompare(a.date); });

    var subKeys = await listPrefix(kv, 'sub:');
    var subscribers = [];
    for (var s = 0; s < subKeys.length; s++) {
      var sraw = await kv.get(subKeys[s]);
      if (!sraw) continue;
      try {
        var sobj = JSON.parse(sraw);
        if (sobj && sobj.email) subscribers.push({ email: sobj.email, ts: sobj.ts || '' });
      } catch (e) {}
    }
    subscribers.sort(function (a, b) { return (b.ts || '').localeCompare(a.ts || ''); });

    var readKeys = await listPrefix(kv, 'readcnt:');
    var reads = [];
    for (var r = 0; r < readKeys.length; r++) {
      var rd = readKeys[r].slice(8);
      reads.push({
        date: rd,
        cnt: parseInt(await kv.get(readKeys[r]) || '0', 10) || 0,
        done: parseInt(await kv.get('readdone:' + rd) || '0', 10) || 0,
        sec: parseInt(await kv.get('readsec:' + rd) || '0', 10) || 0
      });
    }
    reads.sort(function (a, b) { return b.date.localeCompare(a.date); });
    return json({ views: views, likes: likes, comments: comments, subscribers: subscribers, reads: reads });
  }

  if (path === '/api/admin/delete' && req.method === 'POST') {
    var b3 = await req.json().catch(function () { return {}; });
    var d3 = String(b3.date || '').slice(0, 10);
    var id = String(b3.id || '');
    if (!validDate(d3) || !id) return json({ error: 'bad params' }, 400);
    var k3 = 'comments:' + d3;
    var cur3 = [];
    try { cur3 = JSON.parse(await kv.get(k3) || '[]'); } catch (e) {}
    cur3 = cur3.filter(function (c) { return c.id !== id; });
    await kv.put(k3, JSON.stringify(cur3));
    return json({ ok: true, list: cur3 });
  }

  return json({ error: 'not found' }, 404);
}


// ============ 防静默断更巡检（Dead Man's Switch） ============
// 调度：Cloudflare Cron Trigger '0 5 * * *'（UTC 05:00 = 北京时间 13:00）。
//   历史出稿时间集中在 12:07–12:53，13:00 仍未出稿即判定异常，避免 12:30 误报。
// 通知：Cloudflare Email Service 的 send_email 绑定（收件人固定为已验证的告警邮箱），
//   不依赖 GitHub Actions 的 schedule（本仓库实测 0 次触发），也不需要任何 GitHub 令牌。
// 手动验证：GET /api/monitor/check（头 X-Sub-Key：<内部密钥>）[&date=YYYY-MM-DD][&test=1][&dry=1]
var DEADMAN_TO = 'huzhou571@outlook.com';
var DEADMAN_FROM = 'daily@zaobao.sdgzu.edu.kg';
var DEADMAN_SUBJECT = '【告警】今日《每日枣报》13:00 仍未出稿';
var DEADMAN_TEST_SUBJECT = '【测试】每日枣报 13:00 巡检告警（邮箱链路测试）';

function bjToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function postLooksComplete(obj, date) {
  if (!obj || typeof obj !== 'object') return false;
  if (obj.date !== date) return false;
  var items = obj.items;
  return Array.isArray(items) && items.length === 10;
}

async function inspectDailyPost(env, date) {
  var cb = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  var notes = [];
  function tryParse(text) { try { return JSON.parse(text); } catch (e) { return null; } }

  // 1) 本地静态资源（同一部署，不经外网，最可靠）
  try {
    if (env.ASSETS) {
      var ra = await env.ASSETS.fetch(new Request('https://zaobao.sdgzu.edu.kg/posts/' + date + '.json?cb=' + cb));
      notes.push('assets HTTP ' + ra.status);
      if (ra.ok) {
        var ja = tryParse(await ra.text());
        if (postLooksComplete(ja, date)) {
          return { ok: true, detail: '静态资源 posts/' + date + '.json 已上线（10 条）', source: 'assets' };
        }
      }
    } else {
      notes.push('assets 未绑定');
    }
  } catch (e) {
    notes.push('assets ERR ' + String(e && e.message || e));
  }

  // 2) 公网兜底：jsDelivr → raw.githubusercontent → 站点（Worker 回源同区域名可能 522）
  var urls = [
    'https://cdn.jsdelivr.net/gh/xiaoyulg/daily-zaobao@main/posts/' + date + '.json?cb=' + cb,
    'https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/posts/' + date + '.json?cb=' + cb
  ];
  for (var i = 0; i < urls.length; i++) {
    var tag = i === 0 ? 'jsdelivr' : 'raw';
    try {
      var rr = await fetch(urls[i], { headers: { 'Cache-Control': 'no-cache' } });
      notes.push(tag + ' HTTP ' + rr.status);
      if (rr.ok) {
        var jr = tryParse(await rr.text());
        if (postLooksComplete(jr, date)) {
          return { ok: true, detail: tag + ' posts/' + date + '.json 可读（10 条）', source: tag };
        }
      }
    } catch (e) {
      notes.push(tag + ' ERR ' + String(e && e.message || e));
    }
  }
  return { ok: false, detail: '未检测到完整稿件 posts/' + date + '.json（' + notes.join('；') + '）', source: '' };
}

async function sendDeadmanMail(env, date, o) {
  if (!env.SEND_EMAIL) return { ok: false, error: 'SEND_EMAIL 绑定缺失' };
  var test = !!o.test;
  var now = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  var subject = test ? DEADMAN_TEST_SUBJECT : DEADMAN_SUBJECT;
  var reason = test
    ? '这是一封测试邮件：用于验证巡检告警邮箱链路是否正常。'
    : 'WorkBuddy 云端任务 cloud:15846495 在北京时间 12:00 后可能挂起或执行失败，请及时到 WorkBuddy 检查，并手动补发。';
  var state = test
    ? ('今日稿件状态：' + (o.published ? '已出稿（仍按测试模式发送）' : '未出稿'))
    : ('巡检结果：' + (o.detail || ('未检测到完整稿件 posts/' + date + '.json')));
  var text = '【每日枣报 · 防静默断更巡检】\n\n' + reason + '\n' + state + '\n\n巡检时间：' + now + '（北京时间）\n检查日期：' + date +
    '\n状态说明：https://github.com/xiaoyulg/daily-zaobao/blob/main/STATUS.md\n';
  var html = '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#2b2b2b;line-height:1.7;border:1px solid #e5dccb;border-radius:10px;background:#fffdf7;">' +
    '<h2 style="margin:0 0 12px;font-size:18px;color:#8a2b1f;">每日枣报 · 防静默断更巡检</h2>' +
    '<p style="margin:8px 0;"><strong>' + esc(reason) + '</strong></p>' +
    '<p style="margin:8px 0;color:#555;">' + esc(state) + '</p>' +
    '<p style="margin:12px 0 4px;color:#555;">巡检时间：' + esc(now) + '（北京时间）<br>检查日期：' + esc(date) + '</p>' +
    '<p style="margin:12px 0 0;font-size:13px;color:#777;">状态说明：<a href="https://github.com/xiaoyulg/daily-zaobao/blob/main/STATUS.md">STATUS.md</a></p></div>';
  try {
    var res = await env.SEND_EMAIL.send({ from: DEADMAN_FROM, to: DEADMAN_TO, subject: subject, text: text, html: html });
    return { ok: true, messageId: (res && res.messageId) || '', subject: subject };
  } catch (e) {
    return { ok: false, error: String((e && (e.code ? e.code + ' ' : '') + (e.message || e)) || e) };
  }
}

async function runDeadmanCheck(env, opts) {
  opts = opts || {};
  var kv = env.ZAOBAO_KV;
  var date = opts.date || bjToday();
  var test = !!opts.test;
  var insp = await inspectDailyPost(env, date);
  var out = { ok: true, date: date, published: insp.ok, detail: insp.detail, source: insp.source, test: test, sent: false, action: '' };
  if (insp.ok && !test) { out.action = 'silent'; return out; }
  if (opts.dry) { out.action = test ? 'would-send-test' : 'would-send-alert'; return out; }
  if (test) {
    if (kv) {
      var last = parseInt((await kv.get('deadman:test:last')) || '0', 10) || 0;
      if (Date.now() - last < 3600000) { out.action = 'rate-limited'; return out; }
    }
    var tr = await sendDeadmanMail(env, date, { test: true, published: insp.ok, detail: insp.detail });
    if (tr.ok) {
      out.sent = true; out.messageId = tr.messageId || ''; out.action = 'test-sent';
      if (kv) await kv.put('deadman:test:last', String(Date.now()), { expirationTtl: 7200 });
    } else {
      out.ok = false; out.error = tr.error || 'send failed'; out.action = 'send-failed';
    }
    return out;
  }
  if (kv) {
    var already = await kv.get('deadman:alert:' + date);
    if (already) { out.action = 'already-alerted'; out.messageId = already; return out; }
  }
  var ar = await sendDeadmanMail(env, date, { test: false, published: false, detail: insp.detail });
  if (ar.ok) {
    out.sent = true; out.messageId = ar.messageId || ''; out.action = 'alert-sent';
    if (kv) await kv.put('deadman:alert:' + date, ar.messageId || 'sent', { expirationTtl: 259200 });
  } else {
    out.ok = false; out.error = ar.error || 'send failed'; out.action = 'send-failed';
  }
  return out;
}

export default {
  async fetch(request, env, ctx) {
    var url = new URL(request.url);
    var path = url.pathname;

    if (path === '/s') {
      return handleShare(request, env, url).catch(function (e) {
        return new Response(String(e && e.message || e), { status: 500 });
      });
    }

    // 搜索引擎收录：静态可索引文章页、站点地图、robots
    if (path === '/p' || path.indexOf('/p/') === 0) {
      return handleArticle(env, url).catch(function (e) {
        return new Response(String(e && e.message || e), { status: 500 });
      });
    }
    if (path === '/sitemap.xml') return handleSitemap(env, url);
    if (path === '/robots.txt') return handleRobots(url);

    // IndexNow 密钥文件：直接返回纯 key，避免静态资源做后缀跳转
    if (path === '/' + INDEXNOW_KEY + '.txt') {
      return new Response(INDEXNOW_KEY, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' }
      });
    }
    // 手动触发推送（验证用，带 key 参数）
    if (path === '/api/indexnow' && url.searchParams.get('key') === INDEXNOW_KEY) {
      return pushIndexNow(env, url.origin).then(function (r) {
        return json(r);
      }).catch(function (e) {
        return json({ ok: false, error: String(e && e.message || e) }, 500);
      });
    }

    // Google Search Console 域名所有权验证：直接返回，避免静态资源对 .html 后缀做 307 跳转
    if (path === '/google7f159c18a03528a5.html') {
      return new Response('google-site-verification: google7f159c18a03528a5.html', {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=86400' }
      });
    }

    if (path === '/api/health') return json({ ok: true, kv: !!env.ZAOBAO_KV });

    // 防静默断更巡检：手动验证入口（需内部密钥；仅能发往绑定固定的告警邮箱）
    if (path === '/api/monitor/check') {
      var mk = request.headers.get('X-Sub-Key') || '';
      if (!subKey(env) || !safeEqual(mk, subKey(env))) return json({ ok: false, error: 'unauthorized' }, 401);
      var mdate = String(url.searchParams.get('date') || '').slice(0, 10);
      if (mdate && !validDate(mdate)) return json({ ok: false, error: 'bad date' }, 400);
      return runDeadmanCheck(env, {
        date: mdate,
        test: url.searchParams.get('test') === '1',
        dry: url.searchParams.get('dry') === '1'
      }).then(function (r) {
        return json(r);
      }).catch(function (e) {
        return json({ ok: false, error: String(e && e.message || e) }, 500);
      });
    }

    // 邮件订阅
    if ((path === '/api/subscribe' && (request.method === 'GET' || request.method === 'POST')) ||
        (path === '/api/subscribers' && request.method === 'GET')) {
      return handleSubscribe(request, env, url).catch(function (e) {
        return json({ ok: false, error: String(e && e.message || e) }, 500);
      });
    }

    if (path === '/api/likes' && (request.method === 'GET' || request.method === 'POST')) {
      return handleLikes(request, env, url).catch(function (e) {
        return json({ error: String(e && e.message || e) }, 500);
      });
    }

    if (path === '/api/views' && request.method === 'GET') {
      return handleViews(request, env, url).catch(function (e) {
        return json({ error: String(e && e.message || e) }, 500);
      });
    }
    if (path === '/api/read' && request.method === 'POST') {
      return handleRead(request, env, url).catch(function (e) {
        return json({ error: String(e && e.message || e) }, 500);
      });
    }
    if (path === '/api/comments' && (request.method === 'GET' || request.method === 'POST')) {
      return handleComments(request, env, url).catch(function (e) {
        return json({ error: String(e && e.message || e) }, 500);
      });
    }
    // 规则分发：/api/rules/version、/api/rules/current、/api/rules/refresh
    if (path.indexOf('/api/rules/') === 0) {
      return handleRules(request, env, url).catch(function (e) {
        return json({ ok: false, error: String(e && e.message || e) }, 500);
      });
    }
    if (path.indexOf('/api/admin/') === 0) {
      return handleAdmin(request, env, url).catch(function (e) {
        return json({ error: String(e && e.message || e) }, 500);
      });
    }
    if (path.indexOf('/api/') === 0) return json({ error: 'not found' }, 404);

    if (path === '/admin' || path === '/admin.html') {
      request = new Request(new URL('/admin.html', url.origin).toString(), request);
    }
    return withSecHeaders(await env.ASSETS.fetch(request));
  },

  // 定时任务（Cloudflare Cron 按 UTC 执行；时间点见 wrangler.jsonc 的 triggers.crons）：
  //   '0 5 * * *'  = 北京时间 13:00 防静默断更巡检：当日稿件未上线则向告警邮箱发缺稿告警；
  //   '45 4 * * *' = 北京时间 12:45 通知搜索引擎有新内容（IndexNow）。
  async scheduled(event, env, ctx) {
    var cron = (event && event.cron) || '';
    if (cron === '0 5 * * *') {
      ctx.waitUntil(
        runDeadmanCheck(env, {}).then(function (r) {
          console.log('deadman check', JSON.stringify(r));
        }).catch(function (e) {
          console.error('deadman check failed', String(e && e.stack || e));
        })
      );
      return;
    }
    ctx.waitUntil(
      pushIndexNow(env).then(function (r) {
        console.log('IndexNow push', JSON.stringify(r));
      }).catch(function (e) {
        console.error('IndexNow push failed', String(e && e.message || e));
      })
    );
  }
};
