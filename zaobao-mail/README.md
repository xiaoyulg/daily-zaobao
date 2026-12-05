# 每日枣报 · 邮件投递

把当天已发布的枣报，按订阅名单逐人投递。发信通道是 **Cloudflare Email Service**，
发件人 `每日枣报 <daily@zaobao.sdgzu.edu.kg>`，带独立 SPF / DKIM / DMARC。

本目录是唯一权威版本。任何客户端（本机、另一台电脑、云端定时任务）拉取本目录即可运行，
不需要手工拷贝脚本。

## 文件

| 文件 | 作用 |
|---|---|
| `deliver.py` | 主程序：读订阅者、读当日 JSON、渲染、逐人发送、写日志、自更新 |
| `render.py` | 把一期 JSON 渲染成 HTML 与纯文本邮件体 |
| `mail.env.example` | 配置模板，复制到 `~/.config/zaobao/mail.env` 后填值 |

## 快速开始（新客户端）

```bash
mkdir -p ~/zaobao-mail && cd ~/zaobao-mail
for f in deliver.py render.py mail.env.example; do
  curl -fsSLO "https://raw.githubusercontent.com/xiaoyulg/daily-zaobao/main/zaobao-mail/$f"
done

mkdir -p ~/.config/zaobao
cp mail.env.example ~/.config/zaobao/mail.env
chmod 600 ~/.config/zaobao/mail.env
$EDITOR ~/.config/zaobao/mail.env      # 填入 ZAOBAO_SUB_KEY 与 CLOUDFLARE_API_TOKEN

python3 deliver.py --check             # 应列出订阅者与验证状态
python3 deliver.py --date 2026-12-04 --dry-run   # 只渲染，不发信
```

后续代码更新不需要重新下载，直接：

```bash
python3 deliver.py --self-update
```

## 配置

配置读取顺序：**环境变量 → `~/.config/zaobao/mail.env` → 内置默认值**。
`mail.env` 是 `KEY=VALUE` 格式，`#` 开头为注释。

| 键 | 必填 | 说明 |
|---|---|---|
| `ZAOBAO_SUB_KEY` | 是 | 站点 `/api/subscribers` 的 `X-Sub-Key` |
| `CLOUDFLARE_API_TOKEN` | 跨端时推荐 | 需 `Email Sending:Write`、`Email Routing:Read`（`--ensure` 还需 Write） |
| `ZAOBAO_ACCOUNT_ID` | 否 | 默认已内置 |
| `ZAOBAO_SITE` | 否 | 默认 `https://zaobao.sdgzu.edu.kg` |
| `ZAOBAO_REPLY_TO` | 否 | 默认 `zaobao@sdgzu.edu.kg`，需在 Email Routing 里有转发规则 |

鉴权优先用 `CLOUDFLARE_API_TOKEN`。没有时回退到 wrangler 的 OAuth 凭据
（macOS `~/Library/Preferences/.wrangler/`、Linux `~/.config/.wrangler/`、Windows `%APPDATA%`），
令牌过期会自动刷新并写回，不影响 wrangler 自身登录。

**密钥不要提交进仓库。** `mail.env` 与本目录 `logs/` 均已在 `.gitignore` 中排除。

## 命令

```bash
python3 deliver.py --date 2026-12-04            # 正常投递
python3 deliver.py --date 2026-12-04 --dry-run  # 渲染但不发送
python3 deliver.py --check                      # 看订阅者与收件人验证状态
python3 deliver.py --date 2026-12-04 --ensure   # 先把收件人加入验证名单，再投递
python3 deliver.py --date 2026-12-04 --only a@b.com   # 只补发某一位
python3 deliver.py --self-update                # 从仓库同步最新脚本
```

投递结果写 `logs/deliver-<date>.json`，含 `message_id`、`queued`、`delivered`、`bounced`。

## 行为约定

- **一人一封**，不使用 `bcc`：避免订阅者互相看到地址，也避免同一地址被重复投递。
- 当日 JSON 优先从 GitHub raw 取，失败回退站点 `posts/<date>.json`；两者都失败则报“当日内容不可读”。
- 只投递已发布内容，不生成新闻、不改网站。

## 已知限制

**1. Workers Free 只能发给已验证收件地址**

未验证的地址会返回 `10208 recipient_plan_restricted`。用 `--ensure` 会把地址加入
Cloudflare Email Routing 的 destination addresses，Cloudflare 会给该邮箱发一封验证信，
**必须本人点击**后才生效。升级 Workers Paid（$5/月）可解除该限制。

**2. 新发信域容易被判垃圾邮件**

`zaobao.sdgzu.edu.kg` 是新建子域，发信信誉从零开始；`.edu.kg` 整体信任度偏低。
冷启动期的正常现象是进垃圾箱，不是发送失败。改善手段：

- 让收件人把邮件标记「非垃圾邮件」，并把 `daily@zaobao.sdgzu.edu.kg` 加入安全发件人
- 保持稳定低量发信（每天一封、固定时间），不要短时间群发
- 补齐子域 SPF：在 Cloudflare DNS 加 `TXT zaobao` = `v=spf1 include:_spf.mx.cloudflare.net ~all`

**3. 显示名用结构化地址对象，不要手写 RFC 2047**

REST 接口的 `from` 用对象 `{"address": "daily@zaobao.sdgzu.edu.kg", "name": "每日枣报"}`（Workers binding 才是 `{email, name}`）。
把 `=?UTF-8?B?...?= <addr>` 塞进字符串 `from` 会被 Cloudflare 当作字面显示名，Outlook 列表里会显示成编码串；原始 UTF-8 字符串会报 `invalid_request_schema`。

## 排障

| 现象 | 处理 |
|---|---|
| `10208 recipient_plan_restricted` | 收件人未验证，跑 `--ensure`，让对方点 Cloudflare 验证信 |
| `10001 invalid_request_schema` | `from` 格式非法：改用 `FROM_ADDR`（`address`/`name` 对象） |
| 收到但在垃圾箱 | 见上文「已知限制 2」，属冷启动信誉问题 |
| `缺少订阅密钥 ZAOBAO_SUB_KEY` | 在 `~/.config/zaobao/mail.env` 里补上 |
| 未找到 wrangler 登录凭据 | 配 `CLOUDFLARE_API_TOKEN`，或执行 `npx wrangler login` |
