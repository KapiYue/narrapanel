# 叙漫 Narrapanel

叙漫是一款将用户有权使用的小说内容转换为竖屏 Webtoon 漫画的跨端创作产品。Web 端承担完整创作与管理，Flutter App（iOS / Android）承担轻量建项、进度查看和沉浸阅读。

当前仓库处于 MVP 初始化阶段，范围以 `openspec/changes/bootstrap-narrapanel-mvp/` 为准。首个技术验收只覆盖工程骨架、规格文档与后端健康检查，不代表完整的小说转漫画业务已经实现。

## 目录

- `apps/web`：Web 创作与管理端（第一阶段待建立）
- `apps/mobile`：Flutter iOS / Android 客户端
- `services/api`：Spring Boot 业务 API 与 AI 编排服务
- `packages/api-contract`：最小闭环验证后再固化的 OpenAPI 契约
- `infra`：本地与生产基础设施说明
- `docs`：产品、架构、合规与验收文档
- `openspec`：规格、变更任务与验收标准
- `assets/brand`：品牌与应用市场素材

## 当前可运行项

```bash
cd services/api
mvn spring-boot:run
curl http://127.0.0.1:8080/api/health
```

期望返回：

```json
{"status":"UP","service":"narrapanel-api"}
```

Flutter SDK 尚未安装到当前开发环境，因此移动端目前只提供可审阅骨架，待安装 SDK 后执行 `flutter pub get` 和 `flutter run`。

