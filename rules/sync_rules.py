#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把《每日枣报》规则与归档同步到本机，供各客户端离线检索。

用法：
  python3 sync_rules.py --dir ~/.zaobao-rules                  # 只同步现行规则
  python3 sync_rules.py --dir ~/.zaobao-rules --with-archive   # 连同历史快照
  python3 sync_rules.py --dir ~/.zaobao-rules --check          # 只比对，不写入

退出码：0 一致/成功；1 有差异或下载失败。
"""
import argparse
import datetime
import hashlib
import json
import os
import sys
import tempfile
import urllib.error
import urllib.request

DEFAULT_BASE = "https://zaobao.sdgzu.edu.kg"
UA = "zaobao-rules-sync/1.0"


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def fetch_json(url, timeout=30):
    raw = fetch(url, timeout)
    try:
        return json.loads(raw.decode("utf-8"))
    except ValueError:
        head = raw[:120].decode("utf-8", "replace").replace("\n", " ")
        raise SystemExit("接口返回的不是 JSON（可能被 Cloudflare 挑战页拦截）：%s" % head)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def atomic_write(path, data):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path) or ".", prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def read_bytes(path):
    try:
        with open(path, "rb") as f:
            return f.read()
    except OSError:
        return None


def main():
    ap = argparse.ArgumentParser(description="同步每日枣报规则与归档")
    ap.add_argument("--dir", default=os.path.expanduser("~/.zaobao-rules"),
                    help="本地落盘目录（默认 ~/.zaobao-rules）")
    ap.add_argument("--base", default=DEFAULT_BASE, help="站点根地址")
    ap.add_argument("--with-archive", action="store_true", help="同时下载历史快照")
    ap.add_argument("--check", action="store_true", help="只比对本地与远端，不写入")
    ap.add_argument("--timeout", type=int, default=30)
    args = ap.parse_args()

    base = args.base.rstrip("/")
    target = os.path.abspath(os.path.expanduser(args.dir))
    print("远端：%s" % base)
    print("本地：%s" % target)

    cur = fetch_json(base + "/api/rules/current", args.timeout)
    content = cur.get("content") or ""
    data = content.encode("utf-8")
    want_sha = (cur.get("sha256") or "").lower()
    got_sha = sha256(data)
    if want_sha and want_sha != got_sha:
        raise SystemExit("现行规则校验失败：接口 sha=%s，实际 sha=%s" % (want_sha[:12], got_sha[:12]))
    version = cur.get("version") or "unknown"
    print("现行版本：%s  %d 字节  sha256 %s" % (version, len(data), got_sha[:12]))

    try:
        idx = fetch_json(base + "/rules/archive/index.json", args.timeout)
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        idx = {"schema": "zaobao-rules-archive/1", "entries": []}
        print("提示：站点暂无归档索引（404），只同步现行规则")
    entries = idx.get("entries") or []
    print("归档条目：%d（索引 schema=%s）" % (len(entries), idx.get("schema", "?")))

    plan = [(os.path.join(target, "current.md"), data, got_sha)]
    if args.with_archive:
        for e in entries:
            name = e.get("snapshot") or ""
            if not name or "/" in name or name.startswith("."):
                print("跳过可疑条目：%r" % name)
                continue
            blob = fetch(base + "/rules/archive/" + name, args.timeout)
            h = sha256(blob)
            if e.get("sha256") and e["sha256"].lower() != h:
                raise SystemExit("快照 %s 校验失败：索引 %s，实际 %s"
                                 % (name, e["sha256"][:12], h[:12]))
            plan.append((os.path.join(target, "archive", name), blob, h))

    bad = []
    for path, blob, h in plan:
        have = read_bytes(path)
        if have is None:
            bad.append((path, "缺失"))
        elif sha256(have) != h:
            bad.append((path, "内容不一致"))

    if args.check:
        if bad:
            for p, why in bad:
                print("不一致：%s（%s）" % (p, why))
            return 1
        print("一致：%d 个文件均已是最新" % len(plan))
        return 0

    for path, blob, h in plan:
        if read_bytes(path) is not None and sha256(read_bytes(path)) == h:
            continue
        atomic_write(path, blob)
        print("写入：%s" % path)

    meta = {
        "syncedAt": datetime.datetime.now(
            datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%dT%H:%M:%S+08:00"),
        "version": version,
        "sha256": got_sha,
        "bytes": len(data),
        "archiveCount": len(plan) - 1,
        "source": base,
    }
    atomic_write(os.path.join(target, "sync-state.json"),
                 (json.dumps(meta, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print("完成：现行规则 + %d 个快照" % (len(plan) - 1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
