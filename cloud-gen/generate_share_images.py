#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《每日枣报》微信分享图生成器。

读取 posts/YYYY-MM-DD.json，为每条新闻生成一张竖版分享卡片（标题 + 枣评），
并可选生成一张整期长图。每张图底部带二维码，指向站点单条分享页
`/s?date=<date>&no=<n>`；微信内长按识别二维码 → 右上角「···」→「在浏览器打开」
即可绕过微信内置浏览器对陌生链接的拦截。

用法：
  python3 generate_share_images.py <issue.json> -o <输出目录> [--site https://zaobao.sdgzu.edu.kg]
  python3 generate_share_images.py <issue.json> -o <输出目录> --no-long
"""
import argparse
import json
import os
import re
import shutil
import sys

from PIL import Image, ImageDraw, ImageFont, ImageFilter
import qrcode

# ---------- 主题 ----------
W, H = 1080, 1440
# 与网站 style.css 变量对齐
PAPER = (247, 236, 233)        # --accent-soft #f7ece9 浅枣红
PAPER_DEEP = (242, 226, 221)   # 浅枣红纹理线
INK = (38, 36, 34)             # 墨色正文
INK_SOFT = (92, 86, 78)        # 次级文字
ZHU = (156, 43, 37)            # --accent #9c2b25 枣红
ZHU_SOFT = (176, 90, 84)
CARD = (255, 255, 255)         # --surface #ffffff
LINE = (230, 226, 217)         # --line #e6e2d9
WATERMARK = (235, 218, 214)
# 网站 .hl：rgba(156,43,37,.14) 叠在浅枣红底 #f7ece9 上的混合色
HL_BAND = (234, 209, 206)

FONT_DIR = "/usr/share/fonts/opentype/noto"
F_SERIF_B = os.path.join(FONT_DIR, "NotoSerifCJK-Bold.ttc")
F_SANS_R = os.path.join(FONT_DIR, "NotoSansCJK-Regular.ttc")
F_SANS_B = os.path.join(FONT_DIR, "NotoSansCJK-Bold.ttc")
F_SERIF_R = os.path.join(FONT_DIR, "NotoSerifCJK-Regular.ttc")
FONT_INDEX = 2  # SC 简体中文 face

MARGIN = 92
CONTENT_W = W - MARGIN * 2


def font(path, size, bold=False):
    idx = FONT_INDEX if os.path.exists(path) else 0
    return ImageFont.truetype(path, size, index=idx)


def font_sans(size, bold=False):
    return font(F_SANS_B if bold else F_SANS_R, size, bold)


def font_serif(size, bold=False):
    return font(F_SERIF_B if bold else F_SERIF_R, size, bold)


def tokenize(text):
    """把连续数字/英文/百分号/小数点作为不可拆单元，避免 90 被拆成 9/0。"""
    return re.findall(r"[0-9A-Za-z][0-9A-Za-z.%＋+\-]*|.", text or "")


def wrap_chars(draw, text, fnt, max_width):
    """按像素宽度换行，数字与英文单词不拆开，返回行列表。"""
    text = (text or "").replace("\r", "")
    lines, cur = [], ""
    for tok in tokenize(text):
        if tok == "\n":
            lines.append(cur)
            cur = ""
            continue
        trial = cur + tok
        if draw.textlength(trial, font=fnt) <= max_width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = tok
    if cur:
        lines.append(cur)
    return lines


def draw_highlighted(draw, text, quote, fnt, color, x, y, max_width, line_h, max_lines=None):
    """绘制正文；quote 片段按网站 .hl 方式标注：文字不变色、加粗（font-weight 600），
    文字底部 38% 画半透明枣红色带（linear-gradient transparent 62%）。数字与英文单词不拆行。
    max_lines 限制行数（超出行直接停止，用于长图）。返回结束 y。"""
    segments = []
    if quote and quote in text:
        i = text.index(quote)
        segments = [(text[:i], False), (quote, True), (text[i + len(quote):], False)]
    else:
        segments = [(text, False)]

    size = fnt.size
    hl_font = font_sans(size, True)   # 网站 .hl 的 font-weight: 600
    band_top_off = int(size * 0.62)   # 色带从文字 62% 高度处开始
    band_bottom_off = size + 2

    line_x, line_y = x, y
    drawn = 0
    for seg, hl in segments:
        use_font = hl_font if hl else fnt
        for tok in tokenize(seg):
            if tok == "\n":
                line_x, line_y = x, line_y + line_h
                drawn += 1
                if max_lines and drawn >= max_lines:
                    return line_y
                continue
            w = draw.textlength(tok, font=use_font)
            if line_x + w > x + max_width:
                line_x, line_y = x, line_y + line_h
                drawn += 1
                if max_lines and drawn >= max_lines:
                    return line_y
            if hl:
                draw.rectangle((line_x, line_y + band_top_off,
                                line_x + w, line_y + band_bottom_off), fill=HL_BAND)
            draw.text((line_x, line_y), tok, font=use_font, fill=color)
            line_x += w
    return line_y + line_h


def make_qr(url, box_size=6, border=2):
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M,
                       box_size=box_size, border=border)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color=(34, 32, 30), back_color=(255, 255, 255)).convert("RGB")
    return img


def paste_rounded(base, layer, xy, radius=16):
    """把 layer 以圆角贴到 base 的 xy 位置。"""
    lx, ly = xy
    mask = Image.new("L", layer.size, 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, layer.width - 1, layer.height - 1), radius=radius, fill=255)
    base.paste(layer, (lx, ly), mask)


def draw_card(issue, idx, item, out_path, site):
    """生成单条新闻分享卡片。"""
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # 顶部朱红细条
    d.rectangle((0, 0, W, 10), fill=ZHU)

    # 报头
    d.text((MARGIN, 62), "每日枣报", font=font_serif(30, True), fill=ZHU)
    d.text((MARGIN + 168, 68), "·  微信分享", font=font_sans(20), fill=INK_SOFT)
    issue_no = issue.get("issueNo", "")
    d.text((W - MARGIN, 66), "第 %s 期" % issue_no, font=font_sans(22, True),
           fill=INK_SOFT, anchor="ra")
    d.text((MARGIN, 112), issue.get("date", ""), font=font_sans(19), fill=INK_SOFT)

    # 序号标记（报头右侧，缩小避免压标题）
    num = "%02d" % (idx + 1)
    d.text((W - MARGIN, 106), num, font=font_serif(34, True),
           fill=ZHU_SOFT, anchor="ra")

    # 标题
    title_f = font_serif(54, True)
    title_lines = wrap_chars(d, item.get("title", ""), title_f, CONTENT_W)
    title_lines = title_lines[:4]
    ty = 210
    for line in title_lines:
        d.text((MARGIN, ty), line, font=title_f, fill=INK)
        ty += 76

    # 分隔线
    sep_y = max(ty + 24, 500)
    d.line((MARGIN, sep_y, W - MARGIN, sep_y), fill=ZHU, width=3)
    d.ellipse((MARGIN - 5, sep_y - 5, MARGIN + 5, sep_y + 5), fill=ZHU)

    # 枣评
    d.text((MARGIN, sep_y + 34), "枣 评", font=font_sans(21, True), fill=ZHU)
    comment = item.get("comment", "")
    quote = item.get("quote", "")
    cf = font_sans(34)
    end_y = draw_highlighted(d, comment, quote, cf, INK,
                             MARGIN, sep_y + 86, CONTENT_W, 56)

    # 底部二维码区（白卡片）
    panel_h = 300
    panel_y = H - panel_h - 56
    shadow = Image.new("RGBA", (CONTENT_W, panel_h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((0, 6, CONTENT_W - 1, panel_h - 1), radius=22, fill=(60, 50, 40, 40))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    img.paste(shadow, (MARGIN, panel_y), shadow)

    panel = Image.new("RGB", (CONTENT_W, panel_h), CARD)
    pd = ImageDraw.Draw(panel)
    pd.rounded_rectangle((0, 0, CONTENT_W - 1, panel_h - 1), radius=22, outline=LINE, width=2, fill=CARD)
    url = "%s/s?date=%s&no=%d" % (site.rstrip("/"), issue.get("date", ""), idx + 1)
    qr = make_qr(url)
    qr = qr.resize((228, 228), Image.LANCZOS)
    panel.paste(qr, (26, 36))
    tx = 278
    pd.text((tx, 46), "扫码读全文", font=font_sans(36, True), fill=INK)
    pd.text((tx, 112), "微信内长按识别二维码", font=font_sans(26), fill=INK_SOFT)
    pd.text((tx, 158), "→ 右上角「···」→ 在浏览器打开", font=font_sans(26, True), fill=ZHU)
    pd.text((tx, 232), "zaobao.sdgzu.edu.kg", font=font_sans(21), fill=INK_SOFT)
    paste_rounded(img, panel, (MARGIN, panel_y), radius=22)

    # 底部品牌
    d.text((W // 2, H - 30), "每天十条要闻 · 附枣评", font=font_sans(16),
           fill=INK_SOFT, anchor="ma")

    img.save(out_path, "PNG", optimize=True)
    return url


def draw_long(issue, out_path, site):
    """生成整期长图。"""
    items = issue.get("items", [])
    header_h = 420
    card_h = 300
    footer_h = 320
    total_h = header_h + len(items) * card_h + footer_h
    img = Image.new("RGB", (W, total_h), PAPER)
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 10), fill=ZHU)

    # 刊头
    d.text((MARGIN, 70), "每日枣报", font=font_serif(52, True), fill=ZHU)
    d.text((MARGIN, 150), "第 %s 期  ·  %s" % (issue.get("issueNo", ""), issue.get("date", "")),
           font=font_sans(22), fill=INK_SOFT)
    sub = issue.get("subtitle", "")
    sf = font_serif(40, True)
    sy = 210
    for line in wrap_chars(d, sub, sf, CONTENT_W)[:2]:
        d.text((MARGIN, sy), line, font=sf, fill=INK)
        sy += 56
    d.line((MARGIN, 360, W - MARGIN, 360), fill=ZHU, width=3)

    y = header_h
    for i, it in enumerate(items, 1):
        d.text((MARGIN, y + 18), "%02d" % i, font=font_serif(38, True), fill=ZHU)
        tf = font_serif(30, True)
        tlines = wrap_chars(d, it.get("title", ""), tf, CONTENT_W - 90)[:2]
        ty = y + 14
        for ln in tlines:
            d.text((MARGIN + 72, ty), ln, font=tf, fill=INK)
            ty += 44
        cf = font_sans(22)
        cy = max(ty + 8, y + 108)
        draw_highlighted(d, it.get("comment", ""), it.get("quote", ""), cf, INK_SOFT,
                         MARGIN + 72, cy, CONTENT_W - 72, 34, max_lines=3)
        d.line((MARGIN, y + card_h - 16, W - MARGIN, y + card_h - 16), fill=LINE, width=1)
        y += card_h

    # 底部二维码
    py = y + 40
    panel = Image.new("RGB", (CONTENT_W, 240), CARD)
    pd = ImageDraw.Draw(panel)
    pd.rounded_rectangle((0, 0, CONTENT_W - 1, 239), radius=20, outline=LINE, width=2, fill=CARD)
    url = "%s/p/%s" % (site.rstrip("/"), issue.get("date", ""))
    qr = make_qr(url).resize((196, 196), Image.LANCZOS)
    panel.paste(qr, (30, 22))
    tx = 262
    pd.text((tx, 34), "扫码读完整一期", font=font_sans(30, True), fill=INK)
    pd.text((tx, 90), "微信内长按识别二维码", font=font_sans(22), fill=INK_SOFT)
    pd.text((tx, 130), "→ 右上角「···」→ 在浏览器打开", font=font_sans(22, True), fill=ZHU)
    pd.text((tx, 188), "zaobao.sdgzu.edu.kg", font=font_sans(19), fill=INK_SOFT)
    paste_rounded(img, panel, (MARGIN, py), radius=20)
    img.save(out_path, "PNG", optimize=True)
    return url


def main():
    ap = argparse.ArgumentParser(description="生成《每日枣报》微信分享图")
    ap.add_argument("issue", help="期次 JSON 路径")
    ap.add_argument("-o", "--out", required=True, help="输出目录")
    ap.add_argument("--site", default="https://zaobao.sdgzu.edu.kg", help="站点根 URL")
    ap.add_argument("--no-long", action="store_true", help="不生成整期长图")
    ap.add_argument("--site-dir", default="", help="站点图片目录（如仓库 assets/shares）；给定时额外输出站点命名副本")
    args = ap.parse_args()

    with open(args.issue, encoding="utf-8") as f:
        issue = json.load(f)
    os.makedirs(args.out, exist_ok=True)
    date = issue.get("date", "unknown")
    prefix = os.path.join(args.out, date)

    urls = []
    for i, item in enumerate(issue.get("items", [])):
        p = "%s_%02d.png" % (prefix, i + 1)
        urls.append(draw_card(issue, i, item, p, args.site))
        print("生成:", p)

    long_path = None
    if not args.no_long:
        long_path = "%s_全期长图.png" % prefix
        urls.append(draw_long(issue, long_path, args.site))
        print("生成:", long_path)

    # 站点命名副本：assets/shares/<date>/<no>.png 与 <date>/all.png，供网站分享按钮读取
    if args.site_dir:
        site_date_dir = os.path.join(args.site_dir, date)
        os.makedirs(site_date_dir, exist_ok=True)
        for i in range(1, len(issue.get("items", [])) + 1):
            src = "%s_%02d.png" % (prefix, i)
            shutil.copy2(src, os.path.join(site_date_dir, "%02d.png" % i))
        if long_path:
            shutil.copy2(long_path, os.path.join(site_date_dir, "all.png"))
        print("站点副本:", site_date_dir)

    print("完成：%d 张卡片 + %d 张长图" % (len(issue.get("items", [])), 0 if args.no_long else 1))
    print("卡片二维码示例：", urls[0] if urls else "无")


if __name__ == "__main__":
    sys.exit(main())
