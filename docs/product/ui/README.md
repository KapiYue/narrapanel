# UI 设计交付索引

本目录承载 `establish-ui-design-baseline` 的设计交付物。它用于把已确认的产品范围、流程、交互规则、原型与验收项串联为可审阅的设计基线；不替代 PRD、路线图或 OpenSpec 规格，也不包含生产实现。

## 当前证据与映射

| 证据来源 | 当前路径或状态 | 本 change 中的用途 | 对应交付物 / 任务 |
| --- | --- | --- | --- |
| 产品需求文档（PRD） | [`../narrapanel-prd.html`](../narrapanel-prd.html) | 产品定义、MVP 边界、页面与状态的主依据 | 全部设计交付物；1.2、1.3、2.x、4.x |
| 产品路线图 | [`../product-roadmap.md`](../product-roadmap.md) | 阶段划分、跨端边界、首批验证页面与验收门槛 | `product-feature-map.md`、`user-flows.md`；1.2、1.3、4.1 |
| MVP 默认规则 | **仓库中未找到 `docs/product/mvp-defaults.md`** | 此 change 的 `design.md` 将其列为范围依据；在文件恢复或补充前，不将未核实内容写入设计交付物 | 1.1 已记录缺口；1.3、2.x 仅采用可访问 PRD 与路线图中的已确认规则 |
| 当前 OpenSpec 提案 | [`../../../openspec/changes/establish-ui-design-baseline/proposal.md`](../../../openspec/changes/establish-ui-design-baseline/proposal.md) | 确定设计交付范围、首批验证页面与非目标 | 本索引及全部任务 |
| 当前 OpenSpec 设计 | [`../../../openspec/changes/establish-ui-design-baseline/design.md`](../../../openspec/changes/establish-ui-design-baseline/design.md) | 确定确认规则、信息架构、跨端写入边界与设计冻结门槛 | 全部设计交付物；1.2–4.3 |
| 当前 OpenSpec 任务 | [`../../../openspec/changes/establish-ui-design-baseline/tasks.md`](../../../openspec/changes/establish-ui-design-baseline/tasks.md) | 定义本 change 的逐项实施顺序与验证要求 | 全部任务 |

## 计划交付物

下列文件在对应任务获授权后创建；未创建不代表产品能力缺失。

| 文件 | 角色 | 创建任务 |
| --- | --- | --- |
| `product-feature-map.md` | 记录 Web / Flutter 页面、模块、入口和阶段归属 | 1.2 |
| `user-flows.md` | 记录跨端主路径、写入所有权、阅读发布边界与恢复路径 | 1.3 |
| `ui-design-system.md` | 记录视觉 token、版式、组件、响应式与无障碍基线 | 2.1 |
| `ui-interaction-spec.md` | 记录全局与页面级交互规则 | 2.2–2.4 |
| `web-prototype.html` | Web 分镜工作台模拟交互原型 | 3.2 |
| `mobile-prototype.html` | Flutter App 书架模拟交互原型 | 3.3 |

## 首批验证范围

- Web：分镜与画面工作台，验证来源追溯、分镜编辑、画面版本、单格失败重试、离开保护与发布前检查；不是“句子—分镜—单图”的线性模型。
- Flutter App：书架，验证项目状态、主操作、已发布阅读版本、部分失败提示与轻量草稿边界；不覆盖 Web 的正式创作字段。

## 证据使用规则

1. 发生冲突时，优先采用可访问且已确认的 PRD、产品路线图和当前 change 的确认需求基线。
2. 缺失的默认规则恢复后，必须先核对其内容与现有基线一致，再在获得对应任务授权时纳入交付物。
3. 本目录中的原型只使用模拟数据，不连接后端，也不构成生产代码。

## 2026-11-24 文档同步状态

已确认以 V7 交互整合唯一正式 `web-prototype.html`，取消四阶段 Tab，保留整部漫画设置与版本；M1 必验 V01–V06 见交互规格第 12.7 节。正式原型已整合，用户于 2026-11-24 确认六链全部人工通过；V7 仍为参考稿。其余专项与整体 UI 验收仍未完成。
