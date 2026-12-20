# v2.6 本地修订说明

2026 年 12 月 20 日，以 8 月 4 日的 SEO Evidence Decision System v2.5 为底本。保留原有 Decision Record 2.3、审核约束、研究台账和第三方归属。v2.6 是本地版本号，未获原作者发布背书。原有第三方项目的署名和授权说明随相应目录保留。

## 哪些决策会改变

| 场景 | 本轮处理 | 复核依据 |
|---|---|---|
| 核心更新后出现短期波动 | 本次选择完整两周，复核重叠的反垃圾更新、节假日与部署。未结束或缺数据时暂停计算差额 | [事件、规则与一手来源](references/search-202612.md) |
| 想分析 AI 搜索流量 | 分开查询来源和范围。用总点击与总展示计算 CTR，拦截重复日期、混合来源、未确认的零和缺失聚合方式 | [离线计算](scripts/search-review.mjs) 与 [请求入口](scripts/review-cli.mjs) |
| 依靠字数、标题长度或多个 H1 判定失败 | 转为用户任务与内容审阅。先核对语言、页面角色、可见证据和真实问题。FAQ 与 HowTo 不再作为 Google 富结果交付项 | [站点审计](runtime/seo-copilot-extension/site-audit.mjs) 与 [本地搜索](runtime/seo-copilot-extension/local-seo.mjs) |
| 发现 404、跳转、noindex 或规范地址不一致 | 单次观测仅进入人工复核。核对主动下线、私有范围、抓取规则及等价落地页，不自动批改 | [修复模板](runtime/seo-copilot-extension/framework-fix-templates.mjs) 与 [内链检查](runtime/seo-copilot-extension/internal-link-graph.mjs) |
| 地图请求失败、截断或页面还没抓 | 分开展示总量、已观测数量与未知项。缺少证据时工作流不能判为通过。报告补入待核验的 P2 和 5xx 情况 | [地图诊断](runtime/seo-copilot-extension/sitemap-diagnostics.mjs)、[工作流](runtime/seo-copilot-extension/seo-workflow-tree.mjs)、[报告](runtime/seo-copilot-extension/report-builder.mjs) |
| 体验分或外链风险分较差 | 区分 URL、来源域和实验室测量。供应商分数只用于筛查，拒绝外链需要人工复核操控行为、处置风险和移除尝试 | [性能](runtime/seo-copilot-extension/pagespeed-insights.mjs) 与 [外链](runtime/seo-copilot-extension/backlink-intelligence.mjs) |
| 旧问题指向过时网址 | 用 15 条原问题核对 14 个网址，补回 3 份历史样本，重写 6 份页面简报。8 个旧址返回 404，其中 6 个有候选页，2 个未确认。另有 2 个 301、4 个 200 | [旧问题对照表](examples/december/alphane-review.json)、[简报](examples/december/alphane-briefs-v26.json) 与 [站点约束](references/alphane-policy.md) |

以上调整限定在相应模块。没有修改 Google 的排名逻辑，也没有把报告和文档变更当作算法信号。新接口通过离线工具核对，旧工作台的账号同步器仍保留原有范围。Chrome 扩展沿用原有版本字段，源码修改随本地 Skill 包标注。

## 如何使用整套资料

- **做选题**　整套工作台中的 Toolify 页面保留 7 月表格的 201 个实际产品，可按赛道和类型筛选。用近期需求、产品测试和成本复核，历史流量估算不能当作当前市场份额。
- **做交付**　获客与交付手册把 3 份服务材料整理成待核验的承诺、交付节奏和验收单。保留公开课程与 GitHub 索引。没有逐篇重审外部文章，也未修改第三方仓库。
- **做站点复盘**　先读取[快速开始](QUICKSTART.md)，按目标网站、工具审查、研究资料或效果复核选择模式。请求、响应、限制条件和审批分别保存。仅使用 Skill 包时，这些命令和示例可以独立运行。
- **核对版本**　[测试说明](TESTS-2.6.md)列出验证范围。SUMMARY、DESCRIPTION、VERIFICATION 中已标出的历史记录用于追溯旧版。涉及搜索时效、权限和本轮判断时，以此处和本版入口为准。

## 可直接给助手的任务

> 读取本目录的 SKILL.md 和 references/search-202612.md。对我给出的现有页面做只读复核，按用户任务分组，逐页写出支持证据、缺失数据、建议保留或修复的原因、如何复测和何时停止。对更新前后的变化先核对时区、完整性、搜索来源、节假日和同期上线记录。缺乏对照时仅描述变化。保留可见界面和转化路径，未经单独批准不改站、不发布。

本仓库保留可运行的衍生版本和离线样例。原始附件不入库。沿用各自的版权与授权限制，未向仓库授权任何站点或分析账号。
