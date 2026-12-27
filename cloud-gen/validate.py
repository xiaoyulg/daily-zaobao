#!/usr/bin/env python3
"""每日枣报生成结果校验闸门（V4.5/V4.6/V4.7 机械可判定项，纯标准库，无第三方依赖）。

用法：
  python3 cloud-gen/validate.py posts/2026-12-19.json

退出码：0=全部通过；1=存在一票否决项（逐条打印，不发布）。
设计原则：只做机械可判定的硬门槛，不替主编做文字质量判断。
"""
import json
import re
import sys
import datetime

BAN_WORDS = [
    "本次新增", "上一期", "本期", "重报", "账本", "事实节点", "质检",
    "rule", "prompt", "作为主编", "写给读者",
]
# V4.4 明令 0 命中的套路短语
CLICHE = [
    "值得记住", "更值得记", "真正值得", "同一件事", "有意思的是",
    "真正值得注意的是", "从来不是", "的其实是", "这条新闻", "记一笔",
    "热度不高", "三个月后回看",
]
ALLOWED_TOP = {"date", "issueNo", "subtitle", "lead", "items", "education", "editorNote"}
ALLOWED_ITEM = {"title", "tags", "facts", "comment", "quote", "sources", "sourceSpans"}
TAG_CLOSE = ["收尾"]
# V4.7：AI 模板化对称对偶句式（整期 10 条 comment 合计上限 2 次）
DUAL_PATTERNS = [re.compile(r"不在.{1,15}[而在]"), re.compile(r"不是.{1,15}而是")]


def check(path):
    errs = []
    try:
        raw = open(path, encoding="utf-8").read()
    except FileNotFoundError:
        return ["文件不存在：%s" % path]
    # 禁止代码围栏
    if raw.strip().startswith("```"):
        errs.append("输出含代码围栏，只接受裸 JSON")
        return errs
    try:
        d = json.loads(raw)
    except json.JSONDecodeError as ex:
        return ["JSON 解析失败：%s" % ex]

    # 顶层字段
    extra = set(d) - ALLOWED_TOP
    if extra:
        errs.append("顶层出现未知字段：%s" % ", ".join(sorted(extra)))
    for k in ("date", "issueNo", "subtitle", "lead", "items", "editorNote"):
        if k not in d:
            errs.append("顶层缺字段：%s" % k)

    date = d.get("date", "")
    try:
        datetime.date.fromisoformat(date)
    except Exception:
        errs.append("date 非 YYYY-MM-DD：%r" % date)

    # issueNo = 与 2026-11-22 的自然日差 + 1，三位补零
    if date and re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        try:
            days = (datetime.date.fromisoformat(date) - datetime.date(2026, 11, 22)).days
            expect = "%03d" % (days + 1)
            if d.get("issueNo") != expect:
                errs.append("issueNo 应为 %s，实为 %r" % (expect, d.get("issueNo")))
        except Exception:
            pass

    # subtitle ≤24 字、单一主句、禁并列
    sub = d.get("subtitle", "")
    if len(sub) > 24:
        errs.append("subtitle %d 字 > 24：%s" % (len(sub), sub))
    if re.search(r"[；;、]", sub):
        errs.append("subtitle 含分号/顿号并列：%s" % sub)

    lead = d.get("lead", "")
    if not (20 <= len(lead) <= 50):
        errs.append("lead 需 20–50 字，实为 %d 字" % len(lead))

    items = d.get("items", [])
    if not isinstance(items, list) or len(items) != 10:
        errs.append("items 必须恰好 10 条，实为 %s" % (len(items) if isinstance(items, list) else type(items)))

    seen_titles = set()
    closes = 0
    foreign = 0
    outlets = set()
    url_owner = {}  # V4.6：同一 URL 不得跨条复用为不同事实的来源
    dual_hits = []  # V4.7：对偶句命中
    quote_ends = []  # V4.7：高亮金句末尾字符
    for i, it in enumerate(items):
        if not isinstance(it, dict):
            errs.append("items[%d] 非对象" % i)
            continue
        tag = "items[%d]" % i
        extra = set(it) - ALLOWED_ITEM
        if extra:
            errs.append("%s 未知字段：%s" % (tag, ", ".join(sorted(extra))))
        for k in ("title", "tags", "facts", "comment", "quote", "sources", "sourceSpans"):
            if k not in it:
                errs.append("%s 缺字段 %s" % (tag, k))

        title = it.get("title", "")
        if not (20 <= len(title) <= 35):
            errs.append("%s title 需 20–35 字，实为 %d：%s" % (tag, len(title), title))
        if title in seen_titles:
            errs.append("%s 标题重复：%s" % (tag, title))
        seen_titles.add(title)

        tags = it.get("tags", [])
        if not isinstance(tags, list) or not tags:
            errs.append("%s tags 为空" % tag)
        else:
            if any(t in TAG_CLOSE for t in tags):
                closes += 1
        if "国际" in tags:
            foreign += 1

        for field in ("facts", "comment", "quote"):
            text = it.get(field, "")
            for w in BAN_WORDS:
                if w in text:
                    errs.append("%s %s 含元话语/禁用词「%s」" % (tag, field, w))
            for c in CLICHE:
                if c in text:
                    errs.append("%s %s 含套路短语「%s」" % (tag, field, c))

        comment = it.get("comment", "")
        if len(comment) > 260:
            errs.append("%s comment %d 字 > 260（V4.4 一票否决）" % (tag, len(comment)))
        for pat in DUAL_PATTERNS:
            for m in pat.finditer(comment):
                dual_hits.append("%s「%s」" % (tag, m.group(0)))
        quote = it.get("quote", "")
        if quote and quote not in comment:
            errs.append("%s quote 非 comment 逐字子串" % tag)
        if quote:
            quote_ends.append((tag, quote[-1], quote.endswith("。")))

        # sourceSpans 硬校验
        facts = it.get("facts", "")
        spans = it.get("sourceSpans", [])
        sources = it.get("sources", [])
        if not isinstance(spans, list) or not spans:
            errs.append("%s 缺 sourceSpans（V4.5 一票否决）" % tag)
        if not isinstance(sources, list) or not sources:
            errs.append("%s 缺 sources" % tag)
        used = set()
        for si, sp in enumerate(spans if isinstance(spans, list) else []):
            if not isinstance(sp, dict) or "after" not in sp or "sourceIndexes" not in sp:
                errs.append("%s sourceSpans[%d] 结构错" % (tag, si))
                continue
            after = sp.get("after", "")
            if facts.count(after) != 1:
                errs.append("%s sourceSpans[%d].after 在 facts 中不唯一（出现 %d 次）" %
                            (tag, si, facts.count(after)))
            for idx in sp.get("sourceIndexes", []):
                if not isinstance(idx, int) or not (0 <= idx < len(sources)):
                    errs.append("%s sourceSpans[%d] 下标 %r 越界" % (tag, si, idx))
                else:
                    used.add(idx)
        for idx in range(len(sources)):
            if idx not in used:
                errs.append("%s sources[%d] 未被任何 span 引用" % (tag, idx))
            src = sources[idx]
            if isinstance(src, dict):
                nm = src.get("name", "")
                if nm:
                    outlets.add(nm)
                u = (src.get("url") or "").strip()
                if u:
                    prev = url_owner.get(u)
                    if prev is not None and prev != tag:
                        errs.append("%s 来源 URL 跨条复用（%s）：%s" % (tag, prev, u))
                    else:
                        url_owner[u] = tag
                # 国际条目须有境外原文来源之一
                if "国际" in tags and re.search(r"路透|Reuters|AP|美联|FT|BBC|NYT|华尔街|日经|日本时报|CNA|联合早报|经济学人|彭博|Bloomberg", nm, re.I):
                    foreign_check = True
            elif isinstance(src, str):
                errs.append("%s sources[%d] 为字符串，新期次须 {name,url} 对象" % (tag, idx))

    # V4.7：AI 对偶句超标 / 高亮金句末尾标点不统一（拦截以便改稿重试）
    if len(dual_hits) > 2:
        errs.append("AI 对偶句超标：整期 comment 命中 %d 次（上限 2）：%s" %
                    (len(dual_hits), "；".join(dual_hits[:5])))
    if len(set(flag for _, _, flag in quote_ends)) > 1:
        errs.append("高亮金句末尾标点不统一（须统一保留句号或统一不加）：%s" %
                    "、".join("%s「%s」" % (t, ch) for t, ch, _ in quote_ends))

    if closes < 1:
        errs.append("缺少「收尾」标签的第 10 条")
    if foreign < 1:
        errs.append("国际条目不足 1 条")
    if len(outlets) < 3:
        errs.append("全期不同来源媒体 < 3 家（实为 %d）" % len(outlets))

    # education（V4.5：条件触发，若存在则按正文模式）
    edu = d.get("education")
    if edu is not None:
        if not isinstance(edu, dict):
            errs.append("education 非对象")
        else:
            if "analysis" in edu:
                errs.append("education 含 analysis（V4.5 新期次禁止）")
            eitems = edu.get("items", [])
            if not (1 <= len(eitems) <= 3):
                errs.append("education.items 需 1–3 条，实为 %d" % len(eitems))
            for i, it in enumerate(eitems):
                for k in ("title", "tags", "facts", "comment", "quote", "sources", "sourceSpans"):
                    if k not in it:
                        errs.append("education.items[%d] 缺字段 %s（V4.5 按正文模式）" % (i, k))

    note = d.get("editorNote", "")
    if not note or len(note) < 20:
        errs.append("editorNote 缺失或过短")

    return errs


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("用法: python3 validate.py <posts/YYYY-MM-DD.json>")
        sys.exit(2)
    errors = check(sys.argv[1])
    if errors:
        print("校验未通过（%d 项）：" % len(errors))
        for e in errors:
            print(" - " + e)
        sys.exit(1)
    print("校验通过：%s" % sys.argv[1])
