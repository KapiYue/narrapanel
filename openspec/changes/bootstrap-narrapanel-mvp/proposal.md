# Proposal

## Why

叙漫需要从“仅移动端生成工具”重基线为跨端漫画创作产品：Web 负责完整创作与管理，Flutter iOS / Android 负责轻量建项、进度和阅读。现在需要先建立一条受控的 TXT 小说转 Webtoon 验证路径，同时确保第一阶段限制不成为长期数据模型上限。

## What Changes

- 建立 Web 创作端、Flutter 移动端、Spring Boot API、基础设施、文档和品牌素材的单仓库骨架。
- 固定首版产品边界、默认成本上限、失败重试与额度返还规则。
- 建立从 TXT 导入、改写、角色参考、分镜确认、无字图生成、气泡编辑、显式发布到 Webtoon 阅读的最小闭环规格。
- 建立 App 轻量项目、Web 正式创作、已发布阅读版本和跨端冲突边界。
- 建立手机号登录、作品管理、AIGC 标识、投诉反馈和账户删除的基础要求。
- 先通过用户提供的 TXT 验证最小闭环，再固化数据模型、OpenAPI 和实现级页面状态。
- 输出 PRD HTML 和路线图，其中包含 Web、Flutter App、权限内管理页面、交互状态、响应式尺寸及中国大陆合规准备项。
- 不建设独立 Web 管理后台；运营能力按权限合并到 Web 产品。
- 小米应用市场退出当前发布范围；首发渠道只保留 App Store 中国大陆与华为应用市场。

## Capabilities

### New Capabilities

- `txt-import`: TXT 文件校验、文本解码、章节识别和片段选择。
- `project-workspace`: 云端项目、原文、改写稿、快速创作与正式项目转换。
- `character-assets`: 角色、服装、场景、道具和参考资料的独立资产边界。
- `storyboard-draft`: 从用户选定片段生成、展示并编辑少量分镜草稿。
- `comic-generation`: 创建可恢复的漫画生成任务、呈现进度并处理失败与额度。
- `comic-editor-export`: 图片版本、气泡图层、发布阅读版本与导出。
- `cross-device-sync`: App 轻量草稿、Web 编辑归属、服务端同步与发布更新。
- `webtoon-library`: 保存、管理和竖屏阅读已发布的 Webtoon 作品。
- `user-account`: 游客示例、手机号登录、账户与数据删除。
- `ai-compliance`: 输入输出审核、AIGC 标识、模型信息公示和投诉反馈。
- `web-operations`: 同一 Web 产品中按权限提供用户、任务、模型、投诉与审计管理。

### Modified Capabilities

无。当前项目尚无已归档规格。

## Impact

- 新增或补齐 `apps/web`、`apps/mobile`、`services/api`、`packages/api-contract`、`infra`、`docs` 和 `openspec`。
- Web 技术栈在真实闭环前完成选型；移动端基线为 Flutter、Riverpod、GoRouter、Dio；服务端基线为 Java 17、Spring Boot 3.3.5、MyBatis、MySQL 8。
- 生产部署目标为中国大陆腾讯云、腾讯云 COS、HTTPS 域名和个体工商户主体备案。
- AI 通过供应商适配层调用境内可用于公众服务且已完成相应备案的第三方模型；首版不训练自有模型。
- 最小闭环验证后的正式数据模型和 OpenAPI 将作为后续任务产物，不在初始化阶段提前锁死。
