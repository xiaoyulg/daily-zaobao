(function () {
  'use strict';

  var app = document.getElementById('app');

  function safeUrl(u) {
    var s = String(u == null ? '' : u).trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }


  // 7.3.4 重点标记：把 quote 逐字嵌入枣评正文，包 .hl；quote 必须逐字摘自 comment。
  function markQuote(comment, quote) {
    var c = String(comment == null ? '' : comment);
    var q = String(quote == null ? '' : quote);
    if (!q || c.indexOf(q) < 0) return esc(c);
    var i = c.indexOf(q);
    return esc(c.slice(0, i)) + '<span class="hl">' + esc(q) + '</span>' + esc(c.slice(i + q.length));
  }

  // 7.3.2 总编辑时间正文：优先 editorNote；旧期次 goldenQuotes 兜底合并成一段，不编号。
  function editorNoteText(issue) {
    var note = String((issue && issue.editorNote) || '').trim();
    if (note) return note;
    var qs = (issue && issue.goldenQuotes) || [];
    var merged = '';
    qs.forEach(function (q) {
      q = String(q || '').trim();
      if (!q) return;
      merged += q + (/[。！？…]$/.test(q) ? '' : '。');
    });
    return merged;
  }

  function fmtDate(dateStr) {
    var parts = String(dateStr).split('-');
    if (parts.length !== 3) return String(dateStr);
    var d = new Date(+parts[0], +parts[1] - 1, +parts[2]);
    var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    return parts[0] + ' 年 ' + (+parts[1]) + ' 月 ' + (+parts[2]) + ' 日 · ' + week;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  var SOURCE_SITES = {
    '新华社': 'http://www.xinhuanet.com/', '新华网': 'http://www.xinhuanet.com/',
    '央视': 'https://news.cctv.com/', '央视新闻': 'https://news.cctv.com/',
    '人民日报': 'http://www.people.com.cn/', '人民网': 'http://www.people.com.cn/',
    '光明日报': 'https://www.gmw.cn/', '中青报': 'https://www.cyol.com/', '中国青年报': 'https://www.cyol.com/',
    '财新': 'https://www.caixin.com/', '新京报': 'https://www.bjnews.com.cn/',
    '南都': 'https://www.oeeee.com/', '南方都市报': 'https://www.oeeee.com/', '南方周末': 'https://www.infzm.com/',
    '澎湃': 'https://www.thepaper.cn/', '澎湃新闻': 'https://www.thepaper.cn/',
    '第一财经': 'https://www.yicai.com/', '一财': 'https://www.yicai.com/',
    'FT': 'https://www.ft.com/', '金融时报': 'https://www.ft.com/',
    'WSJ': 'https://www.wsj.com/', '华尔街日报': 'https://www.wsj.com/',
    'NYT': 'https://www.nytimes.com/', '纽约时报': 'https://www.nytimes.com/',
    '路透': 'https://www.reuters.com/', '路透社': 'https://www.reuters.com/',
    '彭博': 'https://www.bloomberg.com/', '彭博社': 'https://www.bloomberg.com/',
    '上海证券报': 'https://www.cnstock.com/', '证券时报': 'https://www.stcn.com/',
    '财联社': 'https://www.cls.cn/', '央视网': 'https://www.cctv.com/',
    '央视财经': 'https://tv.cctv.com/cctv2/', '新京报贝壳财经': 'https://www.bjnews.com.cn/',
    '工信部': 'https://www.miit.gov.cn/', '国家数据局': 'https://www.nda.gov.cn/',
    '中国地震局': 'https://www.cea.gov.cn/', '中国工商银行': 'https://www.icbc.com.cn/',
    '12306': 'https://www.12306.cn/'
  };

  function sourceURL(name) {
    var s = String(name || '').replace(/[（(][^）)]*[）)]/g, '').trim();
    if (!s) return null;
    if (SOURCE_SITES[s]) return SOURCE_SITES[s];
    for (var k in SOURCE_SITES) {
      if (Object.prototype.hasOwnProperty.call(SOURCE_SITES, k) && s.indexOf(k) >= 0) return SOURCE_SITES[k];
    }
    return 'https://www.baidu.com/s?wd=' + encodeURIComponent(s);
  }

  function renderSources(sources, shareMini) {
    if ((!sources || !sources.length) && !shareMini) return '';
    var inner = '';
    if (sources && sources.length) {
      var parts = sources.map(function (s) {
        if (s && typeof s === 'object') {
          var label = esc(s.name || s.title || s.url || '来源');
          var u = s.url ? safeUrl(s.url) : '';
          return u
            ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="阅读原文：' + label + '">' + label + '</a>'
            : '<span>' + label + '</span>';
        }
        var url = safeUrl(sourceURL(s));
        var text = esc(s);
        return url
          ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="查看来源：' + text + '">' + text + '</a>'
          : '<span>' + text + '</span>';
      });
      inner = '<span class="sources-text"><b>来源</b> ' + parts.join(' · ') + '</span>';
    }
    if (shareMini) inner += shareMini;
    return '<div class="sources sources-row">' + inner + '</div>';
  }

  // 正文来源就地链接：把 facts 里出现的来源名替换成指向原文的链接。
  // 只做呈现，不改动任何内容字段；同一别名只链接首次，避免链接过密。
  var EXTRA_SOURCE_ALIAS = { '工信部': ['工业和信息化部'] };

  function sourceAliases(s) {
    var name = (typeof s === 'string') ? s : ((s && (s.name || s.title)) || '');
    var url = (s && typeof s === 'object' && s.url) ? s.url : sourceURL(name);
    // 没有原文 URL 的来源不内联（搜索页不算溯源；文末来源行仍保留原回退）
    if (!url || url.indexOf('baidu.com/s?wd=') >= 0) return [];
    var list = [];
    function add(a) {
      a = String(a || '').trim();
      if (a && list.indexOf(a) < 0) list.push(a);
    }
    add(name);
    var main = name.replace(/[（(][^）)]*[）)]/g, '').replace(/[《》<>]/g, '').trim();
    add(main);
    (name.match(/[（(]([^）)]*)[）)]/g) || []).forEach(function (p) {
      var inner = p.replace(/^[（(]|[）)]$/g, '');
      inner.split(/[，,、\s\/|]+/).forEach(function (tok) {
        tok = tok.trim();
        if (/^[A-Za-z][A-Za-z.\- ]{1,24}$/.test(tok)) add(tok);
      });
    });
    (name.match(/《[^》]+》/g) || []).forEach(function (b) { add(b.replace(/[《》]/g, '')); });
    (EXTRA_SOURCE_ALIAS[main] || []).forEach(add);
    return list.map(function (a) { return { alias: a, url: url }; });
  }

  function linkifyFacts(facts, sources) {
    var raw = String(facts || '');
    if (!raw || !sources || !sources.length) return esc(raw);
    var seen = {}, list = [];
    sources.forEach(function (s) {
      if (!s) return;
      sourceAliases(s).forEach(function (p) {
        if (seen[p.alias]) return;
        seen[p.alias] = 1; list.push(p);
      });
    });
    list.sort(function (a, b) { return b.alias.length - a.alias.length; });
    if (!list.length) return esc(raw);
    var re = new RegExp(list.map(function (p) {
      return p.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('|'), 'g');
    var out = '', last = 0, linked = {}, m;
    while ((m = re.exec(raw)) !== null) {
      var alias = m[0], target = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].alias === alias) { target = list[i].url; break; }
      }
      var ascii = /^[\x20-\x7E]+$/.test(alias);
      var prev = m.index > 0 ? raw.charAt(m.index - 1) : '';
      var next = raw.charAt(m.index + alias.length) || '';
      var bounded = !ascii || (!/[A-Za-z0-9]/.test(prev) && !/[A-Za-z0-9]/.test(next));
      var u = safeUrl(target);
      if (u && bounded && !linked[alias]) {
        linked[alias] = 1;
        out += esc(raw.slice(last, m.index)) +
          '<a class="src-inline" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="查看来源：' + esc(alias) + '">' + esc(alias) + '</a>';
      } else {
        out += esc(raw.slice(last, m.index + alias.length));
      }
      last = m.index + alias.length;
    }
    return out + esc(raw.slice(last));
  }

  function hasSourceSpans(it) {
    return !!(it && Array.isArray(it.sourceSpans) && it.sourceSpans.length);
  }

  // 事实段就地来源锚点：悬停/聚焦/点击展开该段来源卡，不在条目底部堆来源。
  function sourceCardHTML(list, key) {
    var valid = [];
    (list || []).forEach(function (s) {
      if (!s) return;
      var name = esc(typeof s === 'string' ? s : (s.name || s.title || s.url || '来源'));
      var url = (s && typeof s === 'object' && s.url) ? safeUrl(s.url) : '';
      valid.push(url
        ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + name + ' ↗</a>'
        : '<span>' + name + '</span>');
    });
    if (!valid.length) return '';
    return '<span class="src-inl" data-src="' + esc(key) + '">' +
      '<span class="mk" tabindex="0" role="button" aria-label="该段信息源 · ' + valid.length + ' 家">源<sup>' + valid.length + '</sup></span>' +
      '<span class="src-card"><span class="ch">该段信息源 · ' + valid.length + ' 家</span>' + valid.join('') + '</span></span>';
  }

  function renderFactsWithSources(facts, sources, spans, prefix) {
    var raw = String(facts || '');
    if (!raw) return '';
    var list = Array.isArray(spans) ? spans : [];
    if (!list.length) return linkifyFacts(raw, sources);
    var out = '', pos = 0, k = 0;
    list.forEach(function (sp) {
      if (!sp || typeof sp.after !== 'string' || !sp.after) return;
      var at = raw.indexOf(sp.after, pos);
      if (at < 0) return;
      var end = at + sp.after.length;
      var picked = [];
      (Array.isArray(sp.sourceIndexes) ? sp.sourceIndexes : []).forEach(function (ix) {
        if (typeof ix === 'number' && ix % 1 === 0 && ix >= 0 && sources && sources[ix]) {
          picked.push(sources[ix]);
        }
      });
      var card = sourceCardHTML(picked, prefix + '-' + (k + 1));
      out += linkifyFacts(raw.slice(pos, at), sources) + linkifyFacts(sp.after, sources);
      if (card) out += card;
      pos = end;
      k += 1;
    });
    return out + linkifyFacts(raw.slice(pos), sources);
  }

  // 单期 posts/<date>.json 走浏览器默认缓存，二次访问直接命中本地缓存；
  // 总索引 posts/index.json 必须 no-store，保证每天新稿刷新即见。
  function loadJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
      return r.json();
    });
  }

  function loadIndex() {
    return fetch('posts/index.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' posts/index.json');
      return r.json();
    });
  }

  function storeGet(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* 隐私模式等场景下静默降级 */ }
  }

  function apiJSON(url, options) {
    return fetch(url, options).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function getViews(date) {
    return apiJSON('api/views?date=' + encodeURIComponent(date))
      .then(function (d) {
        if (typeof d.count === 'number' && !d.degraded) {
          storeSet('zaobao:views:' + date, String(d.count));
          return d.count;
        }
        throw new Error('degraded');
      })
      .catch(function () {
        var n = parseInt(storeGet('zaobao:views:' + date, '0'), 10);
        return isNaN(n) || n < 0 ? 0 : n;
      });
  }

  // 往期列表阅读次数：渲染骨架后异步回填，失败不阻断列表
  function fillPastViews(root) {
    var nodes = (root || document).querySelectorAll('.a-views[data-date]');
    if (!nodes || !nodes.length) return;
    Array.prototype.forEach.call(nodes, function (el) {
      var d = el.getAttribute('data-date');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      getViews(d).then(function (n) {
        el.textContent = '阅读 ' + ((n && n > 0) ? n : 0) + ' 次';
      });
    });
  }

  function getComments(date) {
    return apiJSON('api/comments?date=' + encodeURIComponent(date))
      .then(function (d) {
        if (d.degraded || !Array.isArray(d.list)) throw new Error('degraded');
        storeSet('zaobao:comments:' + date, JSON.stringify(d.list));
        return d.list;
      })
      .catch(function () {
        try {
          var l = JSON.parse(storeGet('zaobao:comments:' + date, '[]'));
          return Array.isArray(l) ? l : [];
        } catch (e) { return []; }
      });
  }

  function postComment(date, name, text) {
    return apiJSON('api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: date, name: name, text: text })
    }).then(function (d) { return Array.isArray(d.list) ? d.list : null; });
  }

  function renderCommentList(list) {
    if (!list.length) {
      return '<p class="comment-empty">还没有留言，来说两句。</p>';
    }
    var html = '<ul class="comment-list">';
    list.slice().reverse().forEach(function (c) {
      html += '<li>';
      html += '<div class="c-head"><span class="c-name">' + esc(c.name || '匿名读者') + '</span>' +
        '<time>' + esc(c.time || '') + '</time></div>';
      html += '<div class="c-text">' + esc(c.text) + '</div>';
      html += '</li>';
    });
    html += '</ul>';
    return html;
  }

  var activeIssue = null;

  function renderIssue(issue, index, views, comments) {
    activeIssue = issue;
    var date = issue.date;
    var dates = index.map(function (x) { return x.date || x; });
    var i = dates.indexOf(date);
    var newer = i >= 0 ? dates[i - 1] : null;
    var older = i >= 0 ? dates[i + 1] : null;
    var mainTitle = issue.subtitle || issue.title || ('每日枣报 · ' + date);

    var html = '<article class="issue" data-read-date="' + esc(date) + '">';
    html += '<div class="issue-head">';
    html += '<div class="issue-kicker">每 日 枣 报</div>';
    html += '<h1 class="issue-title">' + esc(mainTitle) + '</h1>';
    html += '<div class="issue-meta">';
    html += '<span class="issue-date">' + esc(fmtDate(date)) + '</span>';
    if (issue.issueNo) html += '<span class="issue-no">第 ' + esc(issue.issueNo) + ' 期</span>';
    html += '<span class="issue-views">阅读 <b>' + (views || 0) + '</b> 次</span>';
    html += '</div>';
    html += '<div class="issue-nav">';
    if (newer) html += '<a href="#/' + newer + '">← 更新一期</a>';
    html += '<button type="button" class="nav-jump" data-jump="past">往期 ↓</button>';
    html += '<a href="/#/tags">标签网</a>';
    html += '<a href="#/archive">全部归档</a>';
    if (older) html += '<a href="#/' + older + '">更早一期 →</a>';
    html += '</div>';
    if (index.length && date !== index[0].date) {
      html += '<div class="past-notice" style="margin:10px 0 0;font-size:13px;">' +
        '<a href="#/latest" style="display:inline-block;padding:6px 12px;border:1px solid currentColor;border-radius:999px;">' +
        '你正在阅读往期 · 回到最新一期 →</a></div>';
    }
    html += '</div>';

    if (issue.lead) html += '<div class="manifesto-quote lead-block">' + esc(issue.lead) + '</div>';

    var items = issue.items || [];
    items.forEach(function (it, n) {
      var isLast = (n === items.length - 1);
      var withSpans = hasSourceSpans(it);
      html += '<section class="item' + (isLast ? ' item-light' : '') + '">';
      html += '<div class="item-head"><span class="item-no">' + pad(n + 1) + '</span>';
      html += '<h2 class="item-title">' + esc(it.title) + '</h2></div>';
      if (it.tags && it.tags.length) {
        html += '<div class="item-meta">';
        it.tags.forEach(function (t) {
          html += '<a class="tag" href="#/tag/' + encodeURIComponent(t) + '" title="查看「' + esc(t) + '」跨期聚合">' + esc(t) + '</a>';
        });
        html += '</div>';
      }
      html += '<div class="item-body">';
      if (it.facts) html += '<p class="facts">' + renderFactsWithSources(it.facts, it.sources, it.sourceSpans, 'n-' + (n + 1)) + '</p>';
      if (it.comment) {
        html += '<div class="comment"><span class="comment-label">' + (isLast ? '轻松收尾' : '枣 评 · 吐槽') + '</span>';
        html += '<div class="comment-text">' + markQuote(it.comment, it.quote) + '</div>';
        html += '</div>';
      }
      var itemShare = window.ZaoShare
        ? ZaoShare.miniBar({ kind: 'item', date: date, no: n + 1, title: it.title || '', quote: it.quote || '' })
        : '';
      itemShare += '<button type="button" class="poster-btn" data-poster-item="' + (n + 1) +
        '" data-poster-date="' + esc(date) + '" title="生成单条新闻分享长图" aria-label="生成分享图">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 17l4.5-4.5 3.5 3.5 2.5-2.5L20 18"/></svg>' +
        '<span>分享图</span></button>';
      html += renderSources(withSpans ? [] : it.sources, itemShare);
      html += '</div></section>';
    });

    var edu = issue.education;
    if (edu && ((edu.items && edu.items.length) || edu.analysis)) {
      html += '<section class="education">';
      html += '<h2>' + esc(edu.title || '教育观察 · 中外要闻') + '</h2>';
      var eduItems = edu.items || [];
      eduItems.forEach(function (it, i) {
        var withSpans = hasSourceSpans(it);
        html += '<div class="edu-item">';
        html += '<div class="edu-head"><span class="edu-region">' + esc(it.region || '资讯') + '</span>';
        html += '<span class="edu-title">' + esc(it.title || it.headline || '') + '</span></div>';
        if (it.tags && it.tags.length) {
          html += '<div class="item-meta">';
          it.tags.forEach(function (t) {
            html += '<a class="tag" href="#/tag/' + encodeURIComponent(t) + '" title="查看「' + esc(t) + '」跨期聚合">' + esc(t) + '</a>';
          });
          html += '</div>';
        }
        if (it.facts) html += '<p class="edu-facts">' + renderFactsWithSources(it.facts, it.sources, it.sourceSpans, 'e-' + (i + 1)) + '</p>';
        if (it.comment) {
          html += '<div class="comment"><span class="comment-label">枣 评</span>';
          html += '<div class="comment-text">' + markQuote(it.comment, it.quote) + '</div>';
          html += '</div>';
        }
        html += renderSources(withSpans ? [] : it.sources);
        html += '</div>';
      });
      var newEdu = eduItems.some(function (it) { return !!it.comment; });
      if (edu.analysis && !newEdu) {
        html += '<div class="edu-analysis"><span class="comment-label">汇 总 点 评</span>';
        html += '<div class="comment-text">' + esc(edu.analysis) + '</div>';
        if (edu.quote) html += '<div class="quote">' + esc(edu.quote) + '</div>';
        html += '</div>';
      }
      html += '</section>';
    }

    // 7.3.2 总编辑时间：一段成文的色块，不再用「本期金句」编号列表
    var editorNote = editorNoteText(issue);
    if (editorNote) {
      html += '<section class="editor-note">';
      html += '<div class="issue-kicker" style="margin:30px 0 12px;">总 编 辑 时 间</div>';
      html += '<div class="manifesto-quote">' + esc(editorNote) + '</div>';
      html += '</section>';
    }

    if (window.ZaoShare) {
      html += '<section class="issue-share">';
      html += ZaoShare.bar({ kind: 'issue', date: date, title: mainTitle, quote: (issue.goldenQuotes && issue.goldenQuotes[0]) || '' });
      html += '</section>';
    }

    html += '<section class="past-issues" id="past-issues">';
    html += '<h2>往期</h2>';
    html += '<ul class="past-list">';
    // 创刊词固定在第一行
    html += '<li class="manifesto-entry"><a href="/manifesto">';
    html += '<span class="a-title">重逢二十年前的那份美好</span>';
    html += '<span class="a-date">创刊词</span>';
    html += '</a></li>';
    // 其余往期按时间倒序，最多 4 期（连同创刊词共 5 行）；只留标题，标题后附日期
    var past = (index || []).filter(function (x) {
      var d = x.date || x;
      return d && d < date;
    }).slice(0, 4);
    past.forEach(function (it) {
      var d = it.date || it;
      var t = issueTitle(d, it);
      html += '<li><a href="#/' + esc(d) + '">';
      html += '<span class="a-title">' + esc(t) + '</span>';
      html += '<span class="a-views" data-date="' + esc(d) + '"></span>';
      html += '<span class="a-date">' + esc(d) + '</span>';
      html += '</a></li>';
    });
    html += '</ul></section>';

    html += '<section class="comments" id="comments">';
    html += '<h2>留言</h2>';
    html += '<p class="comments-tip">留言保存在云端，所有设备都能看到。想说点什么，就写在这儿。</p>';
    html += '<form class="comment-form" data-date="' + esc(date) + '">';
    html += '<input type="text" name="name" maxlength="20" placeholder="你的称呼（选填，默认匿名读者）">';
    html += '<textarea name="text" maxlength="500" placeholder="说点什么…" required></textarea>';
    html += '<button type="submit">发表留言</button>';
    html += '</form>';
    html += '<div class="comment-list-wrap">' + renderCommentList(comments) + '</div>';
    html += '</section>';

    html += '</article>';
    return html;
  }

  var allIssuesCache = null;

  // 期次标题的唯一来源：index.json 的极简元数据（title 逐字等于当期 subtitle）。
  // 不遍历、不拉取历史单期 JSON，正文 H1、「往期」与「往期归档」取同一行标题。
  function issueTitle(date, entry) {
    if (entry) {
      if (entry.subtitle) return entry.subtitle;
      if (entry.title) {
        var t = String(entry.title).replace(/每日枣报\s*·\s*\d{4}-\d{2}-\d{2}/, '').trim();
        if (t) return t;
      }
      if (entry.summary) return String(entry.summary).split(/[。！？]/)[0];
    }
    return '每日枣报 · ' + date;
  }

  // 正文渲染完成后再异步补齐阅读量/留言，只局部更新对应 DOM，不阻塞正文
  function hydrateIssue(date) {
    getViews(date).then(function (n) {
      var el = document.querySelector('.issue-views b');
      if (el) el.textContent = String(n || 0);
    });
    getComments(date).then(function (list) {
      var wrap = document.querySelector('.comment-list-wrap');
      if (wrap) wrap.innerHTML = renderCommentList(list);
    });
    fillPastViews(app);
  }

  function getAllIssues(manifest) {
    var key = manifest.updatedAt || '';
    if (allIssuesCache && allIssuesCache.key === key) return Promise.resolve(allIssuesCache.list);
    try {
      var raw = sessionStorage.getItem('zaobao:all:' + key);
      if (raw) {
        var cached = JSON.parse(raw);
        allIssuesCache = { key: key, list: cached };
        return Promise.resolve(cached);
      }
    } catch (e) {}

    var dates = (manifest.issues || []).map(function (x) { return x.date; });
    var out = [];
    var cursor = 0;
    function next() {
      if (cursor >= dates.length) return Promise.resolve();
      var d = dates[cursor++];
      return loadJSON('posts/' + encodeURIComponent(d) + '.json')
        .then(function (j) { out.push(j); })
        .catch(function () {})
        .then(next);
    }
    var lanes = [];
    for (var i = 0; i < Math.min(6, dates.length); i++) lanes.push(next());
    return Promise.all(lanes).then(function () {
      out.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      allIssuesCache = { key: key, list: out };
      try { sessionStorage.setItem('zaobao:all:' + key, JSON.stringify(out)); } catch (e) {}
      return out;
    });
  }

  function buildTagIndex(all) {
    var map = {}, co = {}, coIssue = {};
    (all || []).forEach(function (issue) {
      var issueTags = {};
      (issue.items || []).forEach(function (it) {
        var tags = (it.tags || []).filter(Boolean);
        var rec = {
          date: issue.date, title: it.title || '', facts: it.facts || '',
          comment: it.comment || '', quote: it.quote || '',
          tags: tags, sources: it.sources || []
        };
        tags.forEach(function (t) {
          if (!map[t]) map[t] = [];
          map[t].push(rec);
          issueTags[t] = 1;
        });
        for (var i = 0; i < tags.length; i++) {
          for (var j = i + 1; j < tags.length; j++) {
            if (tags[i] === tags[j]) continue;
            var pair = [tags[i], tags[j]].sort().join('\u0001');
            co[pair] = (co[pair] || 0) + 1;
          }
        }
      });
      // 期级关联：同一期出现过的标签之间建立弱连接，让单期也能串成议题网
      var within = Object.keys(issueTags);
      for (var a = 0; a < within.length; a++) {
        for (var b = a + 1; b < within.length; b++) {
          var p = [within[a], within[b]].sort().join('\u0001');
          coIssue[p] = (coIssue[p] || 0) + 1;
        }
      }
    });
    return { map: map, co: co, coIssue: coIssue };
  }

  // 期级关联的最低跨期数：低于此值的关联视为噪音，默认不显示、不计入页头统计
  var DEFAULT_MIN_LINK = 3;

  // 节点最低出现次数：低于此值的标签不进图谱，避免一次性标签把图撑成毛球
  var DEFAULT_MIN_COUNT = 2;
  var GRAPH_MAX_NODES = 90;

  // ---------- 标签知识图谱：原生 Canvas 力导向，无外部依赖 ----------
  var GRAPH_PALETTE = ['#9c2b25', '#2f6f8f', '#6b7f34', '#8a5a9c', '#b8772a',
    '#3f7d70', '#a34a6b', '#4f6b9c', '#7a6a4f', '#5b7fa8'];

  function graphColor(group) {
    return GRAPH_PALETTE[((group % GRAPH_PALETTE.length) + GRAPH_PALETTE.length) % GRAPH_PALETTE.length];
  }

  function buildGraphData(idx, opts) {
    opts = opts || {};
    var minCount = Math.max(1, parseInt(opts.minCount, 10) || 1);
    var maxNodes = Math.max(6, parseInt(opts.maxNodes, 10) || GRAPH_MAX_NODES);
    var total = Object.keys(idx.map).length;

    var nodes = Object.keys(idx.map).map(function (id) {
      return { id: id, label: id, count: idx.map[id].length,
        x: 0, y: 0, vx: 0, vy: 0, r: 0, group: 0, deg: 0 };
    }).filter(function (n) {
      return n.count >= minCount;
    });

    // 先按阈值过滤再截断：否则低频标签会占满配额，把核心标签挤出图谱
    if (nodes.length > maxNodes) {
      nodes = nodes.sort(function (a, b) {
        return b.count - a.count || a.id.localeCompare(b.id);
      }).slice(0, maxNodes);
    }

    var byId = {};
    nodes.forEach(function (n, i) { byId[n.id] = n; n.group = i; });
    var links = [], strongKeys = {};
    Object.keys(idx.co).forEach(function (k) {
      var p = k.split('\u0001');
      var a = byId[p[0]], b = byId[p[1]];
      if (!a || !b) return;
      links.push({ a: a, b: b, n: idx.co[k], weak: false });
      strongKeys[k] = 1;
      a.deg += idx.co[k];
      b.deg += idx.co[k];
    });

    // 期级弱关联：每个节点只保留最强的几组，避免退化成完全图
    var weakAll = Object.keys(idx.coIssue || {}).map(function (k) {
      var p = k.split('\u0001');
      return { a: byId[p[0]], b: byId[p[1]], n: idx.coIssue[k] };
    }).filter(function (l) { return l.a && l.b; });
    var perNode = {};
    weakAll.forEach(function (l) {
      if (perNode[l.a.id]) perNode[l.a.id].push(l); else perNode[l.a.id] = [l];
      if (perNode[l.b.id]) perNode[l.b.id].push(l); else perNode[l.b.id] = [l];
    });
    var chosen = {};
    Object.keys(perNode).forEach(function (id) {
      perNode[id].sort(function (x, y) { return y.n - x.n || x.a.id.localeCompare(y.a.id); })
        .slice(0, 3)
        .forEach(function (l) {
          var k = [l.a.id, l.b.id].sort().join('\u0001');
          if (!strongKeys[k]) chosen[k] = l;
        });
    });
    Object.keys(chosen).forEach(function (k) {
      var l = chosen[k];
      links.push({ a: l.a, b: l.b, n: l.n, weak: true });
    });

    // 轻量标签传播：只用强边做社区聚类，弱边不参与，避免大量期级关联把整图染成一色
    for (var round = 0; round < 8; round++) {
      var changed = false;
      nodes.forEach(function (n) {
        var score = {};
        score[n.group] = 0.6;
        links.forEach(function (l) {
          if (l.weak) return;
          var other = l.a === n ? l.b : (l.b === n ? l.a : null);
          if (other) score[other.group] = (score[other.group] || 0) + l.n;
        });
        var best = n.group, bestScore = score[best] || 0;
        Object.keys(score).forEach(function (g) {
          if (score[g] > bestScore) { bestScore = score[g]; best = parseInt(g, 10); }
        });
        if (best !== n.group) { n.group = best; changed = true; }
      });
      if (!changed) break;
    }

    var adj = {};
    nodes.forEach(function (n) { adj[n.id] = {}; });
    links.forEach(function (l) {
      adj[l.a.id][l.b.id] = l.n;
      adj[l.b.id][l.a.id] = l.n;
    });
    return { nodes: nodes, links: links, byId: byId, adj: adj,
      total: total, minCount: minCount };
  }

  function mountTagGraph(idx) {
    var canvas = document.getElementById('tag-graph');
    if (!canvas || !canvas.getContext) return;
    var stage = document.getElementById('graph-stage');
    var tip = document.getElementById('graph-tip');
    var ctx = canvas.getContext('2d');
    var minCount = DEFAULT_MIN_COUNT, maxNodes = GRAPH_MAX_NODES;
    var data = buildGraphData(idx, { minCount: minCount, maxNodes: maxNodes });
    var dpr = window.devicePixelRatio || 1;
    var W = 0, H = 0, scale = 1, tx = 0, ty = 0;
    var alpha = 0, raf = null;
    var hover = null, dragNode = null, panning = false, lastPointer = null;
    var gestureMoved = false, downAt = null;
    var minLink = DEFAULT_MIN_LINK, showWeak = true;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(320, rect.width);
      H = Math.max(280, rect.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      var R = Math.min(W, H) * 0.34;
      data.nodes.forEach(function (n, i) {
        if (!n.x && !n.y) {
          var ang = (i / Math.max(1, data.nodes.length)) * Math.PI * 2;
          var wobble = 0.72 + 0.28 * Math.abs(Math.sin(i * 7.13));
          n.x = Math.cos(ang) * R * wobble;
          n.y = Math.sin(ang) * R * wobble;
        }
        n.r = 4.5 + Math.sqrt(n.count) * 2.8;
      });
      draw();
    }

    function updateStats() {
      var shown = document.getElementById('graph-shown');
      if (shown) {
        shown.textContent = '当前显示 ' + data.nodes.length + ' / ' + data.total + ' 个标签';
      }
      var empty = document.getElementById('graph-empty');
      if (empty) empty.hidden = data.nodes.length > 0;
    }

    // 阈值变化时重建子图：保留已有节点坐标，只让新进入的节点从中心散开
    function rebuild(keepView) {
      var prev = {};
      data.nodes.forEach(function (n) { prev[n.id] = { x: n.x, y: n.y }; });
      data = buildGraphData(idx, { minCount: minCount, maxNodes: maxNodes });
      data.nodes.forEach(function (n) {
        var p = prev[n.id];
        if (p) { n.x = p.x; n.y = p.y; }
      });
      // 过滤后把剩余节点重新居中，避免整团偏在一角
      if (data.nodes.length) {
        var cx = 0, cy = 0;
        data.nodes.forEach(function (n) { cx += n.x; cy += n.y; });
        cx /= data.nodes.length;
        cy /= data.nodes.length;
        data.nodes.forEach(function (n) { n.x -= cx; n.y -= cy; });
      }
      hover = null;
      dragNode = null;
      panning = false;
      lastPointer = null;
      downAt = null;
      if (tip) tip.hidden = true;
      if (!keepView) { scale = 1; tx = 0; ty = 0; }
      updateStats();
      resize();
      reheat(0.9);
    }

    function isNeighbor(a, b) {
      return !!(a && b && data.adj[a.id] && data.adj[a.id][b.id]);
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(W / 2 + tx, H / 2 + ty);
      ctx.scale(scale, scale);

      data.links.forEach(function (l) {
        if (l.weak ? (!showWeak || l.n < minLink) : l.n < minLink) return;
        var active = hover && (l.a === hover || l.b === hover);
        ctx.strokeStyle = active ? 'rgba(156,43,37,0.66)'
          : (l.weak ? 'rgba(110,105,95,0.10)' : 'rgba(110,105,95,0.20)');
        ctx.lineWidth = active ? 1.8 : (l.weak ? 0.6 : Math.min(3, 0.5 + l.n * 0.6));
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        ctx.lineTo(l.b.x, l.b.y);
        ctx.stroke();
      });

      data.nodes.forEach(function (n) {
        var dim = hover && n !== hover && !isNeighbor(n, hover);
        ctx.globalAlpha = dim ? 0.2 : 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = graphColor(n.group);
        ctx.fill();
        ctx.lineWidth = n === hover ? 2.5 : 1.2;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      ctx.font = '12px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      data.nodes.forEach(function (n) {
        if (hover && n !== hover && !isNeighbor(n, hover) && n.count < 3) return;
        ctx.fillStyle = n === hover ? '#1c1a17' : '#4a463f';
        ctx.fillText(n.label, n.x, n.y + n.r + 11);
      });
      ctx.restore();
    }

    function tick() {
      if (alpha < 0.006 && !dragNode) { raf = null; return; }
      var nodes = data.nodes;
      var k = Math.sqrt((W * H) / Math.max(1, nodes.length)) * 0.5;
      for (var i = 0; i < nodes.length; i++) {
        for (var j = i + 1; j < nodes.length; j++) {
          var dx = nodes[j].x - nodes[i].x, dy = nodes[j].y - nodes[i].y;
          var d2 = dx * dx + dy * dy || 1;
          var d = Math.sqrt(d2);
          var f = (k * k) / d2 * alpha;
          var fx = dx / d * f, fy = dy / d * f;
          nodes[i].vx -= fx; nodes[i].vy -= fy;
          nodes[j].vx += fx; nodes[j].vy += fy;
        }
      }
      data.links.forEach(function (l) {
        if (l.weak ? (!showWeak || l.n < minLink) : l.n < minLink) return;
        var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var rest = l.weak ? k * 2.6 : k * (1.75 - Math.min(0.85, l.n * 0.2));
        var f = (d - rest) * (l.weak ? 0.006 : 0.04) * alpha;
        var fx = dx / d * f, fy = dy / d * f;
        l.a.vx += fx; l.a.vy += fy;
        l.b.vx -= fx; l.b.vy -= fy;
      });
      nodes.forEach(function (n) {
        if (n === dragNode) { n.vx = n.vy = 0; return; }
        n.vx -= n.x * 0.0022 * alpha;
        n.vy -= n.y * 0.0022 * alpha;
        n.vx *= 0.86; n.vy *= 0.86;
        n.x += Math.max(-14, Math.min(14, n.vx));
        n.y += Math.max(-14, Math.min(14, n.vy));
        // 把节点约束在画布内，避免标签被推到边缘与操作提示重叠
        var limX = Math.max(60, W / 2 - 46);
        var limY = Math.max(52, H / 2 - 62);
        n.x = Math.max(-limX, Math.min(limX, n.x));
        n.y = Math.max(-limY, Math.min(limY, n.y));
      });
      alpha *= 0.983;
      draw();
      raf = requestAnimationFrame(tick);
    }

    function reheat(v) {
      alpha = Math.max(alpha, v || 0.3);
      if (raf === null) raf = requestAnimationFrame(tick);
    }

    function point(ev) {
      var r = canvas.getBoundingClientRect();
      var src = ev.touches && ev.touches.length ? ev.touches[0] : ev;
      return {
        x: (src.clientX - r.left - W / 2 - tx) / scale,
        y: (src.clientY - r.top - H / 2 - ty) / scale,
        sx: src.clientX - r.left,
        sy: src.clientY - r.top
      };
    }

    function hit(p) {
      for (var i = data.nodes.length - 1; i >= 0; i--) {
        var n = data.nodes[i];
        var dx = p.x - n.x, dy = p.y - n.y;
        if (dx * dx + dy * dy <= (n.r + 7) * (n.r + 7)) return n;
      }
      return null;
    }

    // 线段与矩形相交的重叠长度（Liang-Barsky 裁剪），0 表示不相交
    function segRectOverlap(x1, y1, x2, y2, rx, ry, rw, rh) {
      var dx = x2 - x1, dy = y2 - y1;
      var p = [-dx, dx, -dy, dy];
      var q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
      var t0 = 0, t1 = 1;
      for (var i = 0; i < 4; i++) {
        if (p[i] === 0) {
          if (q[i] < 0) return 0;
        } else {
          var r = q[i] / p[i];
          if (p[i] < 0) {
            if (r > t1) return 0;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return 0;
            if (r < t1) t1 = r;
          }
        }
      }
      return t1 > t0 ? Math.sqrt(dx * dx + dy * dy) * (t1 - t0) : 0;
    }

    // 围绕节点试 8 个方位，选遮挡可见连线最少的位置；结果只依赖节点，悬停时不会跳动
    function pickTipPos(n) {
      var tw = tip.offsetWidth || 200;
      var th = tip.offsetHeight || 84;
      var nx = W / 2 + tx + n.x * scale;
      var ny = H / 2 + ty + n.y * scale;
      var segs = [];
      data.links.forEach(function (l) {
        if (l.weak ? (!showWeak || l.n < minLink) : l.n < minLink) return;
        var involves = (l.a === n || l.b === n);
        segs.push({
          x1: W / 2 + tx + l.a.x * scale, y1: H / 2 + ty + l.a.y * scale,
          x2: W / 2 + tx + l.b.x * scale, y2: H / 2 + ty + l.b.y * scale,
          w: involves ? 1 : 0.25
        });
      });
      var dirs = [[1, 0], [-1, 0], [0, -1], [0, 1],
        [0.72, -0.72], [0.72, 0.72], [-0.72, -0.72], [-0.72, 0.72]];
      var gap = 14, relR = n.r * scale + gap;
      var best = null;
      dirs.forEach(function (d, idx) {
        var dx = d[0] > 0 ? relR * d[0] : (d[0] < 0 ? -tw - relR * -d[0] : -tw / 2);
        var dy = d[1] > 0 ? relR * d[1] : (d[1] < 0 ? -th - relR * -d[1] : -th / 2);
        var left = Math.max(6, Math.min(W - tw - 6, nx + dx));
        var top = Math.max(6, Math.min(H - th - 6, ny + dy));
        var cost = idx * 1.5; // 遮挡相近时偏好右侧，符合阅读习惯
        segs.forEach(function (s) {
          cost += segRectOverlap(s.x1, s.y1, s.x2, s.y2, left, top, tw, th) * s.w;
        });
        if (!best || cost < best.cost) best = { cost: cost, left: left, top: top };
      });
      return best;
    }

    function showTip(n, p) {
      if (!tip) return;
      if (!n) { tip.hidden = true; return; }
      var near = Object.keys(data.adj[n.id] || {}).sort(function (a, b) {
        return data.adj[n.id][b] - data.adj[n.id][a];
      }).slice(0, 3).map(function (t) { return esc(t); }).join('、');
      tip.innerHTML = '<b>' + esc(n.label) + '</b><span>出现 ' + n.count + ' 次 · 关联 ' +
        Object.keys(data.adj[n.id] || {}).length + ' 个标签</span>' +
        (near ? '<em>强关联：' + near + '</em>' : '');
      tip.hidden = false;
      var pos = pickTipPos(n);
      tip.style.left = pos.left + 'px';
      tip.style.top = pos.top + 'px';
    }

    function onMove(ev) {
      var p = point(ev);
      if (downAt && (Math.abs(p.sx - downAt.x) > 5 || Math.abs(p.sy - downAt.y) > 5)) {
        gestureMoved = true;
      }
      if (dragNode) {
        dragNode.x = p.x; dragNode.y = p.y;
        dragNode.vx = dragNode.vy = 0;
        reheat(0.12); draw();
        return;
      }
      if (panning && lastPointer) {
        tx += p.sx - lastPointer.x;
        ty += p.sy - lastPointer.y;
        lastPointer = { x: p.sx, y: p.sy };
        draw();
        return;
      }
      var n = hit(p);
      if (n !== hover) {
        hover = n;
        canvas.style.cursor = n ? 'pointer' : 'grab';
        draw();
      }
      showTip(n, p);
    }

    function startGesture(ev) {
      var p = point(ev);
      downAt = { x: p.sx, y: p.sy };
      gestureMoved = false;
      dragNode = hit(p);
      if (!dragNode) { panning = true; lastPointer = { x: p.sx, y: p.sy }; }
    }

    function endGesture() {
      dragNode = null; panning = false; lastPointer = null; downAt = null;
      canvas.style.cursor = hover ? 'pointer' : 'grab';
      reheat(0.16);
    }

    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', function () {
      hover = null; showTip(null); draw();
    });
    canvas.addEventListener('mousedown', startGesture);
    window.addEventListener('mouseup', endGesture);
    canvas.addEventListener('click', function (ev) {
      if (gestureMoved) return;
      var n = hit(point(ev));
      if (n) location.hash = '#/tag/' + encodeURIComponent(n.id);
    });
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var p = point(ev);
      var next = Math.max(0.55, Math.min(2.4, scale * (ev.deltaY > 0 ? 0.9 : 1.1)));
      tx = p.sx - W / 2 - (p.x * next);
      ty = p.sy - H / 2 - (p.y * next);
      scale = next;
      draw();
    }, { passive: false });
    canvas.addEventListener('touchstart', function (ev) {
      startGesture(ev);
      ev.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', function (ev) {
      onMove(ev);
      ev.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', function () {
      if (hover && !gestureMoved) location.hash = '#/tag/' + encodeURIComponent(hover.id);
      hover = null; showTip(null);
      endGesture(); draw();
    });

    var controls = document.getElementById('graph-controls');
    if (controls) {
      controls.addEventListener('change', function (ev) {
        if (ev.target && ev.target.id === 'graph-mincount') {
          minCount = parseInt(ev.target.value, 10) || DEFAULT_MIN_COUNT;
          rebuild(true);
        } else if (ev.target && ev.target.id === 'graph-minlink') {
          minLink = parseInt(ev.target.value, 10) || DEFAULT_MIN_LINK;
          reheat(0.45);
        } else if (ev.target && ev.target.id === 'graph-weak') {
          showWeak = !!ev.target.checked;
          reheat(0.45);
        }
      });
      controls.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('[data-graph-action]') : null;
        if (!btn || btn.getAttribute('data-graph-action') !== 'reset') return;
        minLink = DEFAULT_MIN_LINK;
        showWeak = true;
        minCount = DEFAULT_MIN_COUNT;
        var sel = document.getElementById('graph-minlink');
        if (sel) sel.value = String(DEFAULT_MIN_LINK);
        var cnt = document.getElementById('graph-mincount');
        if (cnt) cnt.value = String(DEFAULT_MIN_COUNT);
        var wk = document.getElementById('graph-weak');
        if (wk) wk.checked = true;
        rebuild(false);
      });
    }

    if (window.ResizeObserver && stage) {
      new ResizeObserver(resize).observe(stage);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();
    updateStats();
    reheat(1);
  }

  function renderTagNet(all, idx) {
    idx = idx || buildTagIndex(all);
    var tags = Object.keys(idx.map).sort(function (a, b) {
      return idx.map[b].length - idx.map[a].length || a.localeCompare(b);
    });
    var itemCount = (all || []).reduce(function (n, x) { return n + (x.items || []).length; }, 0);
    var issueAll = Object.keys(idx.coIssue || {});
    var issueStrong = issueAll.filter(function (k) { return idx.coIssue[k] >= DEFAULT_MIN_LINK; });
    var html = '<div class="archive-head"><h1>标签网</h1><p>共 ' + tags.length + ' 个标签 · ' +
      itemCount + ' 条新闻 · ' + Object.keys(idx.co).length + ' 组条内共现 · ' +
      issueStrong.length + ' 组期级关联（跨 ≥' + DEFAULT_MIN_LINK + ' 期）</p></div>';

    html += '<section class="graph-card">' +
      '<div class="graph-head"><div><h2>知识图谱</h2>' +
      '<p>节点是标签，大小＝出现次数；粗线＝同一条新闻里共现，细线＝同一期里共同出现；同色代表强关联主题簇。' +
      '<span class="graph-shown" id="graph-shown"></span></p></div>' +
      '<div class="graph-tools" id="graph-controls">' +
      '<label class="graph-check"><input type="checkbox" id="graph-weak" checked> 期级关联</label>' +
      '<label>最少出现 <select id="graph-mincount" aria-label="标签最少出现次数">' +
      '<option value="1">1 次</option><option value="2">2 次</option><option value="3">3 次</option>' +
      '<option value="4">4 次</option><option value="5">5 次</option><option value="6">6 次</option>' +
      '<option value="8">8 次</option><option value="10">10 次</option>' +
      '</select></label>' +
      '<label>最少共现 <select id="graph-minlink" aria-label="最少共现次数">' +
      '<option value="2">2 次</option><option value="3">3 次</option><option value="4">4 次</option>' +
      '<option value="5">5 次</option><option value="6">6 次</option><option value="8">8 次</option>' +
      '<option value="10">10 次</option>' +
      '</select></label><button type="button" data-graph-action="reset">重置视图</button></div></div>' +
      '<div class="graph-stage" id="graph-stage">' +
      '<canvas id="tag-graph" role="img" aria-label="标签共现关系图谱，可点击节点查看该标签的跨期聚合">' +
      '你的浏览器不支持 Canvas，请查看下方的共现列表。</canvas>' +
      '<div class="graph-empty" id="graph-empty" hidden>当前阈值下没有标签，调低「最少出现」试试。</div>' +
      '<div class="graph-tip" id="graph-tip" hidden></div>' +
      '<div class="graph-hint">拖动节点 · 空白处平移 · 滚轮缩放 · 点击标签查看跨期聚合</div>' +
      '</div></section>';
    // 默认阈值落到 select 上，保证刷新后控件与图一致
    setTimeout(function () {
      var sel0 = document.getElementById('graph-minlink');
      if (sel0) sel0.value = String(DEFAULT_MIN_LINK);
      var cnt0 = document.getElementById('graph-mincount');
      if (cnt0) cnt0.value = String(DEFAULT_MIN_COUNT);
    }, 0);

    html += '<details class="tag-cloud-details" open><summary>按频次浏览（' + tags.length + '）</summary><section class="tag-cloud">';
    tags.forEach(function (t) {
      html += '<a class="tag-cloud-item" href="#/tag/' + encodeURIComponent(t) + '">' +
        esc(t) + '<sup>' + idx.map[t].length + '</sup></a>';
    });
    html += '</section></details>';

    var pairs = Object.keys(idx.co).map(function (k) {
      var p = k.split('\u0001');
      return { a: p[0], b: p[1], n: idx.co[k] };
    }).sort(function (x, y) { return y.n - x.n; }).slice(0, 12);
    if (pairs.length) {
      html += '<section class="tag-links"><h2>最强共现 · TOP 12</h2><ul>';
      pairs.forEach(function (p) {
        html += '<li><a href="#/tag/' + encodeURIComponent(p.a) + '">' + esc(p.a) + '</a><span> × </span>' +
          '<a href="#/tag/' + encodeURIComponent(p.b) + '">' + esc(p.b) + '</a><b>' + p.n + ' 条</b></li>';
      });
      html += '</ul></section>';
    }
    return html;
  }

  var PAGE_SIZE = 20;

  function pagerHTML(page, pages, attr) {
    if (pages <= 1) return '';
    var out = '<div class="archive-pager" style="display:flex;gap:12px;align-items:center;justify-content:center;margin:20px 0;">';
    if (page > 1) out += '<button type="button" ' + attr + '="' + (page - 1) + '">← 上一页</button>';
    out += '<span class="muted">第 ' + page + ' / ' + pages + ' 页</span>';
    if (page < pages) out += '<button type="button" ' + attr + '="' + (page + 1) + '">下一页 →</button>';
    return out + '</div>';
  }

  function renderTagPage(tag, all, page) {
    var idx = buildTagIndex(all);
    var list = (idx.map[tag] || []).slice();
    var dates = {};
    list.forEach(function (r) { dates[r.date] = 1; });
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    page = Math.max(1, Math.min(page || 1, pages));
    var html = '<div class="archive-head"><h1>标签 · ' + esc(tag) + '</h1><p>' + list.length +
      ' 条新闻 · 横跨 ' + Object.keys(dates).length + ' 期</p></div>';
    html += '<p class="tag-back"><a href="/#/tags">← 返回标签网</a></p>';
    if (!list.length) return html + '<div class="empty">这个标签下暂时没有新闻。</div>';
    html += pagerHTML(page, pages, 'data-tag-page');
    list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).forEach(function (r) {
      html += '<section class="tag-result">';
      html += '<div class="tr-meta"><a href="#/' + esc(r.date) + '">' + esc(r.date) + '</a>';
      r.tags.forEach(function (t) {
        html += '<a class="tag" href="#/tag/' + encodeURIComponent(t) + '">' + esc(t) + '</a>';
      });
      html += '</div>';
      html += '<h2><a href="#/' + esc(r.date) + '">' + esc(r.title) + '</a></h2>';
      if (r.facts) html += '<p class="facts">' + linkifyFacts(r.facts, r.sources) + '</p>';
      if (r.comment) html += '<div class="comment"><div>' + esc(r.comment) + '</div></div>';
      if (r.quote) html += '<div class="quote">' + esc(r.quote) + '</div>';
      html += renderSources(r.sources);
      html += '</section>';
    });
    return html + pagerHTML(page, pages, 'data-tag-page');
  }

  function renderArchive(manifest, page) {
    var issues = manifest.issues || [];
    var pages = Math.max(1, Math.ceil(issues.length / PAGE_SIZE));
    page = Math.max(1, Math.min(page || 1, pages));
    var html = '<div class="archive-head"><h1>往期归档</h1><p>共 ' + issues.length + ' 期 · 按时间倒序</p></div>';
    if (!issues.length) return emptyState();
    html += pagerHTML(page, pages, 'data-archive-page');
    html += '<ul class="archive-list">';
    issues.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).forEach(function (it) {
      html += '<li><a href="#/' + esc(it.date) + '">';
      html += '<span class="a-date">' + esc(it.date) + '</span>';
      html += '<span><span class="a-title">' + esc(issueTitle(it.date, it)) + '</span>' +
        '<span class="a-views" data-date="' + esc(it.date) + '"></span></span>';
      html += '</a></li>';
    });
    html += '</ul>';
    return html + pagerHTML(page, pages, 'data-archive-page');
  }

  function emptyState() {
    return '<div class="empty"><h2>首期还在准备中</h2><p>每天中午 12:00 前后更新，稍后再来看看。</p></div>';
  }

  function showError(err) {
    app.innerHTML = '<div class="empty"><h2>加载失败</h2><p>' + esc(err.message || err) + '</p>' +
      '<p class="muted">请确认 posts/index.json 已随站点一起发布。</p></div>';
  }

  function route(manifest) {
    var hash = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    var index = manifest.issues || [];

    // 从旧书签、历史记录或已打开的标签页重新进入根域名时，地址里可能残留
    // #/YYYY-MM-DD 这样的往期锚点。根入口一律回到最新一期，并清掉过期锚点；
    // 站内点击「往期」产生的 hashchange 不在此列，仍可正常查看往期。
    if (!window.__zaobaoRouted) {
      window.__zaobaoRouted = true;
      var path = location.pathname;
      if (hash && /^\d{4}-\d{2}-\d{2}$/.test(hash) &&
          (path === '/' || /\/index\.html$/.test(path))) {
        history.replaceState(null, '', path);
        hash = '';
      }
    }

    if (hash === 'archive') {
      document.title = '往期归档 · 每日枣报';
      app.innerHTML = renderArchive(manifest, 1);
      fillPastViews(app);
      return;
    }

    if (hash === 'tags' || hash.indexOf('tag/') === 0) {
      app.innerHTML = '<div class="loading">正在整理标签网…</div>';
      getAllIssues(manifest).then(function (all) {
        window.__zaobaoAll = all;
        if (hash === 'tags') {
          document.title = '标签网 · 每日枣报';
          var tagIdx = buildTagIndex(all);
          app.innerHTML = renderTagNet(all, tagIdx);
          mountTagGraph(tagIdx);
        } else {
          var tag = hash.slice(4);
          document.title = '标签 ' + tag + ' · 每日枣报';
          app.innerHTML = renderTagPage(tag, all, 1);
        }
      }).catch(showError);
      return;
    }

    var date = hash;
    var isDefaultEntry = (!date || date === 'latest');
    if (isDefaultEntry) {
      if (!index.length) {
        document.title = '每日枣报';
        app.innerHTML = emptyState();
        return;
      }
      // 默认入口永远展示最新一期：不改写地址栏，刷新/重开页面时会重新解析，
      // 从而每次打开看到的都是当天最新的一期（#/latest 亦可收藏）。
      date = index[0].date;
      // 静态预渲染接管：DOM 已是当期正文，原地保留、不先清空再重绘，避免手机端闪烁；
      // index.json 若有更新期次（预渲染缓存滞后），则落到下方常规渲染无缝替换。
      var pre = app.querySelector('article.issue[data-prerender-date]');
      if (pre && pre.getAttribute('data-prerender-date') === date) {
        activeIssue = { date: date };
        document.title = (index[0].title || ('每日枣报 · ' + date)) + ' · 每日枣报';
        hydrateIssue(date);
        return;
      }
    }

    loadJSON('posts/' + encodeURIComponent(date) + '.json')
      .then(function (issue) {
        document.title = (issue.subtitle || issue.title || ('每日枣报 · ' + date)) + ' · 每日枣报';
        app.innerHTML = renderIssue(issue, index, 0, []);
        hydrateIssue(date);
      })
      .catch(function (e) {
        showError(e);
      });
  }

  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('[data-jump="past"]') : null;
    if (!target) return;
    var section = document.getElementById('past-issues');
    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function closeInlineSources(except) {
    var nodes = document.querySelectorAll('.src-inl.open');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] !== except) nodes[i].classList.remove('open');
    }
  }

  document.addEventListener('click', function (e) {
    var mk = e.target && e.target.closest ? e.target.closest('.src-inl .mk') : null;
    if (mk) {
      var box = mk.parentNode;
      var wasOpen = box.classList.contains('open');
      closeInlineSources(box);
      if (wasOpen) box.classList.remove('open'); else box.classList.add('open');
      e.stopPropagation();
      return;
    }
    if (e.target && e.target.closest && e.target.closest('.src-card')) return;
    closeInlineSources(null);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeInlineSources(null); return; }
    var mk = e.target && e.target.closest ? e.target.closest('.src-inl .mk') : null;
    if (mk && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      mk.click();
    }
  });

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.classList || !form.classList.contains('comment-form')) return;
    e.preventDefault();
    var date = form.getAttribute('data-date');
    var name = (form.elements.name.value || '').trim().slice(0, 20) || '匿名读者';
    var text = (form.elements.text.value || '').trim().slice(0, 500);
    if (!text) return;
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = '发表中…'; }
    postComment(date, name, text)
      .then(function (list) {
        form.elements.text.value = '';
        var wrap = document.querySelector('.comment-list-wrap');
        if (wrap && list) wrap.innerHTML = renderCommentList(list);
      })
      .catch(function () {
        var now = new Date();
        var stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
          ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
        var key = 'zaobao:comments:' + date;
        var local = [];
        try { local = JSON.parse(storeGet(key, '[]')) || []; } catch (err) { local = []; }
        local.push({ name: name, text: text, time: stamp });
        storeSet(key, JSON.stringify(local.slice(-200)));
        form.elements.text.value = '';
        var wrap = document.querySelector('.comment-list-wrap');
        if (wrap) wrap.innerHTML = renderCommentList(local);
      })
      .then(function () {
        if (btn) { btn.disabled = false; btn.textContent = '发表留言'; }
      });
  });

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-archive-page],[data-tag-page]') : null;
    if (!el) return;
    var n = parseInt(el.getAttribute('data-archive-page') || el.getAttribute('data-tag-page'), 10);
    if (isNaN(n)) return;
    if (el.hasAttribute('data-archive-page') && window.__zaobaoManifest) {
      app.innerHTML = renderArchive(window.__zaobaoManifest, n);
      fillPastViews(app);
    } else if (el.hasAttribute('data-tag-page') && window.__zaobaoAll) {
      var tag = decodeURIComponent(location.hash.replace(/^#\/?tag\//, ''));
      app.innerHTML = renderTagPage(tag, window.__zaobaoAll, n);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ===== 单条新闻分享长图：原生 Canvas 2D，点击时按需绘制，零外部依赖 ===== */
  var POSTER_W = 1080, PP = 88, PCW = POSTER_W - PP * 2;
  var PC = {
    bg: '#faf9f6', surface: '#ffffff', ink: '#1c1a17', soft: '#4a463f',
    muted: '#8a857b', line: '#e6e2d9', accent: '#9c2b25', card: '#f7ece9', tag: '#f2efe8'
  };
  var PFONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  var PSERIF = '"Songti SC", "Noto Serif CJK SC", "STSong", Georgia, serif';

  function pFont(ctx, size, weight, serif) {
    ctx.font = (weight || 400) + ' ' + size + 'px ' + (serif ? PSERIF : PFONT);
  }

  // 精确按中文字符实测宽度折行，兼顾行首禁则与行尾开括号
  function pWrap(ctx, text, maxW) {
    var paras = String(text == null ? '' : text).replace(/\r/g, '').split('\n');
    var noStart = '，。！？、；：）》」』”’…·,.!?;:)]}>';
    var noEnd = '（《「『“‘([{<';
    var out = [];
    paras.forEach(function (para) {
      var chars = Array.from ? Array.from(para) : para.split('');
      var line = '';
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        var next = line + ch;
        if (line && ctx.measureText(next).width > maxW) {
          if (noStart.indexOf(ch) >= 0) { line = next; continue; }
          var last = line.slice(-1);
          if (noEnd.indexOf(last) >= 0 && line.length > 1) {
            out.push(line.slice(0, -1));
            line = last + ch;
          } else {
            out.push(line);
            line = ch;
          }
        } else {
          line = next;
        }
      }
      if (line || !out.length) out.push(line);
    });
    return out;
  }

  function pLines(ctx, text, size, weight, maxW, serif) {
    pFont(ctx, size, weight, serif);
    return pWrap(ctx, text, maxW);
  }

  function pDrawLines(ctx, lines, x, firstY, lh) {
    lines.forEach(function (line, i) { ctx.fillText(line, x, firstY + i * lh); });
  }

  function pRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function pMeasure(ctx, issue, item, no, isLast) {
    var m = {};
    var d = String(issue.date || '').split('-');
    m.issueLabel = '第 ' + (issue.issueNo || '---') + ' 期 · ' +
      (d.length === 3 ? (d[0] + ' 年 ' + (+d[1]) + ' 月 ' + (+d[2]) + ' 日') : String(issue.date || ''));
    m.no = pad(no);
    m.cardLabel = isLast ? '轻 松 收 尾' : '枣 评 · 吐 槽';

    pFont(ctx, 22, 400, false);
    m.tags = [];
    var tx = PP + 96;
    (item.tags || []).slice(0, 4).forEach(function (t) {
      var w = Math.ceil(ctx.measureText(t).width) + 34;
      if (tx + w <= POSTER_W - PP) { m.tags.push({ text: t, x: tx, w: w }); tx += w + 12; }
    });

    m.title = pLines(ctx, item.title || '', 46, 700, PCW, false);
    m.facts = pLines(ctx, item.facts || '', 30, 400, PCW, false);
    m.comment = item.comment ? pLines(ctx, item.comment, 29, 400, PCW - 72, false) : [];
    m.quote = item.quote ? pLines(ctx, item.quote, 32, 700, PCW - 84, false) : [];
    var srcNames = (item.sources || []).map(function (s) {
      return typeof s === 'string' ? s : ((s && (s.name || s.title)) || '');
    }).filter(Boolean).join('  ·  ');
    m.sources = pLines(ctx, srcNames, 22, 400, PCW, false);

    var y = 10;                       // 顶部暗红细条
    m.mastY = y + 106;                // 报头基线
    m.issueY = m.mastY - 4;
    m.ruleY = y + 162;                // 双分隔线
    y = m.ruleY + 22;
    m.noY = y + 38;
    m.tagsY = y;
    y += 76;
    m.titleY = y + 52;
    y += m.title.length * 66 + 20;
    m.titleRuleY = y;
    y += 34;
    m.factsY = y + 36;
    y += m.facts.length * 56;
    if (m.comment.length) {
      y += 34;
      m.cardY = y;
      m.cardLabelY = y + 46;
      m.commentY = y + 96;
      y = m.commentY + (m.comment.length - 1) * 56 + 40;
      m.cardH = y - m.cardY;
    }
    if (m.quote.length) {
      y += 32;
      m.quoteBoxY = y;
      m.quoteY = y + 48;
      y = m.quoteY + (m.quote.length - 1) * 54 + 40;
      m.quoteBoxH = y - m.quoteBoxY;
    }
    y += 42;
    m.footRuleY = y;
    m.srcLabelY = y + 46;
    m.sourcesY = y + 82;
    y += 82 + m.sources.length * 36;
    m.brandY = y + 44;
    m.urlY = y + 92;
    m.height = Math.ceil(y + 126);
    return m;
  }

  function drawPoster(issue, item, no, isLast) {
    var canvas = document.createElement('canvas');
    canvas.width = POSTER_W;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.textBaseline = 'alphabetic';
    var m = pMeasure(ctx, issue, item, no, isLast);
    canvas.height = m.height;

    ctx.fillStyle = PC.bg; ctx.fillRect(0, 0, POSTER_W, m.height);
    ctx.fillStyle = PC.accent; ctx.fillRect(0, 0, POSTER_W, 10);

    pFont(ctx, 56, 700, true); ctx.fillStyle = PC.ink;
    ctx.fillText('每日枣报', PP, m.mastY);
    pFont(ctx, 23, 400, false); ctx.fillStyle = PC.muted;
    ctx.textAlign = 'right'; ctx.fillText(m.issueLabel, POSTER_W - PP, m.issueY);
    ctx.textAlign = 'left';
    ctx.fillStyle = PC.accent; ctx.fillRect(PP, m.ruleY, PCW, 3);
    ctx.fillStyle = PC.line; ctx.fillRect(PP, m.ruleY + 7, PCW, 1);

    pFont(ctx, 38, 700, true); ctx.fillStyle = PC.accent;
    ctx.fillText(m.no, PP, m.noY);
    m.tags.forEach(function (t) {
      pRoundRect(ctx, t.x, m.tagsY, t.w, 40, 20);
      ctx.fillStyle = PC.tag; ctx.fill();
      ctx.strokeStyle = PC.line; ctx.lineWidth = 1; ctx.stroke();
      pFont(ctx, 22, 400, false); ctx.fillStyle = PC.muted;
      ctx.fillText(t.text, t.x + 17, m.tagsY + 28);
    });

    pFont(ctx, 46, 700, false); ctx.fillStyle = PC.ink;
    pDrawLines(ctx, m.title, PP, m.titleY, 66);
    ctx.fillStyle = PC.accent; ctx.fillRect(PP, m.titleRuleY, 64, 5);

    pFont(ctx, 30, 400, false); ctx.fillStyle = PC.soft;
    pDrawLines(ctx, m.facts, PP, m.factsY, 56);

    if (m.comment.length) {
      pRoundRect(ctx, PP, m.cardY, PCW, m.cardH, 18);
      ctx.fillStyle = PC.card; ctx.fill();
      ctx.fillStyle = PC.accent; ctx.fillRect(PP, m.cardY + 22, 6, m.cardH - 44);
      pFont(ctx, 24, 700, false); ctx.fillStyle = PC.accent;
      ctx.fillText(m.cardLabel, PP + 36, m.cardLabelY);
      pFont(ctx, 29, 400, false); ctx.fillStyle = PC.ink;
      pDrawLines(ctx, m.comment, PP + 36, m.commentY, 56);
    }

    if (m.quote.length) {
      pRoundRect(ctx, PP, m.quoteBoxY, PCW, m.quoteBoxH, 14);
      ctx.fillStyle = PC.surface; ctx.fill();
      ctx.strokeStyle = PC.line; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = PC.accent; ctx.fillRect(PP, m.quoteBoxY + 18, 6, m.quoteBoxH - 36);
      pFont(ctx, 32, 700, false); ctx.fillStyle = PC.ink;
      pDrawLines(ctx, m.quote, PP + 42, m.quoteY, 54);
    }

    ctx.fillStyle = PC.line; ctx.fillRect(PP, m.footRuleY, PCW, 1);
    pFont(ctx, 22, 700, false); ctx.fillStyle = PC.accent;
    ctx.fillText('信息来源', PP, m.srcLabelY);
    pFont(ctx, 22, 400, false); ctx.fillStyle = PC.muted;
    pDrawLines(ctx, m.sources, PP, m.sourcesY, 36);
    pFont(ctx, 26, 600, true); ctx.fillStyle = PC.accent;
    ctx.fillText('独立 · 克制 · 有态度', PP, m.brandY);
    pFont(ctx, 22, 400, false); ctx.fillStyle = PC.muted;
    ctx.fillText('zaobao.sdgzu.edu.kg', PP, m.urlY);
    return canvas;
  }

  var posterOverlay = null;
  function closePoster() {
    if (posterOverlay && posterOverlay.parentNode) posterOverlay.parentNode.removeChild(posterOverlay);
    posterOverlay = null;
    document.body.style.overflow = '';
  }
  function showPoster(dataURL, fileName) {
    closePoster();
    var ov = document.createElement('div');
    ov.className = 'zp-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="zp-sheet">' +
      '<button type="button" class="zp-close" aria-label="关闭">×</button>' +
      '<img class="zp-img" src="' + dataURL + '" alt="单条新闻分享长图">' +
      '<p class="zp-tip">长按图片即可保存或转发给微信好友</p>' +
      '<a class="zp-dl" href="' + dataURL + '" download="' + esc(fileName) + '">下载图片</a>' +
      '</div>';
    document.body.appendChild(ov);
    posterOverlay = ov;
    document.body.style.overflow = 'hidden';
    ov.addEventListener('click', function (e) {
      if (e.target === ov || (e.target.closest && e.target.closest('.zp-close'))) closePoster();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && posterOverlay) closePoster();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-poster-item]') : null;
    if (!btn) return;
    e.preventDefault();
    var date = btn.getAttribute('data-poster-date');
    var no = parseInt(btn.getAttribute('data-poster-item'), 10);
    function paint(issue) {
      if (!issue || !issue.items || !issue.items[no - 1] || issue.date !== date) return;
      btn.disabled = true;
      var label = btn.querySelector('span');
      if (label) label.textContent = '生成中…';
      setTimeout(function () {
        try {
          var canvas = drawPoster(issue, issue.items[no - 1], no, no === issue.items.length);
          if (!canvas) throw new Error('Canvas 2D 不可用');
          showPoster(canvas.toDataURL('image/png'), '每日枣报-' + issue.date + '-' + pad(no) + '.png');
        } catch (err) {
          alert('分享图生成失败：' + (err && err.message ? err.message : '浏览器不支持 Canvas'));
        } finally {
          btn.disabled = false;
          if (label) label.textContent = '分享图';
        }
      }, 30);
    }
    if (activeIssue && activeIssue.date === date && activeIssue.items) {
      paint(activeIssue);
    } else {
      // 预渲染首页首屏不拉当期 JSON，点击分享图时再按需取数
      loadJSON('posts/' + encodeURIComponent(date) + '.json').then(paint).catch(function () {
        alert('分享图生成失败：无法读取当期数据');
      });
    }
  });

  loadIndex()
    .then(function (manifest) {
      window.__zaobaoManifest = manifest;
      route(manifest);
      window.addEventListener('hashchange', function () { route(manifest); });
    })
    .catch(function (e) {
      showError(e);
    });
})();
