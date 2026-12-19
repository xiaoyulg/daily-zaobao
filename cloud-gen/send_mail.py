#!/usr/bin/env python3
"""云端邮件投递封装：只投 verified 收件人，绝不 ensure/重试未验证地址。

用法：
  python3 cloud-gen/send_mail.py <YYYY-MM-DD>

流程：
  1. 调 deliver.py --check 读取订阅者与验证状态
  2. 解析出状态为 verified 的地址
  3. 若 verified=0，正常结束（不发信、不报错）
  4. 否则用 --only 精确限定这些地址调用 deliver.py --date 投递
凭据：CLOUDFLARE_API_TOKEN（GitHub Secret），ZAOBAO_SUB_KEY（GitHub Secret 或内置）。
"""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DELIVER = os.path.join(os.path.dirname(HERE), "zaobao-mail", "deliver.py")


def main():
    if len(sys.argv) != 2:
        print("用法: python3 send_mail.py <YYYY-MM-DD>")
        sys.exit(2)
    date = sys.argv[1]

    # 保证 deliver.py 能从配置或环境变量读到密钥；环境变量由 workflow 注入
    env = os.environ.copy()

    try:
        chk = subprocess.run(
            [sys.executable, DELIVER, "--check"],
            capture_output=True, text=True, timeout=120, env=env,
        )
    except subprocess.TimeoutExpired:
        print("::error::deliver.py --check 超时")
        sys.exit(1)
    out = (chk.stdout or "") + (chk.stderr or "")
    print(out)

    # 只认 " - <email> -> verified" 行
    verified = []
    for line in out.splitlines():
        m = re.match(r"\s*-\s*(\S+@\S+)\s*->\s*verified\s*$", line)
        if m:
            verified.append(m.group(1).lower())

    if not verified:
        print("verified 收件人 0 人：正常结束，不发信。")
        return 0

    print("verified 收件人 %d 人：%s" % (len(verified), ", ".join(verified)))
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
