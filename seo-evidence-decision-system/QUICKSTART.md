# v2.6 使用说明

这是从 SEO Evidence Decision System v2.5 派生的本地修订包。没有安装到任何助手，没有默认访问你的站点或 GSC。可直接使用仓库根目录的 index.html，也可用 Node.js 22 在本目录离线运行下列命令。无需 npm 安装，不要把密钥、Cookie 或个人资料写入文件。

## 查看 12 月观测

```sh
node scripts/review-cli.mjs plan web generativeAi
node scripts/review-cli.mjs rows examples/december/rows.json
node scripts/review-cli.mjs compare examples/december/synthetic.json
node scripts/verify-search-review.mjs
node scripts/verify-alphane-review.mjs
```

- plan 输出两段独立请求体。手动交给已获授权的 Search Analytics query 客户端。web、webMultimodal、discover 三选一，scope 选择 generativeAi 或 overall。使用 date 逐日，不能把按 URL 汇总的表与资源总图混用。脚本不会执行请求，也没有改写旧的常规 GSC 同步器。
- request 接受单一 JSON 请求参数。rows 接受 request、response 和 source。单次核对可用 page、date、country，搜索另支持 device。只处理无过滤、维度不重复的子集，输入 rows 的 keys 顺序要与请求一致。原始 AI 报告不带逐词与平均排名。严禁把行和当成全站总量。
- 复制 examples/december/blank.json 到自己的工作目录。填入同一资源代号，按太平洋日期填写 asOf 和已查过的官方事件截止日 eventsReviewedThrough。把两次按 date 的完整响应对象填到 before、after。每个响应都要保留实际 responseAggregationType（byProperty 或 byPage），不清楚时留空。核对器只检查输入结构，无法验证响应是否来自真实账号。确认同源、同资源、同口径后才把 confirmedSameFilters 设为 true。原始 API 响应用 api。界面导出转成相同结构后用 ui_export，逐行核实所有零值才允许该行设 zeroConfirmed 为 true。报告缺日、占位零、未完结或数据不足均不输出差额。12 月 20 日之后应重新查官方事件。没有授权时使用样本或留空。
- eligibility 输入 indexed、snippetAllowed、effectiveSearchAiIncluded 三个布尔值。未知项省略。share 读取 impressions 与原始份额区间 band，例如 40–60%。不估算未知份额。
- 本轮只提供对 2026 年 12 月这轮更新的固定窗口比较。另选日期用 request 和 rows。合成样本不代表实际网站。交付正式决策仍需运行 validate-decisions.mjs，并检查证据授权。

## 从旧版迁移

先将原包保留为只读参考。v2.6 沿用原 Skill 名称，请勿与已安装版重名覆盖。原始工具、团队和第三方材料的权利仍归各自作者。随包历史代码没有获得对外再分发许可的推定。Chrome 扩展只作为源码，需单独审查权限后再决定是否加载。历史运行说明、测试回执和审批均不自动继承。移除本副本即可回到旧版，未改站、未改用户配置。
