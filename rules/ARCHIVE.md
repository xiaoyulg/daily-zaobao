# 《每日枣报》规则归档索引

规则正文只有一份：`rules/zaobao-prompt-V4.1.md`（现行版）。本目录把**每个生效过的版本原样存档**，用于回溯、对比和检索；归档件只读，不参与生产。

- 当前生效：**V4.1** ｜ 46,190 字节 ｜ `sha256 3b844e41…` ｜ 内容自 2026-12-03 18:11 未变
- 机器可读索引：`rules/archive/index.json`
- 在线地址：`https://zaobao.sdgzu.edu.kg/rules/archive/index.json`

## 时间线

| 快照文件 | 提交时间（北京） | 字节 | SHA256 前 12 | 变更要点 |
| --- | --- | ---: | --- | --- |
| `archive/2026-11-25_1320_V4.1.md` | 2026-11-25 13:20 | 41,778 | `df801937e962` | V4.1 首发；正文版本字段仍残留 V4.0 |
| `archive/2026-11-25_1327_V4.1.md` | 2026-11-25 13:27 | 42,426 | `6896617571d0` | 修正版本标识为 V4.1；新增「发布通道」强制条款 |
| `archive/2026-11-25_2219_V4.1.md` | 2026-11-25 22:19 | 43,143 | `f0e48c000d24` | 发布通道补强为三通道（资料库 / 站点 / GitHub raw）；清理测试标记 |
| `archive/2026-12-03_1701_V4.1.md` | 2026-12-03 17:01 | 44,413 | `29e545d3fff4` | 标签池收敛：单期标签 ≤24、≥12 条沿用往期 |
| `archive/2026-12-03_1811_V4.1.md` | 2026-12-03 18:11 | 46,190 | `3b844e41a8a4` | 复用期数门槛：≥6 个覆盖 ≥4 期、≥4 个覆盖 ≥8 期（当前） |

2026-12-04 建立本归档，当日规则内容未变，现行版仍为 12-03 18:11 的 V4.1。

## 归档口径

1. **原样存档**：快照与当时 `rules/zaobao-prompt-V4.1.md` 字节完全一致，不改一个字符，头部也不加注。
2. **命名**：`archive/YYYY-MM-DD_HHMM_V<版本>.md`，时间取该版本提交时间（北京时间），可直接按文件名排序。
3. **只增不改**：已入档文件永不修改、不删除；发现问题只追加新快照。
4. **不入档**：临时验证标记、调试占位、[skip ci] 的清单刷新等非实质规则变更（例：2026-11-25 22:14 的链路验证标记版，几分钟后即回滚）。
5. **版本升级**：新版本用新文件名 `zaobao-prompt-V4.2.md`；升版当天把旧版最后一稿入档，并在 `index.json` 增加条目。

## 怎么检索

按关键词找改动（在仓库根目录执行）：

```bash
grep -rn "期级关联" rules/archive/*.md          # 哪几版提过这个概念
grep -rln "标签池收敛" rules/archive/*.md       # 哪些版本包含该条款
```

按时间找当时规则：

```bash
sed -n '1,5p' rules/archive/2026-12-03_1701_V4.1.md   # 看版本头与修订说明
diff rules/archive/2026-12-03_1701_V4.1.md rules/archive/2026-12-03_1811_V4.1.md
```

在客户端按机器可读索引取：

```bash
curl -s https://zaobao.sdgzu.edu.kg/rules/archive/index.json
curl -s https://zaobao.sdgzu.edu.kg/rules/archive/2026-12-03_1811_V4.1.md
```

`index.json` 字段：`version` / `snapshot` / `committedAt` / `commit` / `bytes` / `sha256` / `title` / `summary` / `status`（`current` 或 `superseded`）。

## 各端同步

现行规则仍走唯一入口 `https://zaobao.sdgzu.edu.kg/api/rules/current`（返回 `version` / `sha256` / `bytes` / `content`）。归档件不必每次拉全，需要时按上面的 URL 单取。

需要在本机留一份可检索的离线副本时：

```bash
python3 rules/sync_rules.py --dir ~/.zaobao-rules --with-archive
python3 rules/sync_rules.py --dir ~/.zaobao-rules --check   # 只比对，不写入
```

脚本会校验 `sha256` 后再落盘，并写入 `sync-state.json` 记录同步时间与版本。
