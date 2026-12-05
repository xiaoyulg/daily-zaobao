#!/usr/bin/env python3
"""把一期枣报 JSON 渲染成邮件 HTML / 纯文本。"""
import html
import sys


def e(s):
    return html.escape(str(s), quote=False)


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
        a('<div style="border-top:1px solid #e6dccd;padding-top:20px;margin-bottom:26px;">')
        a('<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#9c2b25;margin-bottom:14px;">教 育 观 察</div>')
        if edu.get("title"):
            a('<div style="font-size:18px;font-weight:bold;line-height:1.5;margin-bottom:14px;">' + e(edu["title"]) + '</div>')
        for item in edu.get("items", []):
            a('<div style="margin-bottom:14px;padding-left:12px;border-left:2px solid #d9b48f;">')
            a('<div style="font-size:14px;font-weight:bold;line-height:1.6;">[' + e(item.get("region", "")) + '] ' + e(item.get("headline", "")) + '</div>')
            a('<div style="font-size:14px;line-height:1.85;margin-top:6px;color:#4a4038;">' + e(item.get("facts", "")) + '</div>')
            srcs = " · ".join(e(s.get("name", "")) for s in item.get("sources", []) if s.get("name"))
            if srcs:
                a('<div style="font-size:12px;color:#9a8b7b;margin-top:5px;">来源：' + srcs + '</div>')
            a('</div>')
        if edu.get("analysis"):
            a('<p style="font-size:15px;line-height:1.9;margin:16px 0 8px;"><span style="color:#9c2b25;font-weight:bold;">教育观察 · </span>' + e(edu["analysis"]) + '</p>')
        if edu.get("quote"):
            a('<div style="font-size:15px;line-height:1.8;color:#9c2b25;font-weight:bold;margin:8px 0 0;">「' + e(edu["quote"]) + '」</div>')
        a('</div>')

    a('<div style="border-top:1px solid #e6dccd;padding-top:20px;">')
    a('<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#9c2b25;margin-bottom:18px;">今 日 十 条</div>')
    for i, item in enumerate(d.get("items", []), 1):
        a('<div style="margin-bottom:26px;">')
        a('<div style="font-size:18px;font-weight:bold;line-height:1.55;color:#2a2520;border-left:4px solid #9c2b25;padding-left:12px;">' + str(i) + '. ' + e(item.get("title", "")) + '</div>')
        if item.get("facts"):
            a('<p style="font-size:14px;line-height:1.9;margin:10px 0 8px;color:#4a4038;"><span style="color:#9c2b25;font-weight:bold;">事实｜</span>' + e(item["facts"]) + '</p>')
        if item.get("comment"):
            a('<p style="font-size:14px;line-height:1.9;margin:10px 0 8px;background:#f9ece9;'
              'padding:10px 12px;border-radius:4px;"><span style="color:#9c2b25;font-weight:bold;">枣评｜</span>'
              + mark_quote(item["comment"], item.get("quote", "")) + '</p>')
        srcs = " · ".join(e(s.get("name", "")) for s in item.get("sources", []) if s.get("name"))
        if srcs:
            a('<div style="font-size:12px;color:#9a8b7b;line-height:1.7;">来源：' + srcs + '</div>')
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
        lines.append("【教育观察】")
        if edu.get("title"):
            lines.append(str(edu["title"]))
        for item in edu.get("items", []):
            lines.append("[" + str(item.get("region", "")) + "] " + str(item.get("headline", "")))
            if item.get("facts"):
                lines.append("  " + str(item["facts"]))
        if edu.get("analysis"):
            lines.append("")
            lines.append(str(edu["analysis"]))
        if edu.get("quote"):
            lines.append("「" + str(edu["quote"]) + "」")
        lines.append("")

    lines.append("【今日十条】")
    for i, item in enumerate(d.get("items", []), 1):
        lines.append("")
        lines.append(str(i) + ". " + str(item.get("title", "")))
        if item.get("facts"):
            lines.append("事实｜" + str(item["facts"]))
        if item.get("comment"):
            lines.append("枣评｜" + str(item["comment"]))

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
