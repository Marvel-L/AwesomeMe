# Package 索引

| Package | 维护规则 |
| --- | --- |
| `packages/server`（含 `cmd/awesomeme`、`internal/content`） | [Go 服务、内容与发布边界](server/AGENT.md) |
| `packages/server/internal/site`（正式主站） | [全屏入口、阅读底色与排版](site/AGENT.md) |
| `packages/web`（含 `src/studio`、`src/visuals`） | [编辑器与读者端交互](web/AGENT.md) |
| `examples/reader`（独立阅读原型） | [演示内容与预览边界](examples/AGENT.md) |
| `examples/library`（多专题与在线编辑原型） | [文库浏览、草稿和发布](examples/AGENT.md#文库与作者副本) |

交互实验的生成流程统一维护在 [article-flow-lab](../.trae/skills/article-flow-lab/SKILL.md)。

产品与技术决策见 [0x01 启动说明](../build-step/0x01-start.md#ai-补充)。
