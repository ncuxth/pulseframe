# PulseFrame 功能迁移方案

> 状态：草案  
> 迁移方式：新项目重做，旧项目只读参考  
> 目标项目：`PulseFrame`

## 1. 背景

旧项目已经实现了账号、视频、互动、即时通信、通知、搜索和 AI 等功能，但当前缺少完整的本地运行环境，前后端依赖也存在版本冲突。继续在旧结构上直接修补，会把“恢复环境”“升级技术栈”和“重构业务”混在一起，难以形成稳定的验收基线。

本次迁移采用新项目重做的方式。旧项目不再作为可部署系统维护，只承担以下作用：

- 提供已有需求、页面和交互参考。
- 提供数据库字段和历史数据参考。
- 提供接口行为和业务规则参考。
- 提供已经实现的算法或流程参考，例如分片上传、消息撤回和搜索建议。

迁移不是逐文件复制。所有进入新项目的功能都必须重新明确边界、补齐配置、建立测试，并满足可独立验收的条件。

## 2. 迁移目标

### 2.1 核心目标

- 新环境可以根据 README 从零启动，不依赖作者本机配置或远程服务器。
- 前端、后端和基础设施版本固定，构建结果可复现。
- 优先交付端到端可用的业务链路，而不是先堆齐全部中间件。
- 先采用模块化单体，业务规模或扩容需求明确后再拆分微服务。
- 数据库结构使用版本化迁移脚本管理，禁止依赖手工执行整份 SQL。
- 敏感配置通过环境变量注入，仓库只提交 `.env.example`。

### 2.2 非目标

- 不追求与旧项目目录结构和接口路径完全一致。
- 不在第一阶段恢复所有静态页面或演示页面。
- 不把原生 Netty 当作消息可靠性机制；可靠性仍由落库、幂等、序号和断线补拉保证。
- 不在第一阶段引入 Nacos、RocketMQ、Elasticsearch、Zipkin 和 XXL-Job。
- 不同时进行微服务拆分、数据重构和全量功能开发。

## 3. 目标工程结构

```text
PulseFrame/
├── server/                 # Java 21 + Spring Boot 3
│   ├── auth/
│   ├── user/
│   ├── video/
│   ├── social/
│   ├── chat/
│   ├── realtime/
│   ├── notification/
│   ├── search/
│   └── shared/
├── web/                    # React + Vite + TypeScript
├── infra/                  # Docker Compose 和本地基础设施配置
├── docs/                   # 架构决策、接口和迁移说明
├── .env.example
└── README.md
```

第一阶段采用一个可执行后端应用。模块之间通过明确的应用服务和领域事件协作，禁止跨模块直接操作对方的数据表。后续需要拆分服务时，模块边界可以直接作为拆分依据。

### 3.1 前端技术与架构

前端采用 React、Vite 和 TypeScript 构建单页应用。首轮不引入 Next.js 或服务端渲染；登录和聊天均由 Java 后端提供接口，前端只负责浏览器端交互和状态呈现。

基础技术选型如下：

- React Router：页面路由和受保护路由。
- TanStack Query：当前用户、会话列表和历史消息等服务端状态。
- 原生 WebSocket：实时事件接收、断线重连和连接状态管理。
- Vitest + React Testing Library：组件和前端业务逻辑测试。
- Playwright：登录与单聊核心链路的端到端测试。

首轮不默认引入 Redux。输入框、弹窗和当前选择等局部状态由 React 管理；只有出现明确的跨页面客户端状态后才评估 Zustand 等轻量状态库。服务端返回的数据不得复制到全局客户端状态中形成第二份事实来源。

建议目录按业务能力组织：

```text
web/src/
├── app/                    # 路由、Provider 和应用初始化
├── pages/                  # 页面级组合
├── features/
│   ├── auth/               # 登录、退出和登录态恢复
│   └── chat/               # 会话列表、历史消息和消息发送
├── entities/
│   ├── user/
│   ├── conversation/
│   └── message/
└── shared/
    ├── api/                # 生成的类型、请求封装和错误处理
    ├── realtime/           # WebSocket 连接、重连和事件分发
    ├── ui/                 # 通用基础组件
    └── types/              # 跨模块公共类型
```

业务组件不得直接创建零散的 HTTP 请求或 WebSocket 连接。HTTP 调用统一经过 `shared/api`，实时连接统一由 `shared/realtime` 管理。聊天页面根据 HTTP 返回结果和 WebSocket 事件更新 TanStack Query 缓存，并在刷新或重连后从服务端恢复权威状态。

浏览器登录态通过 `HttpOnly` Cookie 维护，前端不把访问令牌保存到 `localStorage`。HTTP 请求统一携带 Cookie，WebSocket 握手复用服务端认证结果，不允许客户端自行声明 `userId`。

## 4. 功能迁移矩阵

| 业务域 | 旧项目来源 | 新项目归属 | 优先级 | 迁移方式 |
| --- | --- | --- | --- | --- |
| 注册、登录、JWT | `gateway` | `auth` | P0 | 使用 Spring Security + Spring Session JDBC 重写 |
| 用户资料、权限 | `user_center`、`common` | `user` | P0 | 重写并收回数据所有权 |
| 单聊、会话列表、历史消息 | `chat` | `chat` | P0 | 按统一会话模型重写 |
| WebSocket 在线推送 | `chat`、`gateway` | `realtime` | P0 | 参考 MallChat，使用原生 Netty WebSocket 重写 |
| 可靠投递、撤回、引用回复 | `chat`、现有 IM 方案 | `chat` | P1 | 迁移并补齐幂等和补偿 |
| 群聊最小闭环 | `chat` | `chat` | P1 | 迁移已有模型并统一会话结构 |
| 视频上传、转码、播放 | `video` | `video` | P1 | 分阶段重写 |
| 分片上传、断点续传 | `video` | `video` | P1 | 保留流程，重写状态管理 |
| 点赞、评论、收藏、关注 | `video`、`user_center` | `social` | P2 | 统一互动关系模型 |
| 弹幕 | `video` | `video` + `realtime` | P2 | 先持久化，再增加实时广播 |
| 站内通知 | `notice` | `notification` | P2 | 由领域事件驱动生成 |
| 搜索、补全、高亮、历史 | `search` | `search` | P2 | 先用 MySQL，达到阈值后接 ES |
| 文生文、文生图、智能 PPT | `chat` | `ai` 或独立适配器 | P3 | 最后迁移，隔离第三方 API |
| 链路追踪、定时任务 | 多模块配置 | `infra` | P3 | 有明确需求后引入 |

`article`、`forum`、`live`、`shop` 等只有前端页面而缺少完整后端闭环的功能，不作为首轮“迁移完成”的范围。后续如需建设，应按新功能立项，而不是直接复制静态页面。

## 5. 迁移原则

### 5.1 纵向迁移

每个里程碑必须同时包含页面、接口、数据库、权限、测试和启动说明。禁止先写完所有后端模块，再集中处理前端联调。

### 5.2 契约优先

迁移某个功能前，先确定：

- 用户操作和验收场景。
- HTTP 接口及错误码。
- WebSocket 事件结构。
- 数据表归属和事务边界。
- 与其他模块的调用方式。

HTTP 接口以 OpenAPI 文档为准，前端请求类型从接口定义生成。WebSocket 使用独立的版本化事件信封和集中维护的 TypeScript 类型，至少包含 `type`、`version`、`eventId`、`occurredAt` 和 `data`。前端不得在页面组件中自行猜测或重复声明接口结构。

### 5.3 默认依赖最小化

本地开发的必需依赖只保留：

- MySQL 8。
- Redis，仅在登录状态、限流或实时路由确实需要时启用。
- MinIO，仅在进入视频上传里程碑后启用。

其他中间件必须是可选能力。关闭某个可选中间件时，核心应用仍应能够启动。

### 5.4 先正确，再扩展

- WebSocket 第一版使用原生 Netty，但只作为单实例实时投递适配器。
- 搜索第一版使用 MySQL 可验证查询。
- 通知第一版使用进程内领域事件。
- 单实例完成正确性验证后，再增加 Redis 路由或消息队列支持多实例。

### 5.5 MallChat Chat 实现借鉴边界

Chat 与实时通信参考 [MallChat](https://github.com/zongzibinbin/MallChat) 的实现思路。参考基线为 GitHub `main` 分支提交 `f2563328d4a5311a2308079025da4e637437759b`，许可证为 Apache License 2.0。首轮以重新实现设计为主，不直接复制旧项目的包结构和业务代码；后续如直接改编源码，必须保留相应版权和许可证声明。

采用以下设计：

- 参考 `NettyWebSocketServer` 的 Pipeline 结构，使用 HTTP 编解码、请求聚合、空闲检测、WebSocket 协议升级和业务事件处理器。
- 参考 `uid -> 多个 Channel` 的连接注册方式，支持同一账号打开多个浏览器标签页或设备。
- 参考“HTTP 发送并落库，事务提交后路由，WebSocket 只负责在线推送”的职责划分。
- 参考单聊双方用户 ID 排序后生成唯一键的方式，防止重复创建单聊会话。
- 消息类型达到两种以上且校验、保存或展示逻辑确有差异时，再引入消息处理器策略；首轮文本消息不提前搭建复杂工厂。
- 会话列表和历史消息使用稳定游标，不使用页码处理持续增长的数据。

明确不照搬以下实现：

- 不把 token 放在 WebSocket URL 查询参数中。浏览器自动携带 `HttpOnly` Session Cookie，握手处理器在专用执行器中读取 Spring Session，认证成功后才绑定服务端用户 ID。
- 不允许在 Netty EventLoop 中执行 JDBC、文件 IO、远程调用或复杂业务；阻塞认证和业务任务必须切换到独立执行器。
- 不使用静态 Spring Bean 查找、静态可变连接表和硬编码端口。Netty Server、Handler、ConnectionRegistry 均由 Spring 注入并通过配置管理。
- 不在首轮引入 MallChat 的 RocketMQ 广播、Redis 在线路由和反射式 `SecureInvoke`。单实例先使用事务提交后的进程内事件；需要多实例时采用显式 Outbox 事件和消息队列。
- 不沿用仅依赖自增消息 ID 和时间字段的可靠性模型。PulseFrame 从 M2 起提供 `clientMsgId`、`serverMsgId`、会话内 `seq`、唯一约束和按 `seq` 补拉。
- 不使用 `readTime` 表示已读位置，后续统一使用会话成员的 `readSeq`。

PulseFrame 的目标链路为：

```text
POST 发送消息
  -> ChatApplicationService 校验成员身份和 clientMsgId
  -> 数据库事务分配 seq 并保存消息
  -> 事务提交后发布 MessageCreated 事件
  -> RealtimeGateway
  -> NettyConnectionRegistry 查找用户 Channel
  -> 推送版本化 WebSocket 事件

连接断开、推送失败或进程在提交后退出
  -> 客户端重新连接
  -> 按 conversationId + afterSeq 从 HTTP 补拉
```

## 6. 分阶段迁移计划

### M0：可运行骨架

交付内容：

- 建立 `server`、`web`、`infra` 和 `docs` 目录。
- 固定 JDK、Maven、Node 和包管理器版本。
- 提供 `.env.example` 和本地开发配置。
- 提供 Docker Compose，首期只启动 MySQL。
- 接入 Flyway、统一错误响应、日志和健康检查。
- 建立后端测试、前端 lint、测试、构建和基础 CI。
- 建立 React 应用壳、路由、请求封装和测试环境。

验收标准：

- 新机器根据 README 可以在 30 分钟内完成首次启动。
- 后端测试以及前端 lint、测试和构建均能通过。
- 缺少可选中间件时，应用不会在启动阶段失败。
- 仓库中不存在真实密码、密钥和个人服务器地址。

### M1：账号与用户基础

交付内容：

- 注册、密码登录、退出和当前用户查询。
- Spring Security + Spring Session JDBC 鉴权。
- 用户基本资料查看和修改。
- 开发环境提供可重复创建的演示账号。
- 提供登录页、受保护路由和刷新后的登录态恢复。

验收标准：

- 未登录用户无法访问受保护接口。
- 前端刷新后能够恢复登录状态。
- 前端不在 `localStorage`、URL 或日志中保存访问令牌。
- 密码只保存安全哈希，日志不打印令牌和敏感字段。

### M2：单聊最小闭环

交付内容：

- 创建或获取单聊会话。
- 查询会话列表和历史消息。
- 建立 `conversationId`、`serverMsgId`、`clientMsgId` 和会话内递增 `seq`。
- 使用唯一约束保证同一发送者的 `clientMsgId` 幂等，以及同一会话的 `seq` 不重复。
- HTTP 发送消息并在同一事务中落库。
- 原生 Netty WebSocket 建立连接，通过 Session Cookie 完成握手认证并推送版本化消息事件。
- 使用独立的 `RealtimeGateway` 和 `NettyConnectionRegistry` 隔离聊天业务与 Netty Channel。
- 离线用户上线后通过历史接口补拉消息。
- 提供演示用户选择、会话列表、历史消息和单聊窗口。
- 展示消息发送状态和 WebSocket 连接状态，并在刷新或重连后重新同步服务端数据。

验收标准：

- 两个浏览器账号可以实时互发消息。
- 接收方离线时消息不会丢失。
- 客户端重复提交相同 `clientMsgId` 不会产生重复消息。
- 断线重连后可以按 `seq` 补齐缺失消息，且不会重复展示。
- WebSocket 身份来自服务端认证结果，不信任客户端传入的 `userId`。
- WebSocket 不可用时，已落库消息仍可查询。
- Netty EventLoop 不执行数据库或其他阻塞操作。
- 前端收到重复事件时不会重复展示消息，收到未知事件版本时不会破坏当前会话。

### M3：IM 可靠性与群聊

交付内容：

- 消息状态、已读游标和投递状态。
- 两分钟内撤回和引用回复。
- 建群、邀请成员、群消息和群未读数。

验收标准：

- `readSeq` 只能单调前进，会话未读数与已读游标一致。
- 消息撤回、引用和投递状态变更不会破坏原始消息序号。
- 无权限用户不能读取群消息或执行撤回。
- 单聊和群聊共用统一的会话、成员和消息抽象。

### M4：视频核心链路

交付内容：

- 视频元数据创建。
- 分片上传、合并、失败重试和断点续传。
- MinIO 对象存储。
- 视频列表、详情和播放。
- 转码和封面生成采用异步任务，但先允许单节点执行。

验收标准：

- 上传中断后可以继续，不需要重新上传已完成分片。
- 文件合并具有幂等性。
- 用户只能修改或删除自己发布的视频。
- 数据库状态与对象存储结果可以核对和补偿。

### M5：互动与通知

交付内容：

- 点赞、评论、收藏和关注。
- 用户动态流的最小实现。
- 评论、点赞和关注通知。
- 弹幕持久化与播放时间轴查询。

验收标准：

- 重复点赞、收藏等操作保持幂等。
- 互动写入成功后才生成通知。
- 通知失败不回滚已经完成的核心业务，并且可以补偿。

### M6：搜索与扩展能力

交付内容：

- 视频和用户搜索。
- 搜索历史、关键词补全和高亮。
- 数据量达到预设阈值后再接入 Elasticsearch。
- 根据需要迁移 AI、PPT、链路追踪和定时任务。

验收标准：

- 搜索索引可以从主数据库重新构建。
- 第三方 AI 服务故障不会影响登录、视频和聊天等核心功能。
- 所有扩展能力都有独立开关和超时、限流、失败处理。

## 7. 数据迁移方案

### 7.1 迁移范围

旧数据库中可参考或迁移的数据主要包括：

- 用户：`user`、`privilege`、`follow`。
- 视频：`video`、`video_data`、`play`、`danmaku`。
- 互动：`likes`、`comment`、`collect`、`collect_group`。
- 动态与通知：`dynamic`、`dynamic_to_user`、`comment_notice`、`like_notice`。
- IM：`chat_session`、`chat_notice` 以及新增群聊表。

Zipkin 等运维数据不迁移。旧缓存、临时上传分片和在线连接状态不迁移。

### 7.2 IM 数据转换

旧单聊数据应转换为统一模型：

```text
chat_session  -> im_conversation + im_conversation_member
chat_notice   -> im_message
群聊相关表     -> im_conversation + im_conversation_member + im_message
```

新模型至少包含：

- `im_conversation`：会话类型、创建者、状态和最后消息位置。
- `im_conversation_member`：成员身份、加入状态和已读游标。
- `im_message`：发送者、消息类型、正文、幂等 ID、序号和撤回状态。

### 7.3 迁移执行

由于旧系统当前不可稳定运行，首轮采用停机快照后的离线迁移，不实施双写：

1. 备份旧数据库和对象存储清单。
2. 使用版本化脚本创建新数据库。
3. 编写可重复执行的转换程序，禁止手工复制生产数据。
4. 校验总数、关联完整性、重复数据和随机样本。
5. 对密码哈希、时间字段、文件地址和字符编码做专项验证。
6. 验收通过后，新系统只写新数据库。

每个转换脚本必须支持在空数据库中重复执行，失败后通过恢复快照重新开始，不在半迁移数据上继续手工修补。

## 8. 配置与运行环境迁移

旧项目中的地址和凭据不得原样复制到新项目。新项目统一使用以下配置层级：

```text
application.yml             # 无敏感信息的默认值
application-local.yml       # 本地开发覆盖，不提交真实密码
环境变量                     # CI、测试和部署环境注入
.env.example                # 仅记录变量名和示例值
```

至少统一以下变量：

```text
DB_URL
DB_USERNAME
DB_PASSWORD
REDIS_HOST
REDIS_PORT
MINIO_ENDPOINT
MINIO_ACCESS_KEY
MINIO_SECRET_KEY
REALTIME_PORT
REALTIME_PATH
SESSION_COOKIE_SECURE
AI_API_KEY
```

README 必须记录环境要求、端口分配、启动顺序、初始化账号和常见失败处理。

## 9. 验收与质量门槛

每个迁移功能只有同时满足以下条件，才能标记完成：

- 有明确的用户验收场景。
- 前端可以完成真实操作，不依赖静态假数据。
- 接口包含参数校验、鉴权和一致的错误响应。
- 数据库变更由 Flyway 脚本管理。
- 核心业务至少有服务层测试。
- 关键链路有集成测试或可重复的 API 验证脚本。
- `mvn test` 以及前端 lint、测试和构建通过。
- 登录与单聊核心链路具有可重复执行的 Playwright 测试。
- README 或模块文档包含新增配置。
- 新环境可以只根据仓库内容复现该功能。

## 10. 风险控制

| 风险 | 控制方式 |
| --- | --- |
| 重做范围持续扩大 | 以里程碑为边界，P3 功能不得提前进入 |
| 再次堆积中间件 | 所有中间件必须有明确问题、指标和退出方案 |
| 复制旧代码带入耦合 | 只迁移规则和测试用例，不按目录复制实现 |
| 新旧数据含义不一致 | 为每张迁移表编写字段映射和校验 SQL |
| WebSocket 消息丢失 | 先落库后推送，重连按序号补拉 |
| Netty EventLoop 被阻塞 | Pipeline 只处理协议和连接状态，认证与阻塞业务切换到独立执行器 |
| 前后端契约漂移 | HTTP 使用 OpenAPI，WebSocket 使用版本化事件契约，CI 校验类型生成和构建 |
| 第三方服务阻塞启动 | 使用适配器隔离，并提供关闭开关和本地替代实现 |

## 11. 首轮实施边界

首轮只实施 `M0 + M1 + M2`，得到一个真正可运行的账号与单聊系统。首轮明确不包含：

- 多实例 WebSocket 路由。
- RocketMQ、Elasticsearch、Nacos 和 Zipkin。
- 视频转码和 AI 接口。
- 复杂群权限、音视频通话和文件消息。

首轮完成后，根据测试、演示效果和实际开发成本重新评审 M3 之后的优先级，避免在尚未建立运行基线时再次扩大范围。
