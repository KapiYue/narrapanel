# Spec Delta

## Purpose

定义 App 轻量建项、Web 正式创作、服务端同步和冲突处理，保证跨设备不会覆盖创作数据。

## ADDED Requirements

### Requirement: App 轻量建项
Flutter App SHALL 支持使用项目名、粘贴文本或 TXT 和固定风格创建云端草稿，并 SHALL 显示创建与同步结果。

#### Scenario: App 创建成功
- **WHEN** 已登录用户提交合法的轻量项目信息
- **THEN** 系统创建云端草稿且 Web 可继续处理

### Requirement: Web 正式创作归属
Web 首次进入正式创作后 SHALL 成为第一阶段创作字段的唯一写入端；App SHALL 只读展示创作摘要、任务和已发布结果，不得覆盖分镜、图片或气泡。

#### Scenario: App 打开已进入创作的项目
- **WHEN** 项目已经由 Web 开始正式创作
- **THEN** App 隐藏或禁用冲突编辑操作并说明需前往 Web 编辑

### Requirement: 服务端版本与冲突
所有跨端写操作 SHALL 携带服务端版本或等效并发条件；版本过期时系统 SHALL 拒绝静默覆盖并返回可恢复的最新状态。

#### Scenario: 使用过期版本保存
- **WHEN** 客户端基于过期项目版本提交修改
- **THEN** 系统拒绝覆盖、返回冲突提示和最新版本
