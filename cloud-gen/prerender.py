#!/usr/bin/env python3
"""纯标准库首页静态预渲染：把 posts/<D>.json 渲染成与 assets/app.js renderIssue()
同构的 HTML，精准替换 index.html 中 PRERENDER_START/END 之间的内容。

用法：
  python3 cloud-gen/prerender.py <posts/D.json> <index.html> [posts/index.json]
失败时打印警告并返回非 0，调用方（发布流程）仅警告、不阻断出报。
"""

import datetime
import html
import json
import os
import re
import sys
from urllib.parse import quote

START = "<!-- PRERENDER_START -->"
END = "<!-- PRERENDER_END -->"

ESC_TABLE = str.maketrans({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})

SOURCE_SITES = [
    ("新华社", "http://www.xinhuanet.com/"), ("新华网", "http://www.xinhuanet.com/"),
    ("央视", "https://news.cctv.com/"), ("央视新闻", "https://news.cctv.com/"),
    ("人民日报", "http://www.people.com.cn/"), ("人民网", "http://www.people.com.cn/"),
    ("光明日报", "https://www.gmw.cn/"), ("中青报", "https://www.cyol.com/"),
    ("中国青年报", "https://www.cyol.com/"), ("财新", "https://www.caixin.com/"),
    ("新京报", "https://www.bjnews.com.cn/"), ("南都", "https://www.oeeee.com/"),
    ("南方都市报", "https://www.oeeee.com/"), ("南方周末", "https://www.infzm.com/"),
    ("澎湃", "https://www.thepaper.cn/"), ("澎湃新闻", "https://www.thepaper.cn/"),
    ("第一财经", "https://www.yicai.com/"), ("一财", "https://www.yicai.com/"),
    ("FT", "https://www.ft.com/"), ("金融时报", "https://www.ft.com/"),
    ("WSJ", "https://www.wsj.com/"), ("华尔街日报", "https://www.wsj.com/"),
    ("NYT", "https://www.nytimes.com/"), ("纽约时报", "https://www.nytimes.com/"),
    ("路透", "https://www.reuters.com/"), ("路透社", "https://www.reuters.com/"),
    ("彭博", "https://www.bloomberg.com/"), ("彭博社", "https://www.bloomberg.com/"),
    ("上海证券报", "https://www.cnstock.com/"), ("证券时报", "https://www.stcn.com/"),
    ("财联社", "https://www.cls.cn/"), ("央视网", "https://www.cctv.com/"),
    ("央视财经", "https://tv.cctv.com/cctv2/"), ("新京报贝壳财经", "https://www.bjnews.com.cn/"),
    ("工信部", "https://www.miit.gov.cn/"), ("国家数据局", "https://www.nda.gov.cn/"),
    ("中国地震局", "https://www.cea.gov.cn/"), ("中国工商银行", "https://www.icbc.com.cn/"),
    ("12306", "https://www.12306.cn/"),
]
EXTRA_SOURCE_ALIAS = {"工信部": ["工业和信息化部"]}

ICON = {
    "moments": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><circle cx="12" cy="12" r="9" stroke-dasharray="2.2 2.6"/></svg>',
    "weibo": '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8.2c-4.5 0-8.2 2.8-8.2 6.1 0 3.4 3.7 6.1 8.2 6.1s8.2-2.7 8.2-6.1c0-3.3-3.7-6.1-8.2-6.1zm0 9.4c-2.9 0-5.3-1.5-5.3-3.4 0-1.8 2.4-3.3 5.3-3.3s5.3 1.5 5.3 3.3c0 1.9-2.4 3.4-5.3 3.4z"/><path d="M17.8 3.2c2.6.5 4.3 2.3 4.3 4.5 0 1.2-.5 2.3-1.4 3.1l-1.3-1.4c.6-.5.9-1.1.9-1.8 0-1.3-1.1-2.4-2.7-2.8l.2-1.6zM4.6 6.9C5.9 5.7 7.7 5 9.6 5l.1 1.7c-1.4.1-2.6.6-3.5 1.4L4.6 6.9z"/><circle cx="12" cy="14.2" r="1.7"/></svg>',
    "x": '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L5.9 22H2.8l7.3-8.4L2 2h6.5l4.4 5.8L18.9 2zm-1.1 18h1.7L7.3 3.9H5.5L17.8 20z"/></svg>',
    "wechat": '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.7 3C4.9 3 1.8 5.7 1.8 9.1c0 2 .9 3.8 2.4 5l-.6 1.9 2.1-1.1c.8.2 1.7.4 2.6.4h.5c-.1-.4-.1-.9-.1-1.4 0-3.6 3.2-6.5 7.2-6.5h.4C15.9 4.8 12.7 3 8.7 3zm-2.9 5.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm5.8 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/><path d="M22.2 14.2c0-3-2.9-5.4-6.4-5.4s-6.4 2.4-6.4 5.4 2.9 5.4 6.4 5.4c.7 0 1.4-.1 2-.3l2 1-.6-1.8c1.8-1 3-2.7 3-4.3zm-8.6-1.6a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8zm4 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8z"/></svg>',
    "facebook": '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0 0 22 12z"/></svg>',
    "instagram": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.6" cy="6.4" r="1.1" fill="currentColor" stroke="none"/></svg>',
    "linkedin": '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.4 2H3.6C2.7 2 2 2.7 2 3.6v16.8c0 .9.7 1.6 1.6 1.6h16.8c.9 0 1.6-.7 1.6-1.6V3.6c0-.9-.7-1.6-1.6-1.6zM8 18.5H5V9.4h3v9.1zM6.5 8.1a1.7 1.7 0 1 1 0-3.5 1.7 1.7 0 0 1 0 3.5zm12 10.4h-3v-4.5c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4v4.6H9.2V9.4h2.9v1.2h.1c.4-.8 1.4-1.6 2.9-1.6 3.1 0 3.7 2 3.7 4.6v5z"/></svg>',
    "copy": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M9.5 14.5l5-5"/><path d="M11.5 6.8l1.2-1.2a3.8 3.8 0 0 1 5.4 5.4l-1.2 1.2"/><path d="M12.5 17.2l-1.2 1.2a3.8 3.8 0 0 1-5.4-5.4l1.2-1.2"/></svg>',
    "system": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.3M8.3 13.2l7.4 4.3"/></svg>',
    "more": '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
}
BTNS = [
    ("moments", "朋友圈", "sh-moments"), ("weibo", "微博", "sh-weibo"),
    ("x", "X", "sh-x"), ("wechat", "微信", "sh-wechat"),
    ("facebook", "Facebook", "sh-facebook"), ("instagram", "Instagram", "sh-instagram"),
    ("linkedin", "LinkedIn", "sh-linkedin"), ("copy", "复制链接", "sh-copy"),
    ("system", "更多分享", "sh-system"),
]
FULL_MAIN_ACTS = ["wechat", "moments", "weibo", "x", "facebook", "instagram"]
MINI_MAIN_ACTS = ["moments", "weibo", "x"]
HEART_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.6-7.5-10C4.5 7.3 6.8 5.2 9.4 5.2c1.3 0 2.4.6 2.6 1.5.2-.9 1.3-1.5 2.6-1.5 2.6 0 4.9 2.1 4.9 5.3 0 5.4-7.5 10-7.5 10z"/></svg>'
POSTER_BTN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 17l4.5-4.5 3.5 3.5 2.5-2.5L20 18"/></svg>'


def safe_url(u):
    s = str(u or "").strip()
    return s if re.match(r"^https?://", s, re.I) else ""


def esc(s):
    return str("" if s is None else s).translate(ESC_TABLE)


def js_param(data):
    """对齐 JS encodeURIComponent(JSON.stringify(data))"""
    return quote(json.dumps(data, ensure_ascii=False, separators=(",", ":")), safe="!~*'()")


def fmt_date(date_str):
    p = str(date_str).split("-")
    if len(p) != 3:
        return str(date_str)
    try:
        d = datetime.date(int(p[0]), int(p[1]), int(p[2]))
    except ValueError:
        return str(date_str)
    week = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"][d.weekday()]
    return "%s 年 %d 月 %d 日 · %s" % (p[0], int(p[1]), int(p[2]), week)


def pad(n):
    return ("0" if n < 10 else "") + str(n)


def source_url(name):
    s = re.sub(r"[（(][^）)]*[）)]", "", str(name or "")).strip()
    if not s:
        return None
    for k, u in SOURCE_SITES:
        if k == s:
            return u
    for k, u in SOURCE_SITES:
        if k in s:
            return u
    return "https://www.baidu.com/s?wd=" + quote(s, safe="!~*'()-_.~")


def source_aliases(s):
    if isinstance(s, str):
        name, url = s, source_url(s)
    elif isinstance(s, dict):
        name = s.get("name") or s.get("title") or ""
        url = s.get("url")
    else:
        return []
    if not url or "baidu.com/s?wd=" in url:
        return []
    out = []

    def add(a):
        a = str(a or "").strip()
        if a and a not in out:
            out.append(a)

    add(name)
    main = re.sub(r"[（(][^）)]*[）)]", "", name).replace("《", "").replace("》", "").replace("<", "").replace(">", "").strip()
    add(main)
    for p in re.findall(r"[（(]([^）)]*)[）)]", name):
        inner = re.sub(r"^[（(]|[）)]$", "", p)
        for tok in re.split(r"[，,、\s/|]+", inner):
            tok = tok.strip()
            if re.fullmatch(r"[A-Za-z][A-Za-z.\- ]{1,24}", tok):
                add(tok)
    for b in re.findall(r"《[^》]+》", name):
        add(b.replace("《", "").replace("》", ""))
    for a in EXTRA_SOURCE_ALIAS.get(main, []):
        add(a)
    return [{"alias": a, "url": url} for a in out]


def linkify_facts(facts, sources):
    raw = str(facts or "")
    if not raw or not sources:
        return esc(raw)
    seen, lst = set(), []
    for s in sources:
        if not s:
            continue
        for p in source_aliases(s):
            if p["alias"] in seen:
                continue
            seen.add(p["alias"])
            lst.append(p)
    lst.sort(key=lambda p: -len(p["alias"]))
    if not lst:
        return esc(raw)
    pattern = re.compile("|".join(re.escape(p["alias"]) for p in lst))
    by_alias = {}
    for p in lst:
        by_alias.setdefault(p["alias"], p["url"])
    out, last, linked = [], 0, set()
    for m in pattern.finditer(raw):
        alias = m.group(0)
        target = by_alias.get(alias)
        ascii_alias = all(32 <= ord(c) <= 126 for c in alias)
        prev = raw[m.start() - 1] if m.start() > 0 else ""
        nxt = raw[m.end()] if m.end() < len(raw) else ""
        bounded = (not ascii_alias) or (not re.search(r"[A-Za-z0-9]", prev) and not re.search(r"[A-Za-z0-9]", nxt))
        u = safe_url(target)
        if u and bounded and alias not in linked:
            linked.add(alias)
            out.append(esc(raw[last:m.start()]))
            out.append('<a class="src-inline" href="' + esc(u) +
                       '" target="_blank" rel="noopener noreferrer" title="查看来源：' + esc(alias) +
                       '">' + esc(alias) + '</a>')
        else:
            out.append(esc(raw[last:m.end()]))
        last = m.end()
    out.append(esc(raw[last:]))
    return "".join(out)


def has_source_spans(it):
    return bool(it and isinstance(it.get("sourceSpans"), list) and it["sourceSpans"])


def source_card_html(lst, key):
    valid = []
    for s in lst or []:
        if not s:
            continue
        if isinstance(s, str):
            name, url = esc(s), None
        else:
            name = esc(s.get("name") or s.get("title") or s.get("url") or "来源")
            url = safe_url(s["url"]) if s.get("url") else None
        valid.append(('<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + name + ' ↗</a>')
                     if url else ('<span>' + name + '</span>'))
    if not valid:
        return ""
    return ('<span class="src-inl" data-src="' + esc(key) + '">' +
            '<span class="mk" tabindex="0" role="button" aria-label="该段信息源 · ' + str(len(valid)) + ' 家">源<sup>' +
            str(len(valid)) + '</sup></span>' +
            '<span class="src-card"><span class="ch">该段信息源 · ' + str(len(valid)) + ' 家</span>' +
            "".join(valid) + '</span></span>')


def render_facts_with_sources(facts, sources, spans, prefix):
    raw = str(facts or "")
    if not raw:
        return ""
    lst = spans if isinstance(spans, list) else []
    if not lst:
        return linkify_facts(raw, sources)
    out, pos, k = [], 0, 0
    for sp in lst:
        if not isinstance(sp, dict) or not isinstance(sp.get("after"), str) or not sp["after"]:
            continue
        at = raw.find(sp["after"], pos)
        if at < 0:
            continue
        end = at + len(sp["after"])
        picked = []
        for ix in (sp.get("sourceIndexes") if isinstance(sp.get("sourceIndexes"), list) else []):
            if isinstance(ix, int) and not isinstance(ix, bool) and ix >= 0 and sources and ix < len(sources) and sources[ix]:
                picked.append(sources[ix])
        card = source_card_html(picked, prefix + "-" + str(k + 1))
        out.append(linkify_facts(raw[pos:at], sources))
        out.append(linkify_facts(sp["after"], sources))
        if card:
            out.append(card)
        pos = end
        k += 1
    out.append(linkify_facts(raw[pos:], sources))
    return "".join(out)


def mark_quote(comment, quote):
    c, q = str(comment or ""), str(quote or "")
    if not q or q not in c:
        return esc(c)
    i = c.index(q)
    return esc(c[:i]) + '<span class="hl">' + esc(q) + '</span>' + esc(c[i + len(q):])


def editor_note_text(issue):
    note = str((issue or {}).get("editorNote") or "").strip()
    if note:
        return note
    merged = ""
    for q in (issue or {}).get("goldenQuotes") or []:
        q = str(q or "").strip()
        if q:
            merged += q + ("" if re.search(r"[。！？…]$", q) else "。")
    return merged


def icon_button(act):
    label, cls = next((b[1], b[2]) for b in BTNS if b[0] == act)
    return '<button type="button" class="sh-ico ' + cls + '" data-act="' + act + \
        '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + ICON[act] + '</button>'


def buttons_html(main_acts):
    out = [icon_button(a) for a in main_acts]
    rest = [b[0] for b in BTNS if b[0] not in main_acts]
    out.append('<span class="sh-more-wrap">' +
               '<button type="button" class="sh-ico sh-more" data-act="more" title="其他分享方式" aria-label="其他分享方式">' +
               ICON["more"] + '</button><span class="sh-more-menu">')
    out.extend(icon_button(a) for a in rest)
    out.append('</span></span>')
    return "".join(out)


def share_bar(data):
    return '<div class="share-row" data-share="' + js_param(data) + '">' + \
        '<button type="button" class="sh-heart" data-like-date="' + esc(data.get("date", "")) + \
        '" aria-pressed="false" title="喜欢这期" aria-label="喜欢这期">' + HEART_SVG + \
        '<span class="sh-heart-n"></span></button>' + buttons_html(FULL_MAIN_ACTS) + '</div>'


def share_mini_bar(data):
    return '<span class="share-row share-mini" data-share="' + js_param(data) + '">' + \
        buttons_html(MINI_MAIN_ACTS) + '</span>'


def render_sources(sources, share_mini=""):
    if (not sources) and not share_mini:
        return ""
    inner = ""
    if sources:
        parts = []
        for s in sources:
            if isinstance(s, dict):
                label = esc(s.get("name") or s.get("title") or s.get("url") or "来源")
                u = safe_url(s["url"]) if s.get("url") else None
                parts.append(('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="阅读原文：' +
                              label + '">' + label + '</a>') if u else ('<span>' + label + '</span>'))
            else:
                u = source_url(s)
                text = esc(s)
                parts.append(('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="查看来源：' +
                              text + '">' + text + '</a>') if u else ('<span>' + text + '</span>'))
        inner = '<span class="sources-text"><b>来源</b> ' + " · ".join(parts) + '</span>'
    if share_mini:
        inner += share_mini
    return '<div class="sources sources-row">' + inner + '</div>'


def render_comment_list(lst):
    if not lst:
        return '<p class="comment-empty">还没有留言，来说两句。</p>'
    out = ['<ul class="comment-list">']
    for c in reversed(lst):
        out.append('<li><div class="c-head"><span class="c-name">' + esc(c.get("name") or "匿名读者") +
                   '</span><time>' + esc(c.get("time") or "") + '</time></div><div class="c-text">' +
                   esc(c.get("text")) + '</div></li>')
    out.append('</ul>')
    return "".join(out)


def issue_title(date, entry):
    if entry:
        if entry.get("subtitle"):
            return entry["subtitle"]
        if entry.get("title"):
            t = re.sub(r"每日枣报\s*·\s*\d{4}-\d{2}-\d{2}", "", str(entry["title"])).strip()
            if t:
                return t
        if entry.get("summary"):
            return str(entry["summary"]).split("。")[0].split("！")[0].split("？")[0]
    return "每日枣报 · " + str(date)


def render_issue(issue, index, date, views=0, comments=None):
    dates = [x.get("date") if isinstance(x, dict) else x for x in (index or [])]
    i = dates.index(date) if date in dates else -1
    newer = dates[i - 1] if i >= 0 and i > 0 else None
    older = dates[i + 1] if i >= 0 and i + 1 < len(dates) else None
    main_title = issue.get("subtitle") or issue.get("title") or ("每日枣报 · " + date)

    out = ['<article class="issue" data-read-date="' + esc(date) + '" data-prerender-date="' + esc(date) + '">']
    out.append('<div class="issue-head">')
    out.append('<div class="issue-kicker">每 日 枣 报</div>')
    out.append('<h1 class="issue-title">' + esc(main_title) + '</h1>')
    out.append('<div class="issue-meta">')
    out.append('<span class="issue-date">' + esc(fmt_date(date)) + '</span>')
    if issue.get("issueNo"):
        out.append('<span class="issue-no">第 ' + esc(issue["issueNo"]) + ' 期</span>')
    out.append('<span class="issue-views">阅读 <b>' + str(views or 0) + '</b> 次</span>')
    out.append('</div><div class="issue-nav">')
    if newer:
        out.append('<a href="#/' + newer + '">← 更新一期</a>')
    out.append('<button type="button" class="nav-jump" data-jump="past">往期 ↓</button>')
    out.append('<a href="/#/tags">标签网</a><a href="#/archive">全部归档</a>')
    if older:
        out.append('<a href="#/' + older + '">更早一期 →</a>')
    out.append('</div>')
    if index and date != (index[0].get("date") if isinstance(index[0], dict) else index[0]):
        out.append('<div class="past-notice" style="margin:10px 0 0;font-size:13px;">' +
                   '<a href="#/latest" style="display:inline-block;padding:6px 12px;border:1px solid currentColor;border-radius:999px;">' +
                   '你正在阅读往期 · 回到最新一期 →</a></div>')
    out.append('</div>')

    if issue.get("lead"):
        out.append('<div class="manifesto-quote lead-block">' + esc(issue["lead"]) + '</div>')

    items = issue.get("items") or []
    for n, it in enumerate(items):
        is_last = n == len(items) - 1
        with_spans = has_source_spans(it)
        out.append('<section class="item' + (' item-light' if is_last else '') + '">')
        out.append('<div class="item-head"><span class="item-no">' + pad(n + 1) + '</span>')
        out.append('<h2 class="item-title">' + esc(it.get("title")) + '</h2></div>')
        if it.get("tags"):
            out.append('<div class="item-meta">')
            for t in it["tags"]:
                out.append('<a class="tag" href="#/tag/' + quote(str(t), safe="!~*'()-_.~") +
                           '" title="查看「' + esc(t) + '」跨期聚合">' + esc(t) + '</a>')
            out.append('</div>')
        out.append('<div class="item-body">')
        if it.get("facts"):
            out.append('<p class="facts">' + render_facts_with_sources(
                it["facts"], it.get("sources"), it.get("sourceSpans"), "n-" + str(n + 1)) + '</p>')
        if it.get("comment"):
            out.append('<div class="comment"><span class="comment-label">' +
                       ('轻松收尾' if is_last else '枣 评 · 吐槽') + '</span>')
            out.append('<div class="comment-text">' + mark_quote(it["comment"], it.get("quote")) + '</div></div>')
        item_share = share_mini_bar({
            "kind": "item", "date": date, "no": n + 1,
            "title": it.get("title") or "", "quote": it.get("quote") or ""
        })
        item_share += ('<button type="button" class="poster-btn" data-poster-item="' + str(n + 1) +
                       '" data-poster-date="' + esc(date) +
                       '" title="生成单条新闻分享长图" aria-label="生成分享图">' + POSTER_BTN_SVG +
                       '<span>分享图</span></button>')
        out.append(render_sources([] if with_spans else it.get("sources"), item_share))
        out.append('</div></section>')

    edu = issue.get("education")
    if edu and ((edu.get("items") and len(edu["items"])) or edu.get("analysis")):
        out.append('<section class="education">')
        out.append('<h2>' + esc(edu.get("title") or "教育观察 · 中外要闻") + '</h2>')
        edu_items = edu.get("items") or []
        for i2, it in enumerate(edu_items):
            with_spans = has_source_spans(it)
            out.append('<div class="edu-item">')
            out.append('<div class="edu-head"><span class="edu-region">' + esc(it.get("region") or "资讯") +
                       '</span><span class="edu-title">' + esc(it.get("title") or it.get("headline") or "") +
                       '</span></div>')
            if it.get("tags"):
                out.append('<div class="item-meta">')
                for t in it["tags"]:
                    out.append('<a class="tag" href="#/tag/' + quote(str(t), safe="!~*'()-_.~") +
                               '" title="查看「' + esc(t) + '」跨期聚合">' + esc(t) + '</a>')
                out.append('</div>')
            if it.get("facts"):
                out.append('<p class="edu-facts">' + render_facts_with_sources(
                    it["facts"], it.get("sources"), it.get("sourceSpans"), "e-" + str(i2 + 1)) + '</p>')
            if it.get("comment"):
                out.append('<div class="comment"><span class="comment-label">枣 评</span>')
                out.append('<div class="comment-text">' + mark_quote(it["comment"], it.get("quote")) + '</div></div>')
            out.append(render_sources([] if with_spans else it.get("sources")))
            out.append('</div>')
        new_edu = any(bool(it.get("comment")) for it in edu_items)
        if edu.get("analysis") and not new_edu:
            out.append('<div class="edu-analysis"><span class="comment-label">汇 总 点 评</span>')
            out.append('<div class="comment-text">' + esc(edu["analysis"]) + '</div>')
            if edu.get("quote"):
                out.append('<div class="quote">' + esc(edu["quote"]) + '</div>')
            out.append('</div>')
        out.append('</section>')

    editor_note = editor_note_text(issue)
    if editor_note:
        out.append('<section class="editor-note">')
        out.append('<div class="issue-kicker" style="margin:30px 0 12px;">总 编 辑 时 间</div>')
        out.append('<div class="manifesto-quote">' + esc(editor_note) + '</div></section>')

    if True:  # window.ZaoShare 由 index.html 同步加载
        out.append('<section class="issue-share">')
        out.append(share_bar({"kind": "issue", "date": date, "title": main_title,
                              "quote": (issue.get("goldenQuotes") or [""])[0] if issue.get("goldenQuotes") else ""}))
        out.append('</section>')

    out.append('<section class="past-issues" id="past-issues"><h2>往期</h2><ul class="past-list">')
    out.append('<li class="manifesto-entry"><a href="/manifesto">' +
               '<span class="a-title">重逢二十年前的那份美好</span>' +
               '<span class="a-date">创刊词</span></a></li>')
    past = []
    for x in (index or []):
        d = x.get("date") if isinstance(x, dict) else x
        if d and d < date:
            past.append((d, x))
        if len(past) >= 4:
            break
    for d, entry in past:
        out.append('<li><a href="#/' + esc(d) + '">')
        out.append('<span class="a-title">' + esc(issue_title(d, entry)) + '</span>')
        out.append('<span class="a-views" data-date="' + esc(d) + '"></span>')
        out.append('<span class="a-date">' + esc(d) + '</span></a></li>')
    out.append('</ul></section>')

    out.append('<section class="comments" id="comments"><h2>留言</h2>')
    out.append('<p class="comments-tip">留言保存在云端，所有设备都能看到。想说点什么，就写在这儿。</p>')
    out.append('<form class="comment-form" data-date="' + esc(date) + '">')
    out.append('<input type="text" name="name" maxlength="20" placeholder="你的称呼（选填，默认匿名读者）">')
    out.append('<textarea name="text" maxlength="500" placeholder="说点什么…" required></textarea>')
    out.append('<button type="submit">发表留言</button></form>')
    out.append('<div class="comment-list-wrap">' + render_comment_list(comments or []) + '</div></section>')
    out.append('</article>')
    return "".join(out)


def main(argv):
    if len(argv) < 3:
        print("[WARN] prerender: 用法 prerender.py <posts/D.json> <index.html> [posts/index.json]", file=sys.stderr)
        return 2
    issue_path, index_html_path = argv[1], argv[2]
    try:
        issue = json.load(open(issue_path, encoding="utf-8"))
        html_text = open(index_html_path, encoding="utf-8").read()
        manifest_path = argv[3] if len(argv) > 3 else os.path.join(os.path.dirname(issue_path), "index.json")
        index = []
        if os.path.isfile(manifest_path):
            m = json.load(open(manifest_path, encoding="utf-8"))
            index = m.get("issues") if isinstance(m, dict) and isinstance(m.get("issues"), list) else []
        date = str(issue.get("date") or "")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            raise ValueError("issue.date 非法: " + date)
        if not issue.get("items"):
            raise ValueError("issue.items 为空")
        if html_text.count(START) != 1 or html_text.count(END) != 1:
            raise ValueError("PRERENDER 标记缺失或不唯一")
        s = html_text.index(START) + len(START)
        e = html_text.index(END)
        if e < s:
            raise ValueError("PRERENDER_END 位于 START 之前")
        article = render_issue(issue, index, date, 0, [])
        new_html = html_text[:s] + "\n" + article + "\n" + html_text[e:]
        open(index_html_path, "w", encoding="utf-8").write(new_html)
        print("prerender ok: date=%s html=%dB article=%dB" % (date, len(new_html.encode("utf-8")), len(article.encode("utf-8"))))
        return 0
    except Exception as exc:
        print("[WARN] prerender 失败（不阻断出报）: %s" % exc, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
