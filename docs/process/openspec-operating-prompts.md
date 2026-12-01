# 叙漫 OpenSpec 操作指令

使用时，将方括号替换为实际内容。任何操作先遵守仓库根目录的 `AGENTS.md`、`current-task.md` 与目标 change；若有冲突，采用更严格的限制。

## A. 还没有 OpenSpec 规格：先生成 change 方案

```text
我要为叙漫 Narrapanel 新增一个 OpenSpec change。

需求主题：[一句话说明要解决的问题]
预期用户结果：[用户完成后实际获得的结果]
明确范围：[本次能力、涉及 Web / App / API]
明确不做：[本次明确排除的内容]
已有约束或决策：[产品、技术、合规、成本、兼容性]
验收信号：[可验证的用户行为或系统结果]

请先不要写生产代码，也不要修改已归档规格。

请阅读 AGENTS.md、current-task.md、docs/product/ 下的产品文档、现有 openspec/specs/ 和 openspec/changes/，然后：
1. 判断这是新能力、已有能力修改，还是应属于当前 change，并说明理由。
2. 给出建议的 kebab-case change 名称、范围、依赖、风险和不在范围的内容。
3. 仅列出会改变产品边界或数据策略、且必须由我决定的未知项；其他问题采用最小且可逆的默认值，并明确说明。
4. 停在方案层，等待我确认；不要创建或修改文件。
```

确认上述方案后，发送：

```text
我确认该 change 方案。请只创建和完善 OpenSpec 规划文件，不实施生产代码。

请遵守 AGENTS.md 和 current-task.md，为 `[change-name]` 产出：
- proposal.md：Why、What Changes、Capabilities、Impact；
- design.md：关键决策、边界、状态/数据/API 影响、替代方案与风险；
- specs/<capability>/spec.md：使用 Requirements 与 Scenarios 写出可验证行为；
- tasks.md：按可独立验收的顺序拆分，每项都有必要验证，且一次只允许实施一项；
- 必要时更新 current-task.md，使其只记录当前下一项任务。

完成后运行项目定义的 OpenSpec 严格校验和必要的文档交叉检查。停止，不实施 tasks.md 中的任何任务。
请汇报新增或修改文件、校验结果，以及等待我授权的第一项任务。
```

## B. 已有 OpenSpec 规格：只实施一个任务

```text
我已审阅并授权实施 OpenSpec change `[change-name]` 的 tasks.md 第 `[序号]` 项：

`[粘贴任务原文]`

请遵守 AGENTS.md 和 current-task.md：
- 只实施这一项；不得顺带开始下一项或扩大范围；
- 先检查该 change 的 proposal.md、design.md、相关 capability spec 与现有实现；
- 若任务前提不成立、会改变已确认产品决策、需要破坏性迁移或外部账号/付费授权，先停止并报告证据与可选方案；
- 在允许范围内修改代码、配置或文档，运行与风险相称的必要验证；
- 仅当本项完成后，才勾选这一个 tasks.md 项，并按 AGENTS.md 更新 current-task.md；
- 不提交 git、不部署、不清理数据，除非我在本次消息中明确授权。

完成后停止，并按以下格式汇报：
1. 本项结果（通过 / 未通过）；
2. 修改的文件及作用；
3. 验证命令与结果；
4. 未做事项、风险或人工验证步骤；
5. 等待我确认的下一项 tasks.md 任务原文。
```

## C. 人工验收通过后：归档当前 change，并规划下一版本

仅用于目标 change 的所有实施项完成、必要验证完成，且你已人工验收并明确通过之后。

```text
我已完成对 OpenSpec change `[change-name]` 的人工验收，并确认通过。现在授权你归档它，并规划下一版本；不要实现下一版本的任何代码。

请遵守 AGENTS.md 和 current-task.md，按以下顺序执行：
1. 只读核对该 change 的 tasks.md：确认所有应完成项均为 [x]；若有未完成项、跳过项或验证缺口，停止并逐项报告，不能归档。
2. 将该 change 按仓库 OpenSpec 约定归档，使能力规格进入主规格；不得丢失已确认的行为或验收场景。
3. 运行 OpenSpec 严格校验与必要回归检查；更新 current-task.md，说明当前 change 已归档，且没有正在实施的任务。
4. 基于 docs/product/product-roadmap.md、已归档规格、现有代码和依赖关系，只读分析下一项最适合启动的中型变更。说明建议理由、范围、非范围、依赖、风险和建议的 OpenSpec change 名称。
5. 仅在我确认第 4 步方案后，才创建下一 change 的规划文件；不得提前写实现代码。

最后汇报：归档结果、校验结果、current-task.md 当前状态，以及等待我确认的新 change 方案。
```

## 使用纪律

- “规划”与“实施”是两次独立授权；规划确认后，仍需对 tasks.md 的每一项单独授权。
- 一次只做一个可验收任务。任务未通过时，保留未完成状态，不移动到下一项。
- 影响范围、规则或验收的产品/技术文档，也应能在 OpenSpec 中追溯。
- `current-task.md` 只记录当前任务及其状态，不替代完整 PRD、任务清单或归档说明。
