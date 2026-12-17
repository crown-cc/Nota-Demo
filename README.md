# Nota

用文字或语音记录，把需要行动的内容交给 Agent。支持摘要、待办、提醒、澄清和有原文依据的历史问答。

## 本地启动

使用 Node 22.14+、pnpm 10.15、PostgreSQL 16、FFmpeg。在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
createdb nota_builder
cp -n apps/backend/.env.example apps/backend/.env
```

在 `apps/backend/.env` 填写 `DEEPSEEK_API_KEY`、百炼北京工作空间的 `BAILIAN_BASE_URL` 和 `BAILIAN_API_KEY`。工作空间地址形如 `https://<WorkspaceId>.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`。模型与预算在 PostgreSQL 中配置。仅体验文字可省略百炼。音频原件保存在本地，转写时分片发送给百炼，必要文本发送给 DeepSeek。

```sh
pnpm dev
```

打开 [Nota](http://localhost:3000) 注册。API 在 4000 端口启动并自动执行版本化迁移。浏览器麦克风需要 localhost 或 HTTPS。

## 架构与取舍

React 与 Vite 沿用轻量便签界面。NestJS 和单并发 Worker 共进程，PostgreSQL 统一存储用户数据、任务、计费账本和 SSE 事件。AI SDK 直连 DeepSeek，模型决定工具及参数，服务端逐步保存调用并校验副作用。账户锁简化同用户并发，租约和递增令牌阻止旧 Worker 回写。音频使用本地卷，FFmpeg 分段直传 ASR。历史检索采用时间范围与关键词，牺牲部分语义召回以降低成本。

## 验证

```sh
createdb nota_test
pnpm test
pnpm lint
pnpm build
pnpm test:browser
pnpm evaluate
pnpm test:live
```

测试数据库必须独立且库名为 nota_test，可设置 TEST_DATABASE_URL。最后两项会真实调用模型，浏览器测试需启动本地服务并安装 Chrome，录音恢复测试使用合成音源并在创建 AI 任务前模拟断网。

[验收和录制流程](docs/验收.md) · [架构与单机运行](docs/运行.md) · [模型样例结果](docs/eval.jsonl)
