#!/usr/bin/env python3
"""每日枣报 · 邮件投递（Cloudflare Email Service 通道）

用法：
  python3 deliver.py --date 2026-12-04             # 投递指定日期
  python3 deliver.py --date 2026-12-04 --dry-run   # 只渲染不发送
  python3 deliver.py --check                       # 只看订阅者与收件人验证状态
  python3 deliver.py --self-update                 # 从 GitHub 同步最新脚本

鉴权优先级：
  1) 环境变量 / 配置文件里的 CLOUDFLARE_API_TOKEN（跨端通用，推荐）
  2) wrangler 的 OAuth 凭据（本机有 `npx wrangler login` 时自动复用并刷新）

配置见 ./README.md；密钥放 ~/.config/zaobao/mail.env，不入仓库。
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import build_html, build_text  # noqa: E402


# ---------- 配置 ----------
# 密钥不进仓库：优先环境变量，其次 ~/.config/zaobao/mail.env（KEY=VALUE 格式）
CONF_DIR = os.path.expanduser(os.environ.get("ZAOBAO_CONF_DIR", "~/.config/zaobao"))
CONF_FILE = os.path.join(CONF_DIR, "mail.env")


def _load_conf():
    conf = {}
    try:
        with open(CONF_FILE, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                conf[k.strip()] = v.strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    return conf


_CONF = _load_conf()


def cfg(key, default=""):
    return os.environ.get(key) or _CONF.get(key) or default


# 非密钥常量（公开信息），如需覆盖可用同名环境变量
ACCOUNT_ID = cfg("ZAOBAO_ACCOUNT_ID", "b4a21c12465e6e5d458ed5c45099d295")
ZONE_ID = cfg("ZAOBAO_ZONE_ID", "9d60d8bc8bab05d71994f55d461e8d6f")
FROM_EMAIL = cfg("ZAOBAO_FROM_EMAIL", "daily@zaobao.sdgzu.edu.kg")
FROM_NAME = "每日枣报"
# REST 接口的命名地址必须用 address/name 对象；把 RFC 2047 串塞进字符串 from
# 会被 Cloudflare 当作字面显示名，Outlook 里就显示成编码串。
FROM_ADDR = {"address": FROM_EMAIL, "name": FROM_NAME}
SITE = cfg("ZAOBAO_SITE", "https://zaobao.sdgzu.edu.kg")
REPLY_TO = cfg("ZAOBAO_REPLY_TO", "zaobao@sdgzu.edu.kg")
# 订阅接口密钥：必须由 mail.env 或环境变量提供，仓库中不含明文
SUB_KEY = cfg("ZAOBAO_SUB_KEY")
CLIENT_ID = "54d11594-84e4-41aa-b438-e81b8fa78ee7"
API = "https://api.cloudflare.com/client/v4"
RAW_BASE = cfg("ZAOBAO_RAW_BASE",
               "https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/zaobao-mail/")

# wrangler OAuth 配置的候选路径（macOS / Linux / Windows）
WRANGLER_TOML_CANDIDATES = [
    os.path.expanduser("~/Library/Preferences/.wrangler/config/default.toml"),
    os.path.expanduser("~/.config/.wrangler/config/default.toml"),
    os.path.expanduser("~/.wrangler/config/default.toml"),
    os.path.join(os.environ.get("APPDATA", ""), ".wrangler", "config", "default.toml"),
]


def _find_toml():
    for p in WRANGLER_TOML_CANDIDATES:
        if p and os.path.exists(p):
            return p
    return None


# ---------- 鉴权 ----------
def _read_toml():
    path = _find_toml()
    if not path:
        raise SystemExit(
            "未找到 wrangler 登录凭据。请二选一：\n"
            "  1) 在 %s 写入 CLOUDFLARE_API_TOKEN=...（推荐，其他客户端用这个）\n"
            "  2) 执行 `npx wrangler login` 生成 OAuth 凭据\n"
            "可用路径：%s" % (CONF_FILE, ", ".join(WRANGLER_TOML_CANDIDATES)))
    s = open(path, encoding="utf-8").read()

    def grab(k):
        m = re.search(r'^%s = "(.*)"$' % k, s, re.M)
        return m.group(1) if m else ""
    return s, grab("oauth_token"), grab("expiration_time"), grab("refresh_token")


def _write_back(access, expires_iso, refresh):
    path = _find_toml()
    s, _, _, _ = _read_toml()
    s = re.sub(r'^oauth_token = ".*"$', 'oauth_token = "%s"' % access, s, flags=re.M)
    s = re.sub(r'^expiration_time = ".*"$', 'expiration_time = "%s"' % expires_iso, s, flags=re.M)
    s = re.sub(r'^refresh_token = ".*"$', 'refresh_token = "%s"' % refresh, s, flags=re.M)
    with open(path, "w", encoding="utf-8") as f:
        f.write(s)
    os.chmod(path, 0o600)


def token():
    """优先用 API Token（跨端通用），否则走 wrangler OAuth 并自动刷新。"""
    api_token = cfg("CLOUDFLARE_API_TOKEN") or cfg("ZAOBAO_CF_TOKEN")
    if api_token:
        return api_token

    _, access, exp, refresh = _read_toml()
    need = True
    if access and exp:
        try:
            t = datetime.datetime.strptime(exp, "%Y-%m-%dT%H:%M:%S.%fZ").replace(
                tzinfo=datetime.timezone.utc)
            need = (t - datetime.datetime.now(datetime.timezone.utc)).total_seconds() < 120
        except ValueError:
            need = True
    if not need:
        return access
    body = urllib.parse.urlencode({
        "grant_type": "refresh_token",
        "refresh_token": refresh,
        "client_id": CLIENT_ID,
    }).encode()
    req = urllib.request.Request("https://dash.cloudflare.com/oauth2/token", data=body,
                                 headers={"Content-Type": "application/x-www-form-urlencoded",
                                 "User-Agent": "wrangler/zaobao"})
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.loads(r.read().decode())
    new_exp = (datetime.datetime.now(datetime.timezone.utc) +
               datetime.timedelta(seconds=int(d["expires_in"]))).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    _write_back(d["access_token"], new_exp, d["refresh_token"])
    return d["access_token"]


# ---------- HTTP ----------
def api(method, path, payload=None, auth=True, timeout=45):
    url = API + path
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = "Bearer " + token()
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as ex:
        try:
            return ex.code, json.loads(ex.read().decode())
        except Exception:
            return ex.code, {"success": False, "errors": [{"message": str(ex)}]}


def get_json(url, headers=None, timeout=30, retries=3):
    """带重试的 JSON 读取：Cloudflare/raw 偶发 SSL EOF 或超时，重试即可恢复。"""
    h = {"User-Agent": "zaobao-deliver/1.0"}
    h.update(headers or {})
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode())
        except Exception as ex:
            last = ex
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
    raise last


# ---------- 业务 ----------
def subscribers():
    """投递对象＝Cloudflare Email Routing 的 verified 收件地址。

    2026-12-14 起未验证地址一律视同未订阅：不补发验证信、不推送、不重试。
    不再读取站点订阅列表，避免暴露订阅者邮箱或产生双轨口径。
    """
    cur, err = destinations()
    if cur is None:
        raise SystemExit("读取 Cloudflare 已验证收件地址失败：%s" % err)
    return [{"email": addr, "ts": ""} for addr, st in sorted(cur.items()) if st == "verified"]


def issue(date):
    for url in ("https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/posts/%s.json" % date,
                SITE + "/posts/%s.json" % date):
        try:
            d = get_json(url, timeout=25)
            if d.get("date") == date or d.get("items"):
                return d
        except Exception:
            continue
    raise SystemExit("当日内容不可读：%s" % date)


def destinations():
    code, d = api("GET", "/accounts/%s/email/routing/addresses?per_page=200" % ACCOUNT_ID)
    if not d.get("success"):
        return None, d.get("errors")
    return {a["email"].lower(): a.get("status", "") for a in d.get("result", [])}, None


def send_one(email, subject, html, text):
    payload = {
        "to": [email],
        "from": FROM_ADDR,
        "subject": subject,
        "html": html,
        "text": text,
        "reply_to": REPLY_TO,
        "headers": {
            # 同时给 mailto 与 https 两种退订方式，Outlook/Gmail 对带 List-Unsubscribe 的批量邮件评分更高
            "List-Unsubscribe": "<mailto:%s?subject=unsubscribe>, <%s/#/subscribe>" % (REPLY_TO, SITE),
        },
    }
    code, d = api("POST", "/accounts/%s/email/sending/send" % ACCOUNT_ID, payload, timeout=60)
    if d.get("success"):
        r = d.get("result") or {}
        return {"ok": True, "message_id": r.get("message_id"),
                "delivered": r.get("delivered", []), "queued": r.get("queued", []),
                "bounced": r.get("permanent_bounces", [])}
    errs = d.get("errors") or []
    return {"ok": False, "http": code, "code": errs[0].get("code") if errs else None,
            "error": errs[0].get("message") if errs else "unknown"}


def git_blob_sha(data):
    return hashlib.sha1(("blob %d\0" % len(data)).encode() + data).hexdigest()


def self_update():
    """从 GitHub 拉取最新 render.py / deliver.py，核对官方 blob SHA + 语法校验后原子替换。

    SHA 来自 GitHub API 的 contents/<file>.sha，可阻断代理/中间人篡改。
    这样手机、另一台电脑、云端任务等任何客户端只要跑一次 --self-update，
    就与仓库版本一致，不需要手工拷贝文件。
    """
    import ast
    here = os.path.dirname(os.path.abspath(__file__))
    changed = []
    fetched = 0
    for name in ("render.py", "deliver.py"):
        url = RAW_BASE + name
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "zaobao-deliver/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
        except Exception as ex:
            print(" ✗ %s 下载失败：%s" % (name, ex))
            continue
        try:
            meta_url = ("https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/"
                        "zaobao-mail/" + name + "?ref=main")
            mreq = urllib.request.Request(meta_url, headers={"User-Agent": "zaobao-deliver/1.0"})
            with urllib.request.urlopen(mreq, timeout=30) as mr:
                expected_sha = json.loads(mr.read().decode()).get("sha", "")
            if not expected_sha or git_blob_sha(data) != expected_sha:
                print(" ✗ %s SHA 校验不通过，已跳过（保留旧版）" % name)
                continue
        except Exception as ex:
            print(" ✗ %s 无法核验官方 SHA，已跳过（保留旧版）：%s" % (name, ex))
            continue
        try:
            ast.parse(data.decode("utf-8"))
        except SyntaxError as ex:
            print(" ✗ %s 语法校验失败，已跳过（保留旧版）：%s" % (name, ex))
            continue
        fetched += 1
        dst = os.path.join(here, name)
        old = open(dst, "rb").read() if os.path.exists(dst) else b""
        if old == data:
            print(" - %s 已是最新（%d 字节）" % (name, len(data)))
            continue
        tmp = dst + ".tmp"
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, dst)
        changed.append(name)
        print(" ✓ %s 已更新（%d 字节）" % (name, len(data)))

    if changed:
        print("同步完成，已更新：%s。重新运行即可生效。" % ", ".join(changed))
    elif fetched:
        print("全部已是最新。")
    else:
        print("同步失败：未能从仓库获取脚本，请检查网络或 %s" % RAW_BASE)
        sys.exit(1)
    return changed


def mask_email(s):
    """日志/公开输出只保留短哈希前缀，不打印邮箱地址。"""
    return "addr#" + hashlib.sha256(str(s).encode("utf-8")).hexdigest()[:8]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-update", action="store_true", help="从 GitHub 拉取最新脚本")
    ap.add_argument("--only", action="append", default=[])
    a = ap.parse_args()

    if a.self_update:
        self_update()
        return

    subs = subscribers()
    print("订阅者 %d 人（地址已脱敏）" % len(subs))

    if a.check:
        if not subs:
            print("无订阅者，跳收发件人验证状态检查")
            return
        cur, err = destinations()
        if cur is None:
            print("读取收件人验证状态失败：", err)
        else:
            for s in subs:
                print(" -", mask_email(s["email"]), "->", cur.get(s["email"].lower(), "未验证"))
        return

    if not a.date:
        raise SystemExit("需要 --date")
    d = issue(a.date)
    html, text = build_html(d), build_text(d)
    subject = "每日枣报 · %s" % d.get("date", a.date)
    print("期号：%s ｜ 主题：%s ｜ HTML %d 字节 ｜ TEXT %d 字节"
          % (d.get("issueNo", "-"), subject, len(html), len(text)))

    targets = [s["email"] for s in subs]
    if a.only:
        targets = [t for t in targets if t in a.only]

    results = []
    for email in targets:
        if a.dry_run:
            continue
        r = send_one(email, subject, html, text)
        r["email"] = mask_email(email)
        results.append(r)
        if r["ok"]:
            print(" ✓ %s 已提交 message_id=%s delivered=%s queued=%s"
                  % (r["email"], r["message_id"], r["delivered"], r["queued"]))
        else:
            print(" ✗ %s 失败 code=%s %s" % (r["email"], r.get("code"), r.get("error")))

    if results:
        out = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "logs", "deliver-%s.json" % a.date)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        json.dump(results, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        print("结果写入", out)
        if not all(r["ok"] for r in results):
            sys.exit(1)


if __name__ == "__main__":
    main()
