# 《每日枣报》规则归档索引

规则正文**只有一份现行版**，以 `rules/manifest.json` 的 `version` / `file` 为准（当前为 **V4.6**，2026-12-19 第 029 期起生效）；不要在本文件硬编码某版本为「现行」。本目录把**每个生效过的版本原样存档**，用于回溯、对比和检索；归档件只读，不参与生产。

- 机器可读索引：`rules/archive/index.json`（共 10 个快照）
- 在线地址：`https://zaobao.sdgzu.edu.kg/rules/archive/index.json`
- 现行规则入口：`https://zaobao.sdgzu.edu.kg/api/rules/current`

## 时间线（按提交时间）

| 快照文件 | 提交时间（北京） | 字节 | SHA256 前 12 | 变更要点 |
| --- | --- | ---: | --- | --- |
| `archive/2026-11-25_1320_V4.1.md` | 2026-11-25 13:20 | 41,778 | `df801937e962` | V4.1 首发；正文版本字段仍残留 V4.0 |
| `archive/2026-11-25_1327_V4.1.md` | 2026-11-25 13:27 | 42,426 | `6896617571d0` | 修正版本标识为 V4.1；新增「发布通道」强制条款 |
| `archive/2026-11-25_2219_V4.1.md` | 2026-11-25 22:19 | 43,143 | `f0e48c000d24` | 发布通道补强为三通道（资料库 / 站点 / GitHub raw）；清理测试标记 |
| `archive/2026-12-03_1701_V4.1.md` | 2026-12-03 17:01 | 44,413 | `29e545d3fff4` | 标签池收敛：单期标签 ≤24、≥12 条沿用往期 |
| `archive/2026-12-03_1811_V4.1.md` | 2026-12-03 18:11 | 46,190 | `3b844e41a8a4` | 复用期数门槛：主题标签 ≥6 个覆盖 ≥4 期、≥4 个覆盖 ≥8 期 |
| `archive/2026-12-05_1820_V4.2.md` | 2026-12-05 18:20 | 49,144 | `1a48b44f5f94` | V4.2：金句清单 goldenQuotes 改为单段「总编辑时间」editorNote |
| `archive/2026-12-14_1944_V4.3.md` | 2026-12-14 19:44 | 51,271 | `2c85e91e23ed` | V4.3：同构议题合并 + 议题句检验、同期枣评落点去重、质检 18 双维度一票否决；唯一事实源改为本文件、废弃分层拼装 |
| `archive/2026-12-18_1910_V4.4.md` | 2026-12-18 19:10 | 53,840 | `7b4e7222b47c` | V4.4：枣评单条 ≤260 字硬上限、删减法反向闸门、跨期措辞去重、质检第 23 项一票否决（第 028 期起生效）＊ |
| `archive/2026-12-18_2006_V4.5.md` | 2026-12-18 20:06 | 59,592 | `124815bf6e33` | V4.5：汇聚成条、教育观察正文化、来源就地标注 |
| `archive/2026-12-19_1725_V4.6.md` | 2026-12-19 17:25 | 61,253 | `e48e42108df6` | V4.6：新增「来源事实对应」硬规则（一票否决）；质检增至 33 项（第 029 期起生效，028 及以前不回溯） |

＊ V4.4 快照于 **2026-12-20 补档**：该版本提交（`7004833e`）当时未进入归档，本次按原文件字节原样补入并登记 `index.json`（只增不改）。

## 归档口径

1. **原样存档**：快照与当时生效的规则文件字节完全一致（SHA256 见 `index.json`），不改一个字符、不加注。
2. **命名**：`archive/YYYY-MM-DD_HHMM_V<版本>.md`，时间取该版本生效/提交时间（北京时间），可直接按文件名排序。
3. **只增不改**：已入档文件永不修改、不删除；漏档只能补入原样快照并登记索引。
4. **不入档**：临时验证标记、调试占位、`[skip ci]` 的清单刷新等非实质规则变更（例：2026-11-25 22:14 的链路验证标记版，几分钟后即回滚）。
5. **版本升级**：新版本用新文件名 `zaobao-prompt-Vx.y.md` 提交；升版时把旧版最后一稿入档，并在 `index.json` 增加条目（`rules-sync.yml` 在推送 `rules/zaobao-prompt-*.md` 时自动调用 `archive_rules.py`）。

## 怎么检索

按关键词找改动（在仓库根目录执行）：

```bash
grep -rn "期级关联" rules/archive/*.md          # 哪几版提过这个概念
grep -rln "标签池收敛" rules/archive/*.md       # 哪些版本包含该条款
```

按时间找当时规则：

```bash
sed -n '1,5p' rules/archive/2026-12-03_1701_V4.1.md
diff rules/archive/2026-12-18_1910_V4.4.md rules/archive/2026-12-18_2006_V4.5.md
```

在客户端按机器可读索引取：

```bash
curl -s https://zaobao.sdgzu.edu.kg/rules/archive/index.json
curl -s https://zaobao.sdgzu.edu.kg/rules/archive/2026-12-19_1725_V4.6.md
```

`index.json` 字段：`version` / `snapshot` / `committedAt` / `commit` / `bytes` / `sha256` / `title` / `summary` / `status`（`current` 或 `superseded`）。

## 各端同步

现行规则唯一入口：`https://zaobao.sdgzu.edu.kg/api/rules/current`（返回 `version` / `sha256` / `bytes` / `content`）。归档件不必每次拉全，需要时按上面的 URL 单取。本机离线副本：

```bash
python3 rules/sync_rules.py --dir ~/.zaobao-rules --with-archive
python3 rules/sync_rules.py --dir ~/.zaobao-rules --check
```
