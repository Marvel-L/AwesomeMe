# AwesomeMe

AwesomeMe 是个人工程手记。访问首页会看到一张铺满视口的黑色网格：悬停会抬起一组方柱，点击任意位置，网格向那里收拢，镜头穿过凹陷后进入文库。读者也可以通过 `/library/` 直接阅读。

目前主站已实现入口、文库页面和阅读排版，**还没有接入文章发布源**，所以文库显示空目录。带样例文章的在线编辑功能属于独立原型。

## 运行主站

使用 Go 1.27.3，在仓库根目录执行：

```sh
go -C packages/server run ./cmd/awesomeme
```

打开[首页](http://127.0.0.1:8080/)或[文库](http://127.0.0.1:8080/library/)。`GET /healthz` 返回 `ok`。监听地址可通过 `AWESOMEME_ADDR` 设置，默认 `127.0.0.1:8080`。在 TRAE 中选择默认运行动作「AwesomeMe · 主站」也可以打开预览。

主站只依赖 Go 标准库；HTML、CSS、JavaScript 和着色器由 `go:embed` 打包，无需 Node 或数据库。修改这些资源后要重启 Go 服务，刷新浏览器即可看到新版本。

## 代码与示例

| 目录 | 用途 |
| --- | --- |
| [`packages/server`](packages/server) | 主站 Go 模块。`cmd/awesomeme` 启动 HTTP 服务，`internal/site` 提供页面与资源，`internal/content` 定义未来的已发布文章查询契约。 |
| [`packages/web`](packages/web) | 两个独立的 TypeScript 工具：编辑器图片粘贴、文章实验时间线。与主站入口分别构建。 |
| [`examples`](examples) | 独立的本机原型：阅读实验，以及带草稿、预览和发布的示例文库。数据不进入主站。 |
| [`build-step`](build-step) · [`ai-rules`](ai-rules/AGENT.md) | 产品设计记录与分包维护规则。 |

从仓库根目录运行 `go -C examples run ./library`，打开[示例文库](http://127.0.0.1:4188/)；其中的 `/experiment/` 展示交互式租约实验。只看阅读实验时，可用 `python3 -m http.server 4187 --bind 127.0.0.1 --directory examples/reader` 打开[独立阅读页](http://127.0.0.1:4187/)。示例文库将作者副本保存在用户缓存目录，可通过 `-data` 指定临时目录。

根目录的 `demo` 是兼容旧预览命令的符号链接，源码只维护在 `examples/reader/`。

## 开发验证

```sh
go -C packages/server test ./...
go -C examples test ./...
node --test packages/server/tests/journey.test.mjs
```

构建独立前端工具需要 Node.js ≥ 22.12：`(cd packages/web && npm ci && npm run build)`。产物输出到 `packages/web/dist/`。

要调整方柱、黑洞或落地节奏，先看[首页动效与阅读页实现](docs/entry-experience.md)，其中列出了每个模块的职责、可调位置和浏览器验收步骤。
