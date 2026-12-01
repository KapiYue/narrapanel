# Spec Delta

## Purpose

在同一个 Web 产品内提供必要运营管理能力，不建立独立管理后台。

## ADDED Requirements

### Requirement: 同一 Web 产品按权限管理
系统 SHALL 在 Web 产品内按 RBAC 向有权限用户提供用户、任务、模型配置、投诉、账户限制和审计页面，且 SHALL NOT 依赖独立管理前端。

#### Scenario: 普通创作者进入 Web
- **WHEN** 不具有运营权限的用户登录 Web
- **THEN** 系统不展示管理入口且服务端拒绝管理 API 请求

#### Scenario: 运营用户进入 Web
- **WHEN** 具有对应权限的用户登录 Web
- **THEN** 系统在同一产品导航中展示其获权管理页面

### Requirement: 高风险操作审计
管理侧的模型切换、账户限制、任务干预和投诉处理 SHALL 记录操作者、时间、对象、前后值和原因。

#### Scenario: 运营人员限制账户
- **WHEN** 有权限用户提交账户限制及原因
- **THEN** 系统执行授权校验、记录审计并返回结果
