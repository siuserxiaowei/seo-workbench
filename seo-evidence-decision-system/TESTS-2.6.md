# 本轮验证记录

2026 年 12 月 20 日在 macOS 与 Node.js v22.23.2 上运行。63 组指定的离线命令全部返回 0。每个命令算一组，不按日志行数叠加。完整命令、工作目录、退出码和脚本 SHA-256 见[机器可读回执](verification-2.6.json)。

| 范围 | 实际检查 |
|---|---|
| Skill 和样例 | 自检、旧记录迁移、研究台账和采集回执。历史来源采用离线校验，不代表重新访问了历史文献 |
| 12 月数据 | 57 项核对覆盖窗口、范围、请求维度、占位零、空数据、重复行、聚合、未确认条件、站点控制和 CTR。用合成数据覆盖尚未到来的完整窗口 |
| 旧页面 | 对照 15 条历史问题和 6 份简报，核对 14 个旧址、候选页、语言、响应存档和审批限制。测试本身不联网，公开页面观测另见 [12 月 20 日快照](examples/december/alphane-observations.json) |
| 运行时 | 55 个登记的验证脚本，以及框架保护和来源校验 2 组独立测试。覆盖抓取与地图、缺数处理、站点用途、内链、性能、外链、内容、工作流、报告与导出等 |
| 整套工作台 | 网页另用本地 Chrome 的 1280 和 390 像素宽视口检查，验证网址筛选、示例、错误输入、文件导入、模板与报告下载。这部分不计入 63 组命令 |

## 未覆盖的范围

原运行时登记了 68 个验证入口。本轮没有运行全部入口，以下 13 个未纳入上述 63 组。

`verify-agent-review.mjs`, `verify-browser-render.mjs`, `verify-chrome-cdp-lifecycle.mjs`, `verify-gsc-service-account-sync.mjs`, `verify-javascript-renderer.mjs`, `verify-network-target-policy.mjs`, `verify-render-truth.mjs`, `verify-secret-vault.mjs`, `verify-seo-data-connectors.mjs`, `verify-seo-evidence-collector.mjs`, `verify-site-crawler.mjs`, `verify-verification-center.mjs`, `verify-workbench.mjs`

没有加载真实扩展、启动长期后台服务或使用真实账号取数。没有验证任何网站的排名、点击、引用、转化或营收改善。旧测试中的演示数字不得视为线上结果。离线检查期间禁用网络，写入范围限定在临时目录。仅在独立的公开页面检查中访问了站点和官方资料。

## 快速复验

从本目录运行以下命令，第一项检查搜索数据，第二项对照网址存档，第三项显示待观察结果。

```sh
node scripts/verify-search-review.mjs
node scripts/verify-alphane-review.mjs
node scripts/review-cli.mjs compare examples/december/synthetic.json
```
