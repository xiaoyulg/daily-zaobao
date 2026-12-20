#!/usr/bin/env python3
"""每日枣报 · 防静默断更巡检（Dead Man's Switch）

主通道：Cloudflare Worker Cron（wrangler.jsonc 的 0 5 * * * = 北京 13:00）内置同一巡检并直接用
send_email 绑定发告警；本脚本供 .github/workflows/check-daily-zaobao.yml 手动 / 备份调用：
  1. 取北京时间当天 D；
  2. 检查 posts/D.json 是否存在、为合法 JSON、date==D 且 items 为 10 条；
  3. 已出稿：静默退出（不发信，退出码 0）；
  4. 未出稿：复用 zaobao-mail/deliver.py 的 Cloudflare 发信能力，给告警邮箱发提醒；
     发信失败则退出码非 0（让 Actions 运行标红，便于事后发现）。

测试：
  python3 cloud-gen/check_daily.py --date 2026-12-21 --dry-run
  python3 cloud-gen/check_daily.py --date 2026-12-21 --dry-run --test-alert

凭据：仅需环境变量 CLOUDFLARE_API_TOKEN（GitHub Secrets 已配置；Email Sending:Edit）。
收件人：ZAOBAO_ALERT_TO，默认 huzhou571@outlook.com。
"""
import argparse
import datetime
import json
import os
import sys

BJ = datetime.timezone(datetime.timedelta(hours=8))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALERT_TO_DEFAULT = "huzhou571@outlook.com"
SUBJECT_ALERT = "【告警】今日《每日枣报》13:00 仍未出稿"
SUBJECT_TEST = "【测试】每日枣报 13:00 巡检告警（邮箱链路测试）"


def today_bj():
    return datetime.datetime.now(BJ).strftime("%Y-%m-%d")


def check_post(root, date):
    """返回 (ok, detail)。ok=True 表示当日稿件完整存在。"""
    path = os.path.join(root, "posts", "%s.json" % date)
    if not os.path.isfile(path):
        return False, "posts/%s.json 不存在" % date
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:
        return False, "posts/%s.json 无法解析：%s" % (date, e)
    if not isinstance(data, dict):
        return False, "posts/%s.json 顶层不是对象" % date
    if data.get("date") != date:
        return False, "posts/%s.json 的 date=%r 与当天不符" % (date, data.get("date"))
    items = data.get("items")
    if not isinstance(items, list) or len(items) != 10:
        n = len(items) if isinstance(items, list) else "非数组"
        return False, "posts/%s.json 条目数异常（%s，应为 10）" % (date, n)
    return True, "posts/%s.json 已存在且完整（10 条，subtitle=%s）" % (date, data.get("subtitle", ""))


def send_alert(date, to_email, test_mode, exists):
    sys.path.insert(0, os.path.join(ROOT, "zaobao-mail"))
    import deliver  # noqa: E402  (复用现有 Cloudflare 发信实现)

    now = datetime.datetime.now(BJ).strftime("%Y-%m-%d %H:%M:%S +08:00")
    if test_mode:
        subject = SUBJECT_TEST
        reason = "这是一封测试邮件：用于验证巡检告警邮箱链路是否正常。"
        state = "今日稿件状态：%s" % ("已出稿（仍按测试模式发送）" if exists else "未出稿")
    else:
        subject = SUBJECT_ALERT
        reason = ("WorkBuddy 云端任务 cloud:15846495 在北京时间 12:00 后可能挂起或执行失败，"
                  "请及时到 WorkBuddy 检查并手动补发。")
        state = "巡检结果：未检测到当日完整稿件（posts/%s.json）。" % date

    text = (
        "【每日枣报 · 防静默断更巡检】\n\n"
        "%s\n%s\n\n"
        "巡检时间：%s（北京时间）\n"
        "检查日期：%s\n"
        "仓库：https://github.com/xiaoyulg/daily-zaobao\n"
        "运行记录：https://github.com/xiaoyulg/daily-zaobao/actions/workflows/check-daily-zaobao.yml\n"
        "状态说明：https://github.com/xiaoyulg/daily-zaobao/blob/main/STATUS.md\n"
    ) % (reason, state, now, date)

    html = (
        "<div style=\"font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',"
        "'PingFang SC','Microsoft YaHei',sans-serif;max-width:600px;margin:0 auto;"
        "padding:20px;color:#2b2b2b;line-height:1.7;border:1px solid #e5dccb;"
        "border-radius:10px;background:#fffdf7;\">"
        "<h2 style=\"margin:0 0 12px;font-size:18px;color:#8a2b1f;\">每日枣报 · 防静默断更巡检</h2>"
        "<p style=\"margin:8px 0;\"><strong>%s</strong></p>"
        "<p style=\"margin:8px 0;color:#555;\">%s</p>"
        "<p style=\"margin:12px 0 4px;color:#555;\">巡检时间：%s（北京时间）<br>检查日期：%s</p>"
        "<p style=\"margin:12px 0 0;font-size:13px;color:#777;\">"
        "运行记录：<a href=\"https://github.com/xiaoyulg/daily-zaobao/actions/workflows/check-daily-zaobao.yml\">"
        "Actions · check-daily-zaobao</a><br>"
        "状态说明：<a href=\"https://github.com/xiaoyulg/daily-zaobao/blob/main/STATUS.md\">STATUS.md</a>"
        "</p></div>"
    ) % (reason, state, now, date)

    r = deliver.send_one(to_email, subject, html, text)
    print("告警邮件发送结果：", json.dumps(r, ensure_ascii=False))
    return bool(r.get("ok"))


def main():
    ap = argparse.ArgumentParser(description="每日枣报防静默断更巡检")
    ap.add_argument("--date", default="", help="检查日期 YYYY-MM-DD（默认北京时间今天）")
    ap.add_argument("--test-alert", action="store_true", help="测试模式：无论是否出稿都发测试告警邮件")
    ap.add_argument("--dry-run", action="store_true", help="只打印判断结果，不发邮件")
    args = ap.parse_args()

    date = args.date or today_bj()
    ok, detail = check_post(ROOT, date)
    print("巡检日期：%s ｜ 投稿状态：%s" % (date, detail))

    if ok and not args.test_alert:
        print("今日稿件已完整存在，静默退出（不发邮件）。")
        return 0

    to_email = os.environ.get("ZAOBAO_ALERT_TO", ALERT_TO_DEFAULT).strip() or ALERT_TO_DEFAULT
    mode = "测试告警" if args.test_alert else "缺稿告警"
    subject = SUBJECT_TEST if args.test_alert else SUBJECT_ALERT
    if args.dry_run:
        print("[dry-run] 将向 %s 发送《%s》（%s）" % (to_email, subject, mode))
        return 0

    if not os.environ.get("CLOUDFLARE_API_TOKEN"):
        print("::error::缺少 CLOUDFLARE_API_TOKEN，无法发送告警邮件", file=sys.stderr)
        return 1
    try:
        sent = send_alert(date, to_email, args.test_alert, ok)
    except Exception as e:
        print("::error::发送告警邮件异常：%s" % e, file=sys.stderr)
        return 1
    return 0 if sent else 1


if __name__ == "__main__":
    sys.exit(main())
