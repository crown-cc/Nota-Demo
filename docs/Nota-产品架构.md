# Nota 产品架构与开发设计（Part B）
本文用于 Nota Part B 实践设计，目标是在 48 小时内交付可体验、可验证的产品闭环。
本文是开发基线，描述目标实现；文中计划的模块、脚本和配置尚未全部落地，不代表当前仓库已具备相应能力。实施时同步记录实际依赖版本与验证结果。
## 1. 产品定位与边界
Nota 是个人语音便签与行动助手：记录一句话，保存原文，整理重点，并把明确的行动落实成可管理的待办和提醒。
第一版支持文字输入、浏览器录音与音频文件上传，统一进入一个收件箱和一条可追溯的处理链路。提供真实登录或预置演示账户的服务端会话；额度归属于稳定 user_id，不能通过刷新或更换浏览器存储重新获得。
首版包含：便签、摘要、待办、站内提醒、历史检索、执行轨迹、每日额度。暂不做支付、团队协作、外部日历写入、原生 App、实物硬件和离线模型。Pro 作为账户权益预留，不把模拟升级按钮当作支付完成。
产品承诺是“帮你记录和跟进”。创建提醒不代表已经邀请联系人；站内通知不承诺手机后台推送。
## 2. 页面与交互
桌面布局采用左侧导航、中间便签列表、右侧详情；窄屏采用列表到详情的单列导航。
| 页面 | 核心内容 | 关键行为 |
| --- | --- | --- |
| 收件箱 | 输入框、今日额度、按时间排列的便签 | 提交、查看处理进度、失败重试 |
| 便签详情 | 原文、摘要、待办、提醒、执行记录 | 完成待办、编辑或取消提醒、回答澄清 |
| 待办 | 未完成与已完成列表 | 完成、编辑、跳转来源便签 |
| 提醒 | 待触发、已触发、已取消 | 查看提醒时间与时区、取消 |
| 历史问答 | 问题、回答、来源摘录 | 点击原始便签核对 |
| 设置 | 用户时区、Free 额度规则、设备占位 | 查看权益和规则 |
用户提交后立即看到便签原文与持久化状态；关闭页面不会取消任务。详情展示“排队→整理→调用工具→完成”，工具执行记录来自实际事件。局部失败直接标明已完成和未完成的动作，不把全部结果展示成成功。
例如“明天下午三点提醒我给张总发报价”：系统创建待办与提醒，详情显示解析后的绝对日期、时区和结果。若只说“明天提醒我”，先保存便签并询问具体时间，不能随意补一个时间。
## 3. 总体结构
采用 React + Vite、NestJS、TypeScript、pnpm、PostgreSQL 技术栈。API 和 Worker 使用同一代码库与镜像，同进程运行。首版通过 PostgreSQL 任务表领取工作，不额外引入 Redis。
```mermaid
flowchart TD
  Web[React + Vite 网页] --> API[NestJS API：身份、便签、额度]
  App[未来 App] -.同一业务 API.-> API
  Hardware[未来硬件] -.设备认证与录音上传.-> API
  API --> DB[(PostgreSQL)]
  API --> Events[SSE：持久化事件重放]
  Events --> Web
  Worker[任务 Worker] --> DB
  Worker --> ASR[百炼同步流式转写]
  Worker --> Agent[Nota Agent：受限工具循环]
  Agent --> LLM[支持工具调用的模型]
  Agent --> Tools[待办、提醒、历史检索工具]
  Tools --> DB
  Scheduler[提醒扫描器] --> DB
  DB --> Notifications[站内通知]
  Audio[本地卷 音频存储] -.音频引用.-> DB
```
SSE 只负责展示，不承担任务生存期。任务、工具动作和最终状态均存数据库；Worker 重启后可恢复。接口返回 202 与 operation_id，客户端再订阅事件和查询快照。
## 4. Agent 职责和执行边界
使用一个 Nota Agent，通过受限工具循环完成便签整理与行动执行。模型负责语义理解与工具选择；身份、权限、额度、参数校验和执行去重由确定性代码负责。
| 工具 | 职责 | 约束 |
| --- | --- | --- |
| save_note_summary | 保存结构化摘要与标签 | 仅当前便签；校验 schema |
| create_todo | 创建待办 | 自动注入 user_id 和 source_note_id |
| create_reminder | 创建站内提醒 | 必须含绝对时间、有效时区与来源语句 |
| search_notes | 检索本人历史 | 后端强制用户过滤、条数和时间范围限制 |
| ask_user | 保存澄清问题并暂停 | 保存续接上下文，不占用 Worker 等待 |
所有录音和历史文本按用户数据处理，不能覆盖系统规则。历史回答返回 note_id 与原文摘录；无可靠依据时明确未找到。首版先按日期与关键词检索，不为千条个人便签提前引入向量数据库；中文用显式的子串匹配等可解释方案，不能假定 PostgreSQL 默认分词能做好中文检索。
模型请求携带服务端参考时间、账户时区和便签记录时间。历史补传语音中的“明天”应基于记录时间解释，并展示解析结果。涉及第三方发送消息、邀请或支付的未来工具需要独立权限与确认流程。
### 可恢复工具执行
1. 在执行写工具前持久化 action：工具名、规范化参数、来源、稳定 action_id。
2. 本地业务写入、action 成功状态及结果在同一数据库事务中提交。
3. action_id 是待办或提醒的唯一来源键，重复执行返回已有结果。
4. 重启后优先恢复已存动作，读取成功结果，续接保存的模型消息；不从零重新规划已经执行过的动作。
5. 同一 operation 还按规范化语义键识别模型重新提出的相同行动。用户明确要求两个相似动作时保留独立动作标识。
6. Worker 用租约和递增 fencing token 领取任务；每次状态或业务提交都核验 token，避免过期 Worker 在新 Worker 接管后继续写入。
外部工具不能靠本地数据库事务保证恰好一次；后续接入时使用对方幂等键、outbox 和状态核对。执行结果不确定时进入待核对状态，不盲目重发。
## 5. 额度：一次用户操作对应一次额度
明确产品规则：Free 按 Asia/Shanghai 自然日每天 10 次 AI 操作，界面显式说明。用户时区用于提醒，不影响计费日。整理便签和历史问答均计次；查看、编辑、完成待办与接收提醒不计次。一次操作内的多个模型回合、工具调用、系统重试和澄清续接均不额外计次。
额度状态采用 reserved、committed、released。定义 used 为当日 reserved + committed；始终满足 used ≤ 10。服务端不可恢复失败且没有产生任何有效结果或写入副作用时释放；已有有效结果或部分动作时保留扣次，续跑不另扣。原文始终保留。
提交请求携带客户端生成的 Idempotency-Key。唯一约束为 (user_id, idempotency_key)，另保存 payload_hash：相同 key、相同内容返回原 operation，不同内容返回冲突。
同一事务内完成：建立 operation → 锁定用户当日额度行 → 判断 used < limit 并增加 used → 写 reservation → 写任务和首条事件。事务回滚则全部不生效。先检查用户操作唯一键，再扣额度，避免重复请求重复预占。事务提交后才向客户端返回成功接收。
完成或退款通过 reservation 状态条件更新，确保释放至多一次。跨零点退款归还原 reservation 的 bucket_day；幂等重放即使跨天仍返回原操作。不能仅依据“超时”退款，因为任务可能正在执行；恢复器先核对任务租约、已存结果及副作用。
## 6. 处理状态和事件
```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> transcribing: 音频输入
  queued --> processing: 文字输入
  transcribing --> processing
  processing --> waiting_input: 缺少关键信息
  waiting_input --> processing: 用户补充，同一 operation
  processing --> succeeded
  processing --> partial: 部分动作已完成
  processing --> failed: 无有效结果
  transcribing --> failed
  partial --> processing: 恢复未完成动作
  failed --> queued: 安全重试
```
技术重试不创建新操作。已释放额度的失败操作，用户显式重试时须重新通过额度预占；与 Worker 续跑、waiting_input 续接区分。等待澄清应有期限，过期按已有结果与动作决定提交或释放预占。
事件表记录 operation_id、递增 seq、type、公开 payload 和时间。SSE 用 Last-Event-ID 重放，页面重开读取快照并补齐事件。展示工具参数、执行结果、耗时、状态；不展示模型私有推理、密钥或原始供应商异常。
模型超时、429、5xx 按有界退避重试；参数错误交给模型修正，鉴权错误直接终止。用户可停止操作，停止后保留原文和已完成动作；遇到技术错误返回可理解且可恢复的状态，不继续盲目重试。
## 7. 核心数据
采用关系表承载需要并发约束的状态，模型消息和工具结果等弹性内容可用 JSONB。额度、任务和工具动作独立存储，以支持事务约束、局部更新与故障恢复。
| 表 | 主要字段 / 约束 |
| --- | --- |
| users / sessions | 稳定身份、时区、账户权益、服务端会话 |
| notes | user_id、原文、输入类型、记录时间、摘要、归档状态 |
| operations | user_id、note_id、类型、状态、幂等 key、payload_hash、保存的执行上下文 |
| usage_buckets | (user_id, bucket_day) 唯一、used、limit |
| usage_reservations | (operation_id, charge_attempt) 唯一、bucket_day、额度状态；每个 operation 至多一条有效预占 |
| jobs | operation_id、阶段、attempt、lease_until、fencing_token、next_attempt_at |
| tool_actions | operation_id、action_id、参数、语义键、状态、结果 |
| todos | user_id、source_note_id、title、status、due_at、source_action_id 唯一 |
| reminders | user_id、source_note_id、remind_at、timezone、status、source_action_id 唯一 |
| notifications | user_id、reminder_id 唯一、正文、read_at |
| operation_events | (operation_id, seq) 唯一、类型、公开数据 |
提醒扫描器领取到期记录，在同一事务内创建唯一通知并更新提醒状态。页面关闭时仍会生成通知，重新打开可查看；浏览器桌面通知仅作为可选展示渠道。
未来硬件使用 devices 与 device_bindings 历史绑定表。解绑结束旧绑定，重新绑定生成新 binding_id；录音创建时固化所属 user_id 与 binding_id，不能根据设备当前主人反查历史录音归属。设备密钥和用户会话分别认证。
## 8. API 和代码结构
主要 API：POST /notes、POST /queries、GET /notes、GET /notes/:id、GET /operations/:id、GET /operations/:id/events、POST /operations/:id/reply、POST /operations/:id/retry、GET /usage、GET/PATCH /todos、GET/PATCH /reminders、GET /notifications。所有读写均从服务端会话取用户身份，并验证资源归属。
```text
apps/
  web/                 # React + Vite：收件箱、详情、待办、提醒
  backend/src/
    auth/              # 用户会话
    notes/             # 便签与历史查询入口
    operations/        # 状态机、任务领取、恢复、事件
    quota/             # 事务预占与结算
    agent/             # 工具循环、模型适配、上下文
    tools/             # 摘要、待办、提醒、检索、澄清
    reminders/         # 到期扫描、通知
    db/                # migrations 与数据库访问
packages/
  contracts/           # DTO、事件和工具 schema
```
## 9. 验收与交付优先级
P0：真实身份与数据隔离、文字到摘要和实际动作、额度、持久化与恢复、README、环境模板和演示视频。
P1：录音与音频上传、ASR、执行轨迹、历史问答、评估样例、界面体验。语音属于核心计划功能，先打通文字链路再接入。P2：硬件模拟协议、App。
关键验证：
- 同用户当日并发提交 50 个不同操作，只接收 10 个；数据库 used 与 reservation 一致。
- 同 key 并发提交 50 次，只生成一个 operation、一次预占和一组副作用；不同内容复用 key 被拒绝。
- 工具写入后模拟进程崩溃，恢复后待办与提醒数量不增加。
- Worker 租约过期后接管，旧 Worker 的业务提交被 fencing token 拒绝。
- 额度释放请求重复执行、跨日退款、额度满后澄清续接均符合规则。
- 页面断线重连、服务重启后可恢复状态和执行记录。
- 两账户不能通过修改 ID 查询对方便签、事件、待办或工具结果。
- 模型评估覆盖无行动、多个行动、时间歧义、历史无结果、工具失败和记录中的恶意指令；分别评估工具选择、参数、事实依据与重复副作用。
3 分钟演示：输入一句话→看到实际工具执行→查看待办和提醒→历史提问并点击来源→展示并发与幂等测试结果。演示与自动测试都使用可核对的真实持久化结果。
## 10. 开发前确定的实现规则
### 基础交付对应关系
| 题面要求 | 实现与提交证据 |
| --- | --- |
| 网页与 Python / Node.js 后端 | React + Vite 网页、NestJS Node.js API 与 Worker；提供本地启动与数据库迁移命令 |
| 文字或语音到摘要与待办，并实际办事 | 文字、录音与音频上传统一处理；持久化摘要、真实待办和可到期触发的站内提醒 |
| Agent 自主选择至少两个工具 | 使用真实支持 function calling 的模型；按输入自主调用 create_todo、create_reminder 等工具，不在业务代码中按关键词代选 |
| 每日 10 次且能证明准确 | PostgreSQL 事务与唯一约束；提供真实数据库上的并发、重试、跨日及重启验证 |
| README | 包含运行步骤、模型配置、测试命令、额度语义；架构与关键取舍单独控制在 300 字以内 |
| 环境模板与密钥管理 | 提交 .env.example；真实密钥仅在后端环境中读取，不进入 Git 或前端构建产物 |
| 3 分钟以内演示视频 | 提交可访问的视频链接或文件，展示实际模型调用与工具副作用 |
| GitHub 仓库链接 | 提交前从干净检出验证安装、迁移、启动和测试流程 |
### 首版固定选择
- 身份：预置两个演示账户，使用密码登录和服务端会话；不做注册、找回密码与第三方登录。预置凭据由本地环境配置，不写入源代码。
- DeepSeek 默认 deepseek-flash 非思考模式，适配层使用 AI SDK，凭证由后端加载。
- 本地运行：提供 .nvmrc、固定包管理器版本、PostgreSQL Compose 配置、迁移与账户初始化命令，以及分别启动网页、API、Worker 的脚本。初期即固定并验证版本。
- 暂不设置录音时长、文件大小、正文长度和 Agent 固定回合上限。每日 10 次保留为题目要求；网络超时、租约、退避是可配置运行机制。供应商输入规格和模型上下文窗口属于实际技术边界，适配层需明确反馈，不宣称无限处理能力。
- 提醒：到期扫描间隔 5 秒；正常运行下以到期后 10 秒内生成站内通知为验收目标，服务停机期间的到期提醒重启后补发一次。
- 便签与额度分离：先幂等保存原文，再提交 AI 操作；额度不足时保留未处理便签，返回明确的额度错误，不建立可执行任务。保存便签不扣次。
- 重试账本：失败操作释放预占后，显式重试使用递增 charge_attempt 建立新预占；旧记录保留。重试接口同样接收幂等 key，额度预占与重新排队在同一事务完成。不能覆写旧计费日或只依赖 operation_id 唯一约束。
- 完成判定：完成便签整理前必须具有通过 schema 校验的摘要；明确行动必须有成功工具结果或明确的待澄清/失败状态。普通记录允许没有待办，不为凑工具数编造行动。历史问答使用独立结果 schema，不强制保存便签摘要。
- 额度提示：显示当日剩余额度、刷新时区及是否包含处理中预占；额度不足、等待澄清、部分完成和系统失败都有可操作的页面状态。
### 实施顺序
1. 工程骨架、环境模板、数据库迁移、登录与两个账户隔离。
2. 便签保存、操作提交、额度事务；先通过并发与幂等数据库测试。
3. Worker 与真实模型工具循环，贯通摘要、待办、提醒和完成判定。
4. 页面收件箱与详情、站内提醒、执行事件与断线恢复。
5. 故障恢复验证、README、干净环境启动验证和演示录制。
6. 接入录音、音频上传与 ASR，验证语音到动作的全链路；增加历史问答、评估样例，再考虑其他客户端。
完整笔试还需单独提交 Part A 文档；它要求独立完成，不由本文替代。T13 选答，T18 二选一，并按题面准备相应架构图与时序图。
## 11. 技术选型与工程约定
### 技术栈
| 层次 | 选择 | 用法与理由 |
| --- | --- | --- |
| 运行时 | Node.js 22、TypeScript strict | 网页与后端统一语言；初始化时验证框架兼容性，将具体 Node 补丁版本写入 .nvmrc |
| 工程管理 | pnpm workspace | apps/web、apps/backend、packages/contracts；根 packageManager 固定版本，提交 pnpm-lock.yaml |
| 网页框架 | Vite + React Router | 页面路由与布局；业务 API 和模型执行集中在 NestJS |
| 样式与组件 | Tailwind CSS + Radix UI + Lucide | Tailwind 实现响应式布局与设计变量；Radix 处理弹窗等交互原语，Lucide 提供图标 |
| 网页数据 | TanStack Query + 原生 fetch | 管理列表、详情、更新与失效刷新；输入框和弹窗采用 React 本地状态，首版不加全局状态库 |
| 后端框架 | NestJS + Express adapter | 按领域划分模块，API 与 Worker 共享服务；分别使用 HTTP 启动入口和 application context |
| 数据访问 | TypeORM + pg | 常规实体访问与 migrations；额度、任务领取等关键操作使用参数化 SQL 和显式事务 |
| 数据库 | PostgreSQL 16 | 关系约束、JSONB、行锁、部分唯一索引与任务领取；开发及测试使用真实 PostgreSQL |
| 参数与协议 | Zod | packages/contracts 定义 DTO、事件及工具参数 schema；后端运行时校验，前端复用类型 |
| 模型接入 | Vercel AI SDK + OpenAI-compatible provider adapter | 统一模型调用与工具 schema；提供方是否兼容及是否支持工具调用由真实请求验证 |
| Agent 调度 | 应用层显式逐回合循环 | 每轮保存模型消息、tool call 和执行结果；AI SDK 负责模型协议，不承担任务持久化和恢复 |
| 后台任务 | PostgreSQL jobs + Worker 轮询 | 事务领取、租约、续租、fencing token、退避；首版不部署 Redis/BullMQ |
| 实时展示 | HTTP SSE + EventSource | 同源 Cookie 认证，持久化事件重放；断线不取消任务 |
| 定时提醒 | Worker 内扫描器 | 每 5 秒扫描到期提醒；数据库锁与唯一键避免重复通知 |
| 时间处理 | Luxon + PostgreSQL timestamptz | IANA 时区与日界线换算；数据库存绝对时刻，另外保存用户时区 |
| 登录 | HttpOnly Cookie + 数据库会话 | 预置账户；密码使用 Node crypto.scrypt 加盐派生，数据库仅保存派生值与盐 |
| 日志 | nestjs-pino / Pino | 结构化 request_id、operation_id、action_id、耗时和错误码；正文与密钥不进入常规日志 |
| 自动验证 | Vitest + Supertest + Playwright | 领域逻辑、真实数据库/API 集成测试、关键浏览器流程 |
| 本地与部署 | Docker Compose；生产入口 Caddy | PostgreSQL 与服务编排，持久化数据卷；生产同源 HTTPS 与 SSE 代理 |
除 PostgreSQL 主版本与 Node 主版本外，依赖的精确版本在工程初始化时统一验证后锁定，不把“latest”作为可复现版本。后续版本更新必须经过 type-check、build 和相关测试。
Agent 使用 DeepSeek deepseek-flash，语音识别独立接入阿里云百炼。ai_settings.text_model 必须配置为实际可用且支持工具调用的模型 ID；不得猜测名称，也不提供静默模拟回退。供应商专有的消息续接字段由后端适配层保留，不传给浏览器。
### 前后端边界与协议
- 浏览器使用同源 /api，开发由 Vite 转发，生产由 Caddy 转发。
- 创建便签与启动整理明确分开：POST /notes 保存原文，POST /notes/:id/operations 幂等创建整理操作；POST /queries 创建历史问答操作。其余第 8 节接口均挂在 /api/v1 下。
- 列表使用游标分页；时间字段传 ISO 8601，标识符使用 UUID，分页默认 20 条、最多 100 条。正文暂不添加人为长度上限。
- 错误返回 { code, message, requestId }。额度不足为 429 + QUOTA_EXCEEDED，频率限制使用独立 RATE_LIMITED；幂等冲突为 409，未认证为 401，跨用户资源按 404 处理。
- POST/PATCH/DELETE 检查可信 Origin 并要求 CSRF token；Cookie 设置 HttpOnly、SameSite=Lax，生产启用 Secure。会话 token 用高熵随机值，数据库仅存 token 哈希；退出立即撤销会话。
- 账户切换或退出时关闭 SSE、清空 Query 缓存及账户相关本地草稿；过期请求结果不能写回新账户界面。
- SSE 发送 id、event、data，事件 ID 为 operation_id:seq；首次连接先拉快照，以快照的 last_seq 补齐后续事件。刷新页面可传 after_seq，自动重连使用 Last-Event-ID；服务端校验二者属于当前操作。
- SSE 每 15 秒发送心跳；代理关闭响应缓冲。事件归档后，旧游标请求返回明确的需重取快照状态，客户端重取快照再订阅。
- 事件 DTO 是公开字段白名单，与数据库模型消息分离。工具结果、最终答案和业务状态都从实际执行结果产生。
### 数据库与任务实现
- TypeORM 禁止 synchronize；所有结构与索引变更通过 migration。业务事务中的仓储和 SQL 必须使用同一 transaction manager。
- 幂等插入使用指定冲突键的 INSERT ... ON CONFLICT DO NOTHING，并读取既有记录核对 payload_hash。不能在 PostgreSQL 事务中捕获唯一约束异常后继续使用已失败的事务。
- usage_buckets 增加 used >= 0、limit >= 0 和 used <= limit 约束；Pro 操作不受 Free 的 10 次上限限制，其权益分支由服务端判断。
- usage_reservations 对 operation_id 建立 status = reserved 的部分唯一索引。重新预占前锁定 operation 并检查既有 committed 结果；已扣次操作续跑不能再次扣次。
- 所有额度入口保持相同锁顺序：operation → usage_bucket → reservation。使用数据库时钟决定计费日与租约，不使用浏览器时间。
- jobs 用短事务 SELECT ... FOR UPDATE SKIP LOCKED 领取，立即提交后才请求模型。默认租约 90 秒、每 20 秒续租；业务提交时锁定 job 并验证持有者、租约有效性与 fencing token。
- 不在数据库事务中等待第三方网络。模型返回的工具调用先落库，再执行；执行本地副作用时同事务写入结果与公开事件，故障后从保存的调用与结果恢复。
- 待办与提醒以 source_action_id 唯一约束作为最终去重保障。语义键只用于同一操作中识别重复提议，不跨用户或跨便签合并行为。
- 操作事件序号通过锁定 operation 行并递增计数分配，不使用并发不安全的 MAX(seq) + 1。
- 常用索引覆盖 notes(user_id, created_at, id)、todos(user_id, status)、reminders(status, remind_at)、jobs(status, next_attempt_at) 与 operation_events(operation_id, seq)。
- 首版到期提醒与通知落库在同一事务完成；未来需要外部推送时，再增加与业务事务共同提交的 outbox。消费者仍需幂等，不把 outbox 当作恰好一次投递保证。
### 环境配置
应用凭证仅存在 apps/backend/.env。数据库连接由运行环境注入，开发默认连接本地 nota_builder。模型、执行预算、节假日和单价存于 ai_settings 与 model_prices。部署密钥独立存于 deploy/.env。客户端仅访问同源 /api。

### 运行、测试与部署约定

pnpm dev 启动 Web 和 NestJS，后端自动迁移。pnpm test 使用独立 nota_test 库，pnpm test:browser 验证浏览器草稿恢复。pnpm test:live 与 pnpm evaluate 会请求付费模型。

开发机运行 bash deploy/build-release.sh。Caddy 直接托管静态资源，API 和 Worker 同进程运行。第三个容器为 PostgreSQL。/api/health 探测数据库。
### 官方实现参考
- [AI SDK 工具定义与调用](https://ai-sdk.dev/docs/foundations/tools)：模型工具协议、schema 与工具结果回传。
- [TypeORM 事务](https://typeorm.io/docs/advanced-topics/transactions/)：事务 manager 的使用边界。
- [Vite](https://vite.dev/) 构建 Web 静态资源。
## 12. 核心功能技术选型补充
| 功能 | 选型 | 实现边界 |
| --- | --- | --- |
| 浏览器录音 | getUserMedia + MediaRecorder | HTTPS/localhost 获取权限；探测 MIME 支持，保存实际容器类型；支持停止、试听、取消、提交 |
| 文件上传 | 原生 FormData + NestJS multipart 流式处理 | 文件流写入私有存储，不整体读进 API 内存；分片编号与上传状态支持断线补传 |
| 录音草稿 | IndexedDB | 保存录音分片及上传状态；成功提交后清理。按用户隔离，退出清理；浏览器配额或回收仍可能导致草稿不可用 |
| 音频存储 | 本地文件与 Docker Volume | 服务端鉴权、Range 与下载 |
| 音频探测/转换 | ffprobe + FFmpeg（Worker 镜像内） | 根据 ASR 支持规格按需转换；原音频与转写用衍生音频分别保存，以参数数组调用进程 |
| 语音转写 | 百炼 qwen-audio-3.1-asr-flash | 北京地域，服务端直传，分段检查点与 SSE |
| 摘要与行动理解 | DeepSeek deepseek-flash | 非思考模式；文字和转写文本使用同一 Agent，模型自主调用工具 |
| 工具运行时 | AI SDK + Zod + 应用层持久化循环 | 工具执行权限、参数校验、稳定 action_id、结果保存与恢复由后端实现 |
| 历史查询 | PostgreSQL 用户过滤、时间范围、关键词匹配 | 返回原始 note_id 和引用摘录；按需分批读取，避免把全部历史一次塞进模型 |
| 长内容处理 | 持久化分段转写/阅读与分层摘要 | 按实际模型窗口分段；保留段落定位，动作提取与去重跨段归并，不将技术分段当作用户配额次数 |
| 待办管理 | NestJS 领域服务 + PostgreSQL | 创建、编辑、完成、查看来源；手工操作不消耗 AI 次数 |
| 提醒与通知 | Worker 到期扫描 + PostgreSQL 通知表 | 绝对时间和时区同时保留；修改/取消与领取触发在数据库内协调；站内通知可读后标记 |
| 历史问答 | 同一模型 + search_notes 工具 | 查询也走 operation 与额度账本；回答必须有来源或说明无结果 |
| 实时进度 | 持久化 operation_events + SSE | 展示上传、转写、模型、工具和完成状态；快照恢复和事件续传 |
| 评估与故障恢复 | Vitest / Supertest / Playwright + 真实模型评估脚本 | 区分模拟测试、数据库可靠性验证与真实模型效果，不混淆通过结论 |
百炼北京地域同步转写采用 [Qwen Audio ASR HTTP API](https://help.aliyun.com/zh/model-studio/qwen-audio-asr-http-api)。服务端验证工作空间域名，拼接原生多模态 generation 路径，Bearer 鉴权。FFmpeg 每片约 285 秒，单声道 16 kHz、48 kbps。SSE 返回累计文本，句子按编号替换，时间戳按实际片起点平移。分片内保留说话人编号，负数表示未标定，不推断跨片身份。

浏览器使用 IndexedDB 保留草稿和上传键。audio_files 按用户和 UUID 存储原件元数据，audio_parts 以文件与片序唯一保存识别结果。复用完成的片，手动修订保留原文。删除后立即拒绝读取，后台清理文件和片记录。

ai_requests 按实际请求建立唯一 ID。每次领取任务生成 run，同一操作沿用 jobs.id。请求开始时保存模型价格快照，终态更新只生效一次。失败、系统重试、澄清和缓存命中按供应商实际返回记录。操作视图从请求聚合，工具次数从检查点读取。产品额度按操作独立结算。请求结果未持久化前崩溃时，用量可能未知，不推算为零。

详细契约见 [运行说明](运行.md)。
## 13. 全产品架构闭环
下图包含核心计划功能及未来客户端接入。实线为核心处理链路，虚线为扩展接入或运维反馈。首版提醒交付渠道是站内通知，App、硬件、外部日历与手机推送属于预留扩展。
```mermaid
flowchart TB
  subgraph Clients[用户入口与产品界面]
    Login[登录 / 账户切换 / 时区设置]
    Text[文字输入]
    Record[浏览器录音 / 试听 / 本地草稿]
    Upload[音频文件上传 / 断线补传]
    Inbox[收件箱 / 便签详情 / 原音回听 / 原文修订]
    TodoUI[待办列表 / 编辑 / 完成]
    ReminderUI[提醒列表 / 编辑 / 取消]
    QueryUI[历史问答 / 点击来源]
    NoticeUI[通知中心 / 未读 / 已读]
    UsageUI[今日额度 / 处理中 / 重试与停止]
  end
  subgraph Edge[接入层]
    Proxy[Caddy HTTPS / 同源 API 与 SSE 代理]
    Auth[NestJS 会话认证 / CSRF / 用户隔离]
    Notes[便签与上传 API / 幂等保存原文]
    Start[操作 API / 幂等键 / 额度事务预占]
    CRUD[查询与手工编辑 API]
  end
  subgraph Storage[持久化层]
    Files[(本地卷 / 原始音频)]
    DB[(PostgreSQL：账户 / 便签 / 转写 / 任务 / 工具动作 / 待办 / 提醒 / 通知 / 额度 / 事件)]
  end
  subgraph Processing[后台处理与智能执行]
    Queue[任务领取 / 租约续期 / fencing token]
    Probe[ffprobe 探测 / FFmpeg 按需转换]
    ASR[百炼 ASR / SSE]
    Transcript[原始转写保存 / 分段定位]
    Agent[Nota Agent / 持久化上下文 / 长内容分段]
    Model[DeepSeek deepseek-flash / 工具调用]
    Tools[工具运行时 / Zod / 权限 / action_id 去重]
    Summary[保存摘要与标签]
    Todo[创建真实待办]
    Reminder[创建真实提醒]
    Search[查询本人历史 / 原文证据]
    Clarify[保存澄清问题 / 暂停与续接]
    Final[核验真实结果 / 成功或部分完成 / 额度结算]
    Recover[失败分类 / 安全重试 / 崩溃恢复 / 停止]
  end
  subgraph Feedback[提醒、反馈与验证]
    Scheduler[到期扫描 / 去重 / 停机后补发]
    Notification[站内通知落库]
    Events[公开事件 / 快照 / SSE 重放]
    Observe[结构化日志 / 健康检查 / Worker 心跳]
    Eval[并发与幂等测试 / 隔离测试 / Agent 效果评估]
  end
  Login --> Proxy
  Text --> Proxy
  Record --> Upload --> Proxy
  QueryUI --> Proxy
  UsageUI --> Proxy
  Proxy --> Auth
  Auth --> Notes
  Auth --> Start
  Auth --> CRUD
  Notes --> Files
  Notes --> DB
  Notes --> Start
  Start --> DB
  DB --> Queue
  Queue -->|音频操作| Probe
  Files --> Probe --> ASR --> Transcript
  ASR -->|返回实际用量| DB
  Transcript --> DB
  Transcript --> Agent
  Queue -->|文字 / 历史问答| Agent
  Agent --> Model --> Agent
  Agent --> Tools
  Tools --> Summary
  Tools --> Todo
  Tools --> Reminder
  Tools --> Search
  Tools --> Clarify
  Summary --> DB
  Todo --> DB
  Reminder --> DB
  Search --> DB
  Search -->|来源与摘录| Agent
  Clarify --> DB
  Tools -->|执行结果回传| Agent
  Agent --> Final --> DB
  Queue --> Recover
  ASR -->|异常 / 任务状态不确定| Recover
  Agent -->|异常 / 中断| Recover
  Recover --> DB
  Recover -->|恢复未完成阶段| Queue
  DB --> Scheduler --> Notification --> DB
  DB --> Events
  Events --> Inbox
  Events --> UsageUI
  Events --> QueryUI
  Inbox -->|用户回答澄清后续接| Start
  CRUD --> DB
  CRUD --> Inbox
  CRUD --> TodoUI
  CRUD --> ReminderUI
  CRUD --> NoticeUI
  Inbox -->|修订后重新整理| Start
  Inbox -->|鉴权后Range 回听| Files
  NoticeUI -->|跳转来源| Inbox
  TodoUI -->|查看来源| Inbox
  ReminderUI -->|查看来源| Inbox
  QueryUI -->|核对引用| Inbox
  Queue -.-> Observe
  Final -.-> Observe
  Recover -.-> Observe
  Eval -.验证.-> Start
  Eval -.验证.-> Tools
  Eval -.改进提示词与适配.-> Agent
  FutureApp[未来 App：同一身份与业务 API] -.-> Auth
  Hardware[未来硬件：设备认证 / 历史绑定 / 音频上传] -.-> Notes
  External[未来外部日历与推送：授权 / 确认 / outbox] -.-> Tools
```
### 一次语音便签的端到端时序
```mermaid
sequenceDiagram
  actor User as 用户
  participant Web as 网页
  participant API as API
  participant DB as PostgreSQL
  participant Files as 本地卷
  participant Worker as Worker
  participant ASR as 百炼 ASR
  participant LLM as DeepSeek
  User->>Web: 录音、试听并提交
  Web->>API: 上传音频分片与幂等标识
  API->>Files: 保存并校验完整音频
  API->>DB: 保存音频引用与便签
  Web->>API: 启动整理，携带 Idempotency-Key
  API->>DB: 同事务创建操作、预占额度、写入任务
  API-->>Web: 200 + 资源 ID
  Web->>API: SSE 订阅 / 资源刷新
  Worker->>DB: 领取任务并续租
  Worker->>Files: 探测音频并按需转换
  Worker->>ASR: 单声道 MP3 分段，Base64 Data URI
  ASR-->>Worker: SSE 累积文本、说话人、时间戳和 usage
  Worker->>DB: 按请求保存消耗，按片保存转写检查点
  Worker->>DB: 保存转写与进度事件
  Worker->>LLM: 文本、时区、参考时间与工具 schema
  LLM-->>Worker: 自主选择工具和参数
  Worker->>DB: 持久化工具调用
  Worker->>DB: 事务执行摘要/待办/提醒，保存结果与事件
  Worker->>LLM: 回传实际工具结果
  LLM-->>Worker: 最终公开答复
  Worker->>DB: 核验结果、完成操作并结算额度
  API-->>Web: SSE 返回公开执行轨迹与完成状态
  Web-->>User: 原文、摘要、待办、提醒及来源
  Worker->>DB: 到期扫描并唯一创建站内通知
  Web->>API: 拉取通知中心
  API-->>Web: 返回提醒与来源便签
  User->>Web: 完成待办或提出历史问题
  Note over Web,DB: 手工完成不扣次；历史问答创建新操作，复用额度与检索链路
```
文字输入跳过上传、音频转换与 ASR；转写成功后两种入口共用同一 Agent。澄清续接与故障恢复沿用已有操作及动作结果，不重复生成已完成待办。需要精确音频定位时仅使用 ASR 实际返回的时间戳，不补造时间信息。
