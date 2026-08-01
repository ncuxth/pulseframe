# 问题跟踪：GitHub Issues

本仓库的需求与规格统一记录在 `ncuxth/pulseframe` 的 GitHub Issues 中。所有问题跟踪操作使用 `gh CLI`，仓库地址从已配置的 Git 远端推断。

## 约定

- 发布规格是指在 GitHub Issues 中创建一条议题。
- 读取议题时一并读取评论和标签。
- 使用 `gh issue edit` 添加或移除标签。
- 完成或拒绝议题时，附带说明后再关闭。
- 拉取请求不作为外部需求的任务分流入口。
- 后续将规格拆分为任务时，优先使用 GitHub 原生子议题和阻塞依赖。
