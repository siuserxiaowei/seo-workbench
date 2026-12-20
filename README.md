# SEO 工作台 · v2.6

给站长、产品团队和 SEO 服务团队使用的本地工具。它可以帮你决定旧页面该保留、修复还是继续观察，核对 Search Console 的数据是否可比，并把建议整理成可验收的工作。

**[完整中文教程](GUIDE.md)　·　[Skill 主文件](seo-evidence-decision-system/SKILL.md)　·　[本轮修订](seo-evidence-decision-system/CHANGELOG-2.6.md)　·　[核验范围](seo-evidence-decision-system/TESTS-2.6.md)**

## 先测能力，约 5 分钟

- **测试助手判断**　[打开工单盲测教程](practice/README.md)。用相同工单在两个新会话里分别启用、停用 Skill，按 10 项标准比较回答。下载后可双击 `practice.html` 手动计分。
- **测试工具规则**　在根目录运行 `node tools/test-skill.mjs`，验证 21 个场景，包括地图 503、AI 流量去重、数据缺日和越权发布。无需账号或网络。

## 第一次使用

1. 在 GitHub 点击 **Code → Download ZIP**，完整解压，双击根目录的 **index.html**。已经有本地仓库的用户可直接打开。GitHub 文件页只展示源码。
2. 进入 **Search Console 离线工具**。先看缺日示例，再点 **完整示例**。两次练习都无需账号、插件或安装依赖。
3. 看完数据，打开 **Alphane 链接清单**，筛选 **有候选页**。挑一条旧问题，检查候选页是否真的能解决它。
4. 需要审查自己的网站时，打开 [中文教程](GUIDE.md) 的“让 Codex 检查自己的网站”，复制任务模板并换成自己的网址和目标。

## 我该用哪一部分

| 目标 | 打开本地文件 | 你会得到什么 |
| --- | --- | --- |
| 核对两周的搜索数据 | `review.html` | 请求体、可比较性检查、结果 JSON |
| 检查旧链接 | `alphane.html` | 14 个旧址的案例、15 条原始问题和 6 份页面简报 |
| 挑选出海产品方向 | `toolify.html` | 201 条历史产品样本，可搜索、筛选和展开 |
| 做提案与项目验收 | `growth.html` | 复盘节奏和可下载的客户验收单 |
| 跟踪搜索规则 | `rules.html` | 官方出处、日期和每周复核清单 |
| 让助手处理新站点 | `seo-evidence-decision-system/SKILL.md` | 四种任务模式、证据要求、验证脚本和审批约束 |

## 命令行快速验证

在仓库根目录执行，已用 Node.js 22 验证。下列命令不联网，无需 npm install。

```sh
node tools/check-demo.mjs
node seo-evidence-decision-system/scripts/review-cli.mjs compare seo-evidence-decision-system/examples/december/synthetic-complete.json
```

完整示例的点击从 42 变为 35，展示从 840 变为 700，点击率保持 5%。这是专门生成的练习数据。真实分析还需要站点证据、同期改动、对照页与业务结果。

## 范围与来源

- 当前数据比较器专用于 **2026 年 12 月这轮更新**。使用其他日期前先阅读教程中关于自定义请求的说明。工作台不会定期刷新规则或自动登录 GSC。
- 衍生自 2026 年 8 月的 SEO Evidence Decision System v2.5，保留原有结构、研究出处与第三方许可证。v2.6 为本项目修订号。仓库公开可读。各项第三方材料沿用原授权，未授予额外的再分发许可。
- 仓库包含衍生的案例和历史产品字段，不含聊天记录、原始附件、账号密钥或真实站点分析导出。请把自己的导出文件保存在仓库之外。
- 静态网页和离线命令可单独使用。可选 Chrome 扩展权限较宽，会发出网络请求，启用前请先读教程。没有自动改站或发布功能。

详细步骤、完整样例、可复制的提示词、数据格式、插件配对与错误排查请看 **[GUIDE.md](GUIDE.md)**。本地阅读可打开 **guide.html**。
