#!/usr/bin/env python3
"""预渲染一致性回归：比对 cloud-gen/prerender.py 与 assets/app.js 的 renderIssue() 输出。

用法：
  python3 cloud-gen/check_prerender.py [posts/YYYY-MM-DD.json]

退出码：0=一致且安全；1=不一致或含危险 URL。
依赖：Python 标准库 + 本机 node（用于执行 app.js 的 renderIssue）。
"""
import json
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRERENDER = os.path.abspath(__file__).replace("check_prerender.py", "prerender.py")


def main():
    arg = sys.argv[1] if len(sys.argv) > 1 else "latest"
    if os.path.isabs(arg) and arg.endswith(".json"):
        post_arg, date = arg, os.path.basename(arg)[:-5]
    else:
        post_arg, date = None, arg
    idx_path = os.path.join(ROOT, "posts", "index.json")
    if not os.path.exists(idx_path):
        print("FAIL: 缺少 posts/index.json")
        return 1
    idx = json.load(open(idx_path, encoding="utf-8"))
    issues = idx.get("issues") or []
    if date == "latest":
        if not issues:
            print("FAIL: 索引为空")
            return 1
        date = issues[0]["date"]
    post = post_arg or os.path.join(ROOT, "posts", date + ".json")
    if not os.path.exists(post):
        print("FAIL: 缺少 " + post)
        return 1

    ref_js = """
const fs = require('fs'), vm = require('vm');
const ctx = {
  console, setTimeout, clearTimeout,
  navigator: { userAgent: '' },
  location: { origin: 'https://zaobao.sdgzu.edu.kg', hash: '', pathname: '/' },
  localStorage: { getItem: () => null, setItem: () => {} },
  history: { replaceState: () => {} },
  fetch: () => Promise.reject(new Error('no fetch')),
  document: { getElementById: () => ({}), addEventListener: () => {}, querySelectorAll: () => [], querySelector: () => null, body: {} }
};
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(%s, 'utf8'), ctx);
let src = fs.readFileSync(%s, 'utf8');
const tail = '  loadIndex()\\n    .then(function (manifest) {';
if (!src.includes(tail)) throw new Error('app.js tail not found');
src = src.slice(0, src.indexOf(tail)) + '  globalThis.__renderIssue = renderIssue;\\n})();\\n';
vm.runInContext(src, ctx);
process.stdout.write(ctx.__renderIssue(
  JSON.parse(fs.readFileSync(%s, 'utf8')),
  JSON.parse(fs.readFileSync(%s, 'utf8')).issues, 0, []));
""" % (
        json.dumps(os.path.join(ROOT, "assets", "share.js")),
        json.dumps(os.path.join(ROOT, "assets", "app.js")),
        json.dumps(post),
        json.dumps(idx_path),
    )
    try:
        js_out = subprocess.check_output(["node", "-e", ref_js], text=True)
    except Exception as ex:
        print("FAIL: 执行 app.js renderIssue 失败：%s" % ex)
        return 1

    html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    if "<!-- PRERENDER_START -->" not in html or "<!-- PRERENDER_END -->" not in html:
        print("FAIL: index.html 缺少预渲染锚点")
        return 1
    with tempfile.TemporaryDirectory() as td:
        test_html = os.path.join(td, "index.html")
        open(test_html, "w", encoding="utf-8").write(html)
        rc = subprocess.call([sys.executable, PRERENDER, post, test_html, idx_path])
        if rc != 0:
            print("FAIL: prerender.py 退出码 %s" % rc)
            return 1
        out = open(test_html, encoding="utf-8").read()
    py_out = out.split("<!-- PRERENDER_START -->\n", 1)[1].split("\n<!-- PRERENDER_END -->", 1)[0]
    py_norm = py_out.replace(' data-prerender-date="%s"' % date, "")
    if py_norm != js_out:
        print("FAIL: prerender.py 与 app.js 输出不一致（JS %d B / PY %d B）" %
              (len(js_out.encode()), len(py_norm.encode())))
        return 1
    if 'data-prerender-date="%s"' % date not in py_out:
        print("FAIL: 缺少 data-prerender-date 标记")
        return 1
    if 'href="javascript:' in py_out.lower() or 'href="data:' in py_out.lower():
        print("FAIL: 输出含危险 URL scheme")
        return 1
    print("PASS: %s 预渲染与 app.js 逐字节一致（%d B），URL scheme 安全" %
          (date, len(py_norm.encode())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
