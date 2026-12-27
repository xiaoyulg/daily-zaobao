#!/usr/bin/env python3
"""云端邮件投递封装：只投 Cloudflare verified 收件人，绝不 ensure/重试未验证地址。

用法：
  python3 cloud-gen/send_mail.py <YYYY-MM-DD>

流程：
  1. 直接调用 deliver.subscribers() 读取 Cloudflare Email Routing verified 地址
  2. 若 verified=0，正常结束（不发信、不报错）
  3. 否则用 --only 精确限定这些地址调用 deliver.py --date 投递
  4. 日志仅打印人数与地址哈希前缀，不泄露邮箱
凭据：CLOUDFLARE_API_TOKEN（GitHub Secret）；投递对象＝Cloudflare verified 收件地址。
"""
import hashlib
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DELIVER_DIR = os.path.join(os.path.dirname(HERE), "zaobao-mail")
DELIVER = os.path.join(DELIVER_DIR, "deliver.py")
sys.path.insert(0, DELIVER_DIR)
import deliver  # noqa: E402


def main():
    if len(sys.argv) != 2:
        print("用法: send_mail.py <YYYY-MM-DD>")
        sys.exit(2)
    date = sys.argv[1]

    env = os.environ.copy()
    try:
        verified = [s["email"].lower() for s in deliver.subscribers()]
    except Exception as ex:
        print("::error::读取 Cloudflare verified 收件人失败：%s" % ex)
        return 1

    if not verified:
        print("verified 收件人 0 人：正常结束，不发信。")
        return 0

    tags = [hashlib.sha256(v.encode("utf-8")).hexdigest()[:8] for v in verified]
    print("verified 收件人 %d 人（地址已脱敏）：%s" % (len(verified), ", ".join("addr#" + t for t in tags)))
    cmd = [sys.executable, DELIVER, "--date", date]
    for email in verified:
        cmd += ["--only", email]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=300, env=env)
    except subprocess.TimeoutExpired:
        print("::error::投递超时")
        sys.exit(1)
    print(r.stdout or "")
    print(r.stderr or "", file=sys.stderr)
    if r.returncode != 0:
        print("::error::投递存在失败项（见上方输出，如实上报，不重试未验证地址）")
        return r.returncode
    print("投递成功：全部 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())
