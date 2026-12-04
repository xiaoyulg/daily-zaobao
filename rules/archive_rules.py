#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给当前规则做一份不可变快照，并更新 rules/archive/index.json。

由 .github/workflows/rules-sync.yml 在规则变更后自动调用，也可人工执行：
  python3 rules/archive_rules.py --message "本次改了什么"
  python3 rules/archive_rules.py --dry-run

幂等：同一 sha256 已入档时只校准 current 指针，不重复写文件。
"""
import argparse
import datetime
import hashlib
import json
import os
import shutil
import sys

BJ = datetime.timezone(datetime.timedelta(hours=8))
ROOT = os.path.dirname(os.path.abspath(__file__))


def now_bj():
    return datetime.datetime.now(BJ).strftime("%Y-%m-%dT%H:%M:%S+08:00")


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default
    except ValueError as e:
        raise SystemExit("%s 不是合法 JSON：%s" % (path, e))


def dump_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def snapshot_name(updated_at, version):
    """2026-12-04T20:26:47+08:00 -> 2026-12-04_2026_V4.1.md"""
    try:
        dt = datetime.datetime.fromisoformat(updated_at.replace("Z", "+00:00")).astimezone(BJ)
    except (ValueError, AttributeError):
        dt = datetime.datetime.now(BJ)
    return "%s_%s_%s.md" % (dt.strftime("%Y-%m-%d"), dt.strftime("%H%M"), version)


def main():
    ap = argparse.ArgumentParser(description="归档当前规则快照")
    ap.add_argument("--rules-dir", default=ROOT)
    ap.add_argument("--message", default="", help="变更摘要，写入索引")
    ap.add_argument("--commit", default=os.environ.get("GITHUB_SHA", "")[:8])
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    rules_dir = os.path.abspath(args.rules_dir)
    manifest_path = os.path.join(rules_dir, "manifest.json")
    archive_dir = os.path.join(rules_dir, "archive")
    index_path = os.path.join(archive_dir, "index.json")

    mf = load_json(manifest_path, None)
    if not mf:
        raise SystemExit("找不到 manifest.json：%s" % manifest_path)
    rule_file = mf.get("file") or ""
    version = mf.get("version") or "unknown"
    src = os.path.join(rules_dir, rule_file)
    if not os.path.isfile(src):
        raise SystemExit("manifest 指向的规则文件不存在：%s" % src)

    data = open(src, "rb").read()
    sha = hashlib.sha256(data).hexdigest()
    if mf.get("sha256") and mf["sha256"].lower() != sha:
        raise SystemExit("manifest 与规则文件不一致：manifest %s，实际 %s"
                         % (mf["sha256"][:12], sha[:12]))

    idx = load_json(index_path, {
        "schema": "zaobao-rules-archive/1",
        "ruleVersion": version,
        "archiveRoot": "rules/archive/",
        "note": "每个快照为当时生效规则的原样副本（字节一致、未改写）。",
        "count": 0,
        "entries": [],
    })
    entries = idx.setdefault("entries", [])

    hit = next((e for e in entries if (e.get("sha256") or "").lower() == sha), None)
    current = {
        "version": version, "snapshot": hit.get("snapshot") if hit else "",
        "sha256": sha, "bytes": len(data),
        "committedAt": mf.get("updatedAt") or now_bj(),
        "commit": (args.commit or (hit or {}).get("commit") or "local"),
    }

    if hit:
        print("已归档：%s（sha %s），仅校准 current 指针" % (hit["snapshot"], sha[:12]))
        current["snapshot"] = hit["snapshot"]
        current["committedAt"] = hit.get("committedAt") or current["committedAt"]
        current["commit"] = hit.get("commit") or current["commit"]
        for e in entries:
            e["status"] = "current" if e is hit else "superseded"
        arch = mf.get("archive") or {}
        if (idx.get("current") == current and idx.get("count") == len(entries)
                and idx.get("ruleVersion") == version
                and arch.get("latestSnapshot") == current["snapshot"]
                and arch.get("count") == len(entries)):
            print("索引与清单均无变化，跳过写入")
            return 0
    else:
        name = snapshot_name(mf.get("updatedAt"), version)
        dst = os.path.join(archive_dir, name)
        if os.path.exists(dst):
            base, ext = os.path.splitext(name)
            i = 2
            while os.path.exists(os.path.join(archive_dir, "%s-%d%s" % (base, i, ext))):
                i += 1
            name = "%s-%d%s" % (base, i, ext)
            dst = os.path.join(archive_dir, name)
        summary = (args.message or "").strip().splitlines()
        summary = summary[0][:160] if summary else "规则更新（未提供摘要）"
        for e in entries:
            e["status"] = "superseded"
        entry = {
            "version": version, "snapshot": name,
            "committedAt": mf.get("updatedAt") or now_bj(),
            "commit": args.commit or "local",
            "bytes": len(data), "sha256": sha,
            "title": "%s 规则更新" % version,
            "summary": summary, "status": "current",
        }
        entries.append(entry)
        current["snapshot"] = name
        if args.dry_run:
            print("[dry-run] 将写入快照：%s" % name)
        else:
            os.makedirs(archive_dir, exist_ok=True)
            shutil.copyfile(src, dst)
            print("写入快照：%s" % dst)

    idx["ruleVersion"] = version
    idx["count"] = len(entries)
    idx["archivedAt"] = now_bj()
    idx["current"] = current
    mf["archive"] = {
        "index": "https://zaobao.sdgzu.edu.kg/rules/archive/index.json",
        "path": "rules/archive/",
        "count": len(entries),
        "latestSnapshot": current["snapshot"],
        "archivedAt": idx["archivedAt"],
    }

    if args.dry_run:
        print("[dry-run] index.count=%d current=%s" % (len(entries), current["snapshot"]))
        return 0
    os.makedirs(archive_dir, exist_ok=True)
    dump_json(index_path, idx)
    dump_json(manifest_path, mf)
    print("索引已更新：%d 条，current=%s" % (len(entries), current["snapshot"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
