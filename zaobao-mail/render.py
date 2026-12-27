#!/usr/bin/env python3
"""把一期枣报 JSON 渲染成邮件 HTML / 纯文本。"""
import html
import re
import sys


def safe_url(u):
    s = str(u or '').strip()
    return s if re.match(r'^https?://', s, re.I) else ''


def e(s):
    # quote=True：属性值中的引号也转义，防止 href/title 属性逃逸
    return html.escape(str(s), quote=True)


def mark_quote(text, quote):
    """在枣评正文里给金句加浅枣红底纹；不加引号、不加标签，找不到就原样返回。"""
    ce = e(text)
    qe = e(quote)
    if qe and qe in ce:
        return ce.replace(qe,
            '<span style="background:#ecc7c0;color:#7d1f1a;font-weight:bold;'
            'padding:0 2px;border-radius:2px;">' + qe + '</span>', 1)
    return ce


def editor_note(d):
    """结尾总评正文：优先 editorNote；旧期次没有该字段时，把金句并成一段，不再编号。"""
    note = str(d.get("editorNote") or "").strip()
    if note:
        return note
    qs = [str(q).strip() for q in (d.get("goldenQuotes") or []) if str(q).strip()]
    return "".join(q if q[-1] in "。！？…" else q + "。" for q in qs)


def has_spans(item):
    spans = item.get("sourceSpans") if isinstance(item, dict) else None
    return isinstance(spans, list) and bool(spans)


def picked_sources(item, span):
    """按 sourceIndexes 取该事实段的来源，跳过越界与空条目。"""
    sources = item.get("sources") or []
    out = []
    for ix in (span.get("sourceIndexes") or []):
        if isinstance(ix, int) and not isinstance(ix, bool) and 0 <= ix < len(sources):
            s = sources[ix]
            if s:
                out.append(s)
    return out


def source_name(s):
    if isinstance(s, dict):
        return str(s.get("name") or s.get("title") or s.get("url") or "").strip()
    return str(s).strip()


def source_url(s):
    if isinstance(s, dict):
        return safe_url(s.get("url"))
    return ""


def inline_source_html(item, span, seq):
    srcs = picked_sources(item, span)
    if not srcs:
        return ''
    names = [source_name(s) for s in srcs if source_name(s)]
    if not names:
        return ''
    title = '该段信息源 · ' + str(len(names)) + ' 家：' + '、'.join(names)
    label = '源<sup>' + str(len(names)) + '</sup>'
    style = ('color:#9c2b25;border-bottom:1px dashed #9c2b25;'
             'font-size:12px;text-decoration:none;padding:0 1px;')
    for s in srcs:
        url = source_url(s)
        if url:
            return ('<a href="' + e(url) + '" title="' + e(title) +
                    '" style="' + style + '">' + label + '</a>')
    return '<span title="' + e(title) + '" style="' + style + '">' + label + '</span>'


def render_facts_html(item):
    """有 sourceSpans 时，在事实段末尾插入就地来源锚点；旧期次原样输出。"""
    raw = str(item.get("facts") or "")
    if not raw:
        return ''
    spans = item.get("sourceSpans") or []
    if not isinstance(spans, list) or not spans:
        return e(raw)
    out = []
    pos = 0
    seq = 0
    for span in spans:
        if not isinstance(span, dict):
            continue
        after = str(span.get("after") or "")
        if not after:
            continue
        at = raw.find(after, pos)
        if at < 0:
            continue
        end = at + len(after)
        out.append(e(raw[pos:end]))
        seq += 1
        anchor = inline_source_html(item, span, seq)
        if anchor:
            out.append(anchor)
        pos = end
    out.append(e(raw[pos:]))
    return "".join(out)


def inline_source_text(item, span):
    srcs = picked_sources(item, span)
    names = [source_name(s) for s in srcs if source_name(s)]
    return '〔源：' + '、'.join(names) + '〕' if names else ''


def render_facts_text(item):
    raw = str(item.get("facts") or "")
    if not raw:
        return ''
    spans = item.get("sourceSpans") or []
    if not isinstance(spans, list) or not spans:
        return raw
    out = []
    pos = 0
    for span in spans:
        if not isinstance(span, dict):
            continue
        after = str(span.get("after") or "")
        if not after:
            continue
        at = raw.find(after, pos)
        if at < 0:
            continue
        end = at + len(after)
        out.append(raw[pos:end])
        out.append(inline_source_text(item, span))
        pos = end
    out.append(raw[pos:])
    return "".join(out)


def source_line_html(item):
    """新期次已有就地来源，不再在条目底部堆来源；旧期次保留原行。"""
    if has_spans(item):
        return ''
    srcs = " · ".join(e(source_name(s)) for s in (item.get("sources") or []) if source_name(s))
    if not srcs:
        return ''
    return '<div style="font-size:12px;color:#9a8b7b;line-height:1.7;">来源：' + srcs + '</div>'


def source_line_text(item):
    if has_spans(item):
        return ''
    srcs = ' · '.join(source_name(s) for s in (item.get("sources") or []) if source_name(s))
    return '来源：' + srcs if srcs else ''


def build_html(d):
    parts = []
    a = parts.append
    date = d.get("date", "")
    no = d.get("issueNo", "")

    a('<div style="background:#faf7f2;padding:22px 10px;font-family:Georgia,\'Songti SC\',\'SimSun\',serif;color:#2a2520;">')
    a('<div style="max-width:680px;margin:0 auto;background:#fffdf9;border:1px solid #e6dccd;border-radius:4px;padding:28px 30px;">')
    a('<div style="border-bottom:3px solid #9c2b25;padding-bottom:14px;margin-bottom:22px;">')
    a('<div style="font-size:15px;font-weight:bold;letter-spacing:2px;color:#9c2b25;">枣 ZAOBAO DAILY · 每日枣报</div>')
    a('<div style="font-size:13px;color:#8a7c6d;margin-top:6px;">' + e(date) + (' · 第' + e(no) + '期' if no else '') + '</div>')
    a('</div>')
    a('<h1 style="font-size:27px;line-height:1.45;color:#9c2b25;margin:0 0 16px;">' + e(d.get("subtitle", "")) + '</h1>')
    a('<p style="font-size:16px;line-height:1.9;margin:0 0 26px;color:#4a4038;">' + e(d.get("lead", "")) + '</p>')

    edu = d.get("education")
    if edu:
        edu_items = edu.get("items", []) or []
        edu_new = any(isinstance(it, dict) and it.get("comment") for it in edu_items)
        a('<div style="border-top:1px solid #e6dccd;padding-top:20px;margin-bottom:26px;">')
        a('<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#9c2b25;margin-bottom:14px;">教 育 观 察</div>')
        if edu.get("title"):
            a('<div style="font-size:18px;font-weight:bold;line-height:1.5;margin-bottom:14px;">' + e(edu["title"]) + '</div>')
        for item in edu_items:
            if not isinstance(item, dict):
                continue
            a('<div style="margin-bottom:14px;padding-left:12px;border-left:2px solid #d9b48f;">')
            head = str(item.get("title") or "").strip()
            if head:
                a('<div style="font-size:14px;font-weight:bold;line-height:1.6;">' + e(head) + '</div>')
            else:
                a('<div style="font-size:14px;font-weight:bold;line-height:1.6;">[' + e(item.get("region", "")) + '] ' + e(item.get("headline", "")) + '</div>')
            if item.get("facts"):
                a('<div style="font-size:14px;line-height:1.85;margin-top:6px;color:#4a4038;">' + render_facts_html(item) + '</div>')
            if item.get("comment"):
                a('<p style="font-size:14px;line-height:1.9;margin:10px 0 8px;background:#f9ece9;'
                  'padding:10px 12px;border-radius:4px;"><span style="color:#9c2b25;font-weight:bold;">枣评｜</span>'
                  + mark_quote(item["comment"], item.get("quote", "")) + '</p>')
            src_line = source_line_html(item)
            if src_line:
                a(src_line)
            a('</div>')
        if edu.get("analysis") and not edu_new:
            a('<p style="font-size:15px;line-height:1.9;margin:16px 0 8px;"><span style="color:#9c2b25;font-weight:bold;">教育观察 · </span>' + e(edu["analysis"]) + '</p>')
        if edu.get("quote") and not edu_new:
            a('<div style="font-size:15px;line-height:1.8;color:#9c2b25;font-weight:bold;margin:8px 0 0;">「' + e(edu["quote"]) + '」</div>')
        a('</div>')

    a('<div style="border-top:1px solid #e6dccd;padding-top:20px;">')
    a('<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#9c2b25;margin-bottom:18px;">今 日 十 条</div>')
    for i, item in enumerate(d.get("items", []), 1):
        if not isinstance(item, dict):
            continue
        a('<div style="margin-bottom:26px;">')
        a('<div style="font-size:18px;font-weight:bold;line-height:1.55;color:#2a2520;border-left:4px solid #9c2b25;padding-left:12px;">' + str(i) + '. ' + e(item.get("title", "")) + '</div>')
        if item.get("facts"):
            a('<p style="font-size:14px;line-height:1.9;margin:10px 0 8px;color:#4a4038;"><span style="color:#9c2b25;font-weight:bold;">事实｜</span>' + render_facts_html(item) + '</p>')
        if item.get("comment"):
            a('<p style="font-size:14px;line-height:1.9;margin:10px 0 8px;background:#f9ece9;'
              'padding:10px 12px;border-radius:4px;"><span style="color:#9c2b25;font-weight:bold;">枣评｜</span>'
              + mark_quote(item["comment"], item.get("quote", "")) + '</p>')
        src_line = source_line_html(item)
        if src_line:
            a(src_line)
        a('</div>')
    a('</div>')

    note = editor_note(d)
    if note:
        a('<div style="background:#f5ede1;border:1px solid #e6dccd;border-radius:3px;padding:18px 20px;margin-top:26px;">')
        a('<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#9c2b25;margin-bottom:12px;">总 编 辑 时 间</div>')
        a('<p style="font-size:14.5px;line-height:1.95;color:#5b3a30;margin:0;text-align:justify;">' + e(note) + '</p>')
        a('</div>')

    a('<div style="border-top:1px solid #e6dccd;margin-top:26px;padding-top:16px;font-size:12px;line-height:1.9;color:#8a7c6d;">')
    a('<div>在线阅读：<a href="https://zaobao.sdgzu.edu.kg/#/' + e(date) + '" style="color:#9c2b25;text-decoration:none;">https://zaobao.sdgzu.edu.kg/#/' + e(date) + '</a></div>')
    a('<div>本邮件由每日枣报订阅投递，如需退订请访问网站首页订阅入口</div>')
    a('</div>')
    a('</div></div>')
    return "\n".join(parts)


def build_text(d):
    """纯文本版，供不支持 HTML 的客户端与反垃圾评分使用。"""
    lines = []
    date = d.get("date", "")
    no = d.get("issueNo", "")
    lines.append("枣 ZAOBAO DAILY · 每日枣报")
    lines.append(str(date) + (" · 第" + str(no) + "期" if no else ""))
    lines.append("")
    if d.get("subtitle"):
        lines.append(str(d["subtitle"]))
        lines.append("")
    if d.get("lead"):
        lines.append(str(d["lead"]))
        lines.append("")

    edu = d.get("education")
    if edu:
        edu_items = edu.get("items", []) or []
        edu_new = any(isinstance(it, dict) and it.get("comment") for it in edu_items)
        lines.append("【教育观察】")
        if edu.get("title"):
            lines.append(str(edu["title"]))
        for item in edu_items:
            if not isinstance(item, dict):
                continue
            head = str(item.get("title") or "").strip()
            if head:
                lines.append(head)
            else:
                lines.append("[" + str(item.get("region", "")) + "] " + str(item.get("headline", "")))
            if item.get("facts"):
                lines.append("  " + render_facts_text(item))
            if item.get("comment"):
                lines.append("枣评｜" + str(item["comment"]))
            src_line = source_line_text(item)
            if src_line:
                lines.append("  " + src_line)
        if edu.get("analysis") and not edu_new:
            lines.append("")
            lines.append(str(edu["analysis"]))
        if edu.get("quote") and not edu_new:
            lines.append("「" + str(edu["quote"]) + "」")
        lines.append("")

    lines.append("【今日十条】")
    for i, item in enumerate(d.get("items", []), 1):
        if not isinstance(item, dict):
            continue
        lines.append("")
        lines.append(str(i) + ". " + str(item.get("title", "")))
        if item.get("facts"):
            lines.append("事实｜" + render_facts_text(item))
        if item.get("comment"):
            lines.append("枣评｜" + str(item["comment"]))
        src_line = source_line_text(item)
        if src_line:
            lines.append(src_line)

    note = editor_note(d)
    if note:
        lines.append("")
        lines.append("【总编辑时间】")
        lines.append(note)

    lines.append("")
    lines.append("在线阅读：https://zaobao.sdgzu.edu.kg/#/" + str(date))
    lines.append("本邮件由每日枣报订阅投递，如需退订请访问网站首页订阅入口")
    return "\n".join(lines)


if __name__ == "__main__":
    import json
    src, out = sys.argv[1], sys.argv[2]
    with open(src, encoding="utf-8") as f:
        data = json.load(f)
    with open(out, "w", encoding="utf-8") as f:
        f.write(build_html(data))
    print(out)
