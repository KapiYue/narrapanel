# 阶段 0｜真实模型验证证据目录

本目录仅用于 `validate-stage-0-real-models` 的**非生产验证**。它保存可归档的脱敏记录格式，不保存 API Key、完整授权 URL、账号资料、原始供应商响应或未脱敏用户内容。

## 目录约定

| 位置 | 用途 | 是否可提交 |
| --- | --- | --- |
| `templates/call-ledger.schema.json` | 每次实际调用的必填字段与值域 | 是 |
| `templates/call-ledger.template.json` | 一条待填写调用记录示例 | 是 |
| `templates/artifact-manifest.template.csv` | 输入、输出、证据与哈希索引 | 是 |
| `templates/human-scorecard-template.md` | 每个 run 唯一的人工评分、硬门槛与最终判定表 | 是 |
| `templates/final-report-template.md` | 阶段 0 最终脱敏报告模板 | 是 |
| `tools/stage0_text_validator.py` | 文本轨道的隔离调用、脱敏记录、结构化解析与台账写入器 | 是 |
| `tools/fixtures/stage0-text-structured-sample.json` | 无网络、无密钥的结构化输出本地样本 | 是 |
| `tools/stage0_image_validator.py` | 图像轨道的逐格隔离调用、版本化记录与指定格重试器 | 是 |
| `tools/test_stage0_image_validator.py` | 无网络、无密钥的图像桩隔离验证 | 是 |
| `runs/` | 每个真实 run 的本地脱敏记录与产物索引 | 否；默认忽略，最终报告仅引用哈希与路径代号 |

## 使用规则

1. 每一次验证创建唯一 `runId`，格式建议为 `S0-YYYYMMDD-供应商-序号`。
2. 每一次实际模型调用在调用台账中单独占一条记录；一次重试也必须是新记录，并以 `retryOfCallId` 关联原格。
3. 每个输入、输出、截图或发布快照先计算 SHA-256，再写入产物清单；报告只引用 `artifactId`、哈希与脱敏位置。
4. `simulation`, `existing_reference_image` 与 `manual_composite` 只能作为参考，`evidenceEligibility` 必须为 `not_eligible`，不得用作模型通过证据。
5. 每个 run 的质量结论只写入 `human-scorecard.md`；不得另建重复结论的技术复核文件。跨 run / 跨供应商比较只写入阶段 0 最终报告。
6. 最终结论只能由真实 API 调用、人工评分、产物清单与供应商资格材料共同支持；任何缺失均标记为未完成或资格未核实。

## 最小单元覆盖

一个完整 run 必须在调用台账、产物清单、评分表和最终报告中分别承接：

- `text_analysis`：S01/S02、B01–B07、四名人物与来源锚点；
- `storyboard`：4–8 格与情节点覆盖；
- `character_setup`：四名人物基础设定与七斤锚点；
- `image_generation`：9:16 无字画面；
- `single_panel_retry`：仅一个指定格产生新版本；
- `layout_release`：竖向排版与不可变 `ReadingRelease` 快照。

本目录的建立不代表任何模型已经调用、通过或被选为生产供应商。

## 文本调用器（任务 3.1）

先运行无网络校验：

```bash
python3 tools/test_stage0_text_validator.py
```

调用器不内置供应商端点、模型或密钥；真实调用时必须由执行环境显式提供 `STAGE0_TEXT_ENDPOINT` 与 API Key。阿里云百炼优先使用官方变量 `DASHSCOPE_API_KEY`，仅为兼容旧脚本才在其为空时读取 `STAGE0_TEXT_API_KEY`；也可用 `--endpoint` 覆盖端点。它只接受 OpenAI 兼容 JSON 请求形态，供应商特有适配应在实际调用任务前另行明确，不能静默猜测。每次调用创建 `requests/`、`responses/`、`outputs/` 和 `call-ledger.json`；写盘前会删除常见凭据字段。样本运行写入临时目录，且台账的人工结论固定为 `pending`，不构成真实调用证据。

对支持混合思考的文本模型，结构化验证请求显式设置 `enable_thinking: false`：本次只验证可解析的故事规划 JSON，不把思考链、流式分片或其额外 Token 纳入验证输入/输出。调用器拒绝覆盖既有 run/call 记录；超时或工具失败后的重新尝试必须使用新的 run ID 与 call ID。

### 任务 4.1 的本地凭据准备

仓库根目录的 `.env.example` 仅列出变量名与端点格式，不含任何密钥。执行人应复制它为 `.env.stage0.local`，填写具有对应模型推理权限的百炼 API Key；`.env.stage0.local` 受 `.gitignore` 保护，不得提交。北京兼容模式端点固定为 `https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1/chat/completions`，业务空间 ID 不参与域名拼接。

真实调用前还必须具备清单中固定的《风波》原 TXT，并在调用前复算其 SHA-256 是否仍为 `e178cc47a6f2432a532bc49ecefa3aa911c89d574a9bd078b25e371275e319dd`。调用仅使用 `SEG-FB-01` 的 1,152 字符选段，不得以其他小说或完整原文替代。账户侧需人工确认：北京地域、`qwen3.5-plus` 实际可调用、计费口径、推理授权与安全护栏。以上任一项缺失时不发送请求。

## 图像调用器（任务 3.2）

先运行无网络校验：

```bash
python3 tools/test_stage0_image_validator.py
```

调用器以 `--panel-id` 锁定一次图像调用；每个调用在 `records/CALL-xxx.json` 形成不可覆盖的独立记录，并保存请求、脱敏响应、输出文件、输出 SHA-256、版本和费用字段。真实调用取得实际费用后，可通过 `--cost-cny` 写入人民币直接费用。指定格重试必须使用新的 `--call-id` 和 `--retry-of-call-id`，并且目标 `--panel-id` 必须与原记录一致；不接受整组重生或覆盖旧图。离线 `--sample-image` 只复制本地桩图，记录为 `not_eligible` 且费用为空；它只用于验证隔离逻辑，不能作为真实模型通过证据。

通用图像调用需要显式提供 `STAGE0_IMAGE_ENDPOINT` 与 `STAGE0_IMAGE_API_KEY`（或以 `--endpoint` 覆盖端点），并采用 OpenAI 兼容的 `b64_json` 图像响应形态。阿里云万相 2.7 是明确的例外：使用 `--api-mode aliyun_wan_sync`、`STAGE0_ALIYUN_IMAGE_ENDPOINT` 与已存在的 `DASHSCOPE_API_KEY`，请求万相官方同步多模态接口；返回的短时签名图片 URL 会立即下载为本地输出，且 URL 查询参数会在脱敏响应中移除。供应商特有调用只在相应任务授权后运行。
