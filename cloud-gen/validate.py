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
from urllib.parse import urlparse

BAN_WORDS = [
    "本次新增", "上一期", "本期", "重报", "账本", "事实节点", "质检",
    "rule", "prompt", "作为主编", "写给读者",
]
# 明令 0 命中的套路短语
CLICHE = [
    "值得记住", "更值得记", "真正值得", "同一件事", "有意思的是",
    "真正值得注意的是", "从来不是", "的其实是", "这条新闻", "记一笔",
    "热度不高", "三个月后回看",
]
ALLOWED_TOP = {"date", "issueNo", "subtitle", "lead", "items", "education", "editorNote"}
ALLOWED_ITEM = {"title", "tags", "facts", "comment", "quote", "sources", "sourceSpans"}
TAG_CLOSE = ["收尾"]
# AI 模板化对称对偶句式（整期 comment 合计上限 2 次）
DUAL_PATTERNS = [
    re.compile(r"不在.{1,15}[而在]"),
    re.compile(r"不是.{1,15}而是"),
    re.compile(r"与其说.{1,20}不如说"),
    re.compile(r"表面上.{1,20}实际上"),
    re.compile(r"看似.{1,20}实则"),
]
# 境外原文主流媒体识别（国际标签条目须至少命中一家；对齐规则 §2.1 C 级与 §2.2）
FOREIGN_SOURCE_RE = re.compile(
    r"路透|Reuters|美联|(?<![A-Za-z])AP(?![A-Za-z])|彭博|Bloomberg|"
    r"金融时报|(?<![A-Za-z])FT(?![A-Za-z])|BBC|纽约时报|(?<![A-Za-z])NYT(?![A-Za-z])|"
    r"华尔街|WSJ|日经|日本时报|共同社|Kyodo|法新社|AFP|韩联社|Yonhap|"
    r"德国新闻社|dpa|CNA|联合早报|经济学人|Economist|海峡时报|Straits Times|"
    r"时代周刊|TIME|华盛顿邮报|WaPo|CNBC|Politico|Axios|Atlantic|"
    r"卫报|Guardian|电讯报|明镜|世界报|Le Monde|国家报|"
    r"MIT科技评论|Verge|Nature|Science", re.I
)
REPRINT_RE = re.compile(r"经.{1,20}?转载")
# 境外原文媒体主域（URL 域名须落在这些域名上，才算真正的境外原文链接）
FOREIGN_HOSTS = (
    "reuters.com", "apnews.com", "ft.com", "bbc.com", "bbc.co.uk",
    "nytimes.com", "wsj.com", "nikkei.com", "japantimes.co.jp", "asia.nikkei.com",
    "straitstimes.com", "zaobao.com.sg", "cna.sg", "channelnewsasia.com",
    "economist.com", "bloomberg.com", "kyodonews.net", "afp.com", "yonhapnews.co.kr",
    "dpa.de", "lemonde.fr", "theguardian.com", "telegraph.co.uk", "cnbc.com",
    "politico.com", "politico.eu", "axios.com", "time.com", "washingtonpost.com",
    "theatlantic.com", "spiegel.de", "scmp.com", "nature.com", "science.org",
    "technologyreview.com", "theverge.com", "elpais.com", "nypost.com", "latimes.com",
    "usatoday.com", "cbsnews.com", "nbcnews.com", "abcnews.go.com", "aljazeera.com",
    "dw.com", "france24.com", "rferl.org", "carnegieendowment.org", "brookings.edu",
    "imf.org", "worldbank.org", "wto.org", "oecd.org", "iea.org", "who.int",
)
# 常见国内转载/聚合站：即便来源名写外媒，URL 指向这些域名也不算境外原文
DOMESTIC_HOSTS = (
    "baidu.com", "qq.com", "weixin.qq.com", "sina.com.cn", "sina.com", "sohu.com",
    "163.com", "126.com", "thepaper.cn", "jiemian.com", "caixin.com", "yicai.com",
    "xinhuanet.com", "news.cn", "people.com.cn", "cctv.com", "cntv.cn",
    "chinanews.com.cn", "cnr.cn", "gmw.cn", "chinadaily.com.cn", "globaltimes.cn",
    "ifeng.com", "toutiao.com", "zhihu.com", "36kr.com", "huxiu.com", "guancha.cn",
    "cls.cn", "stcn.com", "eastmoney.com", "hexun.com", "wallstreetcn.com",
    "bjnews.com.cn",
)


def host_of(u):
    try:
        return (urlparse(u).hostname or "").lower()
    except Exception:
        return ""


def is_foreign_original(src):
    """境外原文判定：媒体名 + 境外原文域名双命中，且不含「经…转载」。"""
    if not isinstance(src, dict):
        return ""
    nm = str(src.get("name") or "")
    u = str(src.get("url") or "")
    if REPRINT_RE.search(nm) or "转述" in nm or "编译" in nm:
        return ""
    m = FOREIGN_SOURCE_RE.search(nm)
    if not m:
        return ""
    h = host_of(u)
    if not h or any(h == d or h.endswith("." + d) for d in DOMESTIC_HOSTS):
        return ""
    if any(h == d or h.endswith("." + d) for d in FOREIGN_HOSTS):
        return m.group(0).lower()
    return ""


# 标题中的海外主体信号：对齐规则 §2.2 第 2 条「涉海外条目须打『国际』标签」。
# 仅作 [WARN] 提示、不阻断，避免「国内主体 + 海外去向」类条目被误杀。
OVERSEAS_SIGNAL_RE = re.compile(
    r"美国|白宫|美联储|欧盟|欧洲央行|英国|日本|韩国|德国|法国|俄罗斯|克里姆林宫|"
    r"印度|澳大利亚|加拿大|巴西|中东局势|中东冲突|中东国家|中东地区|以色列|乌克兰|北约|联合国|WTO|IMF|OPEC|"
    r"海外市场|跨国事件|国际油价|国际货币|境外|地缘政治", re.I
)


class CheckCtx:
    """全期共享校验状态。"""
    def __init__(self):
        self.errs = []
        self.warns = []
        self.seen_titles = set()
        self.closes = 0
        self.foreign = 0
        self.foreign_originals = 0
        self.foreign_outlets = set()
        self.outlets = set()
        self.url_owner = {}  # 同一 URL 不得跨条复用为不同事实的来源
        self.dual_hits = []  # 对偶句命中
        self.quote_ends = []  # 高亮金句末尾字符
        self.reprint_names = {}  # 来源名含「经…转载」的出现次数


def check_item(it, tag, ctx, aggregate=True):
    """校验单个条目；正文 items 与 education.items 共用。

    aggregate=True 时计入全期统计（标题去重、收尾位、国际条目数、对偶句、
    金句标点、媒体家数）；教育观察条目同样受禁用词、quote、sourceSpans、
    URL 跨条复用等全部单条硬门槛约束。
    """
    errs = ctx.errs
    if not isinstance(it, dict):
        errs.append("%s 非对象" % tag)
        return
    extra = set(it) - ALLOWED_ITEM
    if extra:
        errs.append("%s 未知字段：%s" % (tag, ", ".join(sorted(extra))))
    for k in ("title", "tags", "facts", "comment", "quote", "sources", "sourceSpans"):
        if k not in it:
            errs.append("%s 缺字段 %s" % (tag, k))

    title = it.get("title", "")
    if not (20 <= len(title) <= 35):
        errs.append("%s title 需 20–35 字，实为 %d：%s" % (tag, len(title), title))
    if aggregate:
        if title in ctx.seen_titles:
            errs.append("%s 标题重复：%s" % (tag, title))
        ctx.seen_titles.add(title)

    tags = it.get("tags", [])
    if not isinstance(tags, list) or not tags:
        errs.append("%s tags 为空" % tag)
        tags = []
    if aggregate and any(t in TAG_CLOSE for t in tags):
        ctx.closes += 1
    is_intl = "国际" in tags
    if aggregate and is_intl:
        ctx.foreign += 1
    elif aggregate and OVERSEAS_SIGNAL_RE.search(it.get("title", "")):
        ctx.warns.append("[WARN] %s 标题含海外主体但无「国际」标签，请核对是否需外文原文源：%s" %
                         (tag, it.get("title", "")))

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
        errs.append("%s comment %d 字 > 260（一票否决）" % (tag, len(comment)))
    for pat in DUAL_PATTERNS:
        for m in pat.finditer(comment):
            if aggregate:
                ctx.dual_hits.append("%s「%s」" % (tag, m.group(0)))
    quote = it.get("quote", "")
    if quote and quote not in comment:
        errs.append("%s quote 非 comment 逐字子串" % tag)
    if quote and aggregate:
        ctx.quote_ends.append((tag, quote[-1], quote.endswith("。")))

    # sourceSpans 硬校验
    facts = it.get("facts", "")
    spans = it.get("sourceSpans", [])
    sources = it.get("sources", [])
    if not isinstance(spans, list) or not spans:
        errs.append("%s 缺 sourceSpans（一票否决）" % tag)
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

    has_foreign = False
    for idx, src in enumerate(sources):
        if isinstance(src, dict):
            nm = src.get("name", "")
            if nm:
                ctx.outlets.add(nm)
                reprints = len(REPRINT_RE.findall(nm))
                if reprints >= 2:
                    ctx.warns.append("[WARN] %s sources[%d].name 出现 %d 次「经…转载」，建议精简合并：%s" %
                                     (tag, idx, reprints, nm))
                ctx.reprint_names[nm] = ctx.reprint_names.get(nm, 0) + 1
            u = (src.get("url") or "").strip()
            if u:
                if not re.match(r"^https?://", u, re.I):
                    errs.append("%s sources[%d].url 非 http/https：%s" % (tag, idx, u))
                prev = ctx.url_owner.get(u)
                if prev is not None and prev != tag:
                    errs.append("%s 来源 URL 跨条复用（%s）：%s" % (tag, prev, u))
                else:
                    ctx.url_owner[u] = tag
            foutlet = is_foreign_original(src)
            if foutlet:
                has_foreign = True
                ctx.foreign_originals += 1
                ctx.foreign_outlets.add(foutlet)
        elif isinstance(src, str):
            errs.append("%s sources[%d] 为字符串，新期次须 {name,url} 对象" % (tag, idx))
    if is_intl and not has_foreign:
        errs.append("%s 含国际标签但缺少境外原文来源" % tag)


def check(path, warns=None):
    ctx = CheckCtx()
    try:
        raw = open(path, encoding="utf-8").read()
    except FileNotFoundError:
        return ["文件不存在：%s" % path]
    # 禁止代码围栏
    if raw.strip().startswith("```"):
        ctx.errs.append("输出含代码围栏，只接受裸 JSON")
        return ctx.errs
    try:
        d = json.loads(raw)
    except json.JSONDecodeError as ex:
        return ["JSON 解析失败：%s" % ex]

    # 顶层字段
    extra = set(d) - ALLOWED_TOP
    if extra:
        ctx.errs.append("顶层出现未知字段：%s" % ", ".join(sorted(extra)))
    for k in ("date", "issueNo", "subtitle", "lead", "items", "editorNote"):
        if k not in d:
            ctx.errs.append("顶层缺字段：%s" % k)

    date = d.get("date", "")
    try:
        datetime.date.fromisoformat(date)
    except Exception:
        ctx.errs.append("date 非 YYYY-MM-DD：%r" % date)

    # issueNo = 与 2026-11-22 的自然日差 + 1，三位补零
    if date and re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
        try:
            days = (datetime.date.fromisoformat(date) - datetime.date(2026, 11, 22)).days
            expect = "%03d" % (days + 1)
            if d.get("issueNo") != expect:
                ctx.errs.append("issueNo 应为 %s，实为 %r" % (expect, d.get("issueNo")))
        except Exception:
            pass

    # subtitle ≤24 字、单一主句、禁并列
    sub = d.get("subtitle", "")
    if len(sub) > 24:
        ctx.errs.append("subtitle %d 字 > 24：%s" % (len(sub), sub))
    if re.search(r"[；;、]", sub):
        ctx.errs.append("subtitle 含分号/顿号并列：%s" % sub)

    lead = d.get("lead", "")
    if not (20 <= len(lead) <= 50):
        ctx.errs.append("lead 需 20–50 字，实为 %d 字" % len(lead))

    items = d.get("items", [])
    if not isinstance(items, list) or len(items) != 10:
        ctx.errs.append("items 必须恰好 10 条，实为 %s" % (len(items) if isinstance(items, list) else type(items)))
    for i, it in enumerate(items if isinstance(items, list) else []):
        check_item(it, "items[%d]" % i, ctx, aggregate=True)

    # V4.7：AI 对偶句超标 / 高亮金句末尾标点不统一（拦截以便改稿重试）
    if len(ctx.dual_hits) > 2:
        ctx.errs.append("AI 对偶句超标：整期 comment 命中 %d 次（上限 2）：%s" %
                        (len(ctx.dual_hits), "；".join(ctx.dual_hits[:5])))
    if len(set(flag for _, _, flag in ctx.quote_ends)) > 1:
        ctx.errs.append("高亮金句末尾标点不统一（须统一保留句号或统一不加）：%s" %
                        "、".join("%s「%s」" % (t, ch) for t, ch, _ in ctx.quote_ends))

    if ctx.closes < 1:
        ctx.errs.append("缺少「收尾」标签的第 10 条")
    if ctx.foreign < 1:
        ctx.errs.append("国际条目不足 1 条")
    if len(ctx.outlets) < 3:
        ctx.errs.append("全期不同来源媒体 < 3 家（实为 %d）" % len(ctx.outlets))
    # 规则 §2.2：境外原文 ≥3 条且 ≥3 家境外媒体；付费墙转述/国内转载不计入
    if ctx.foreign_originals < 3:
        ctx.errs.append("全期境外原文来源不足 3 条（实为 %d，国内转载/经…转载不计入）" % ctx.foreign_originals)
    if len(ctx.foreign_outlets) < 3:
        ctx.errs.append("全期境外原文媒体不足 3 家（实为 %d）" % len(ctx.foreign_outlets))

    # education（V4.5：条件触发，按正文模式；与正文 items 共用全部单条校验）
    edu = d.get("education")
    if edu is not None:
        if not isinstance(edu, dict):
            ctx.errs.append("education 非对象")
        else:
            if "analysis" in edu:
                ctx.errs.append("education 含 analysis（新期次禁止）")
            eitems = edu.get("items", [])
            if not isinstance(eitems, list) or not (1 <= len(eitems) <= 3):
                ctx.errs.append("education.items 需 1–3 条，实为 %d" %
                                (len(eitems) if isinstance(eitems, list) else -1))
            for i, it in enumerate(eitems if isinstance(eitems, list) else []):
                check_item(it, "education.items[%d]" % i, ctx, aggregate=True)

    note = d.get("editorNote", "")
    if not note or len(note) < 20:
        ctx.errs.append("editorNote 缺失或过短")

    # 同一来源名在全期反复带「经…转载」：仅提醒，不阻断
    for nm, cnt in ctx.reprint_names.items():
        if cnt >= 2 and REPRINT_RE.search(nm):
            ctx.warns.append("[WARN] 重复转载来源名 ×%d，建议合并精简：%s" % (cnt, nm))

    if warns is not None:
        warns.extend(ctx.warns)
    return ctx.errs


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("用法: python3 validate.py <posts/YYYY-MM-DD.json>")
        sys.exit(2)
    warns = []
    errors = check(sys.argv[1], warns=warns)
    for w in warns:
        print(w)
    if errors:
        print("校验未通过（%d 项）：" % len(errors))
        for e in errors:
            print(" - " + e)
        sys.exit(1)
    print("校验通过：%s" % sys.argv[1])
