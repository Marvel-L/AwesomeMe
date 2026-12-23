

# 规则

ai-rules/ 存放一些目录的开发规则 和 注意事项

1. 如果有重大改动 或者说 新增的改动 需要在 ai-rules 中增加对应的 package
2. 如果有新增的 package 需要新增 /ai-rules/AGENT.md 进行索引, 方便查找和维护


# 开发注意

为技术文章制作数据流、竞态、策略对照或事件回放时，按项目技能 [article-flow-lab](.trae/skills/article-flow-lab/SKILL.md) 执行。普通正文不强制加实验。

1. 一切以效率为主，做到当前业务的最优改动
2. 代码要简洁，不要冗余
3. 代码要易读，不要写过于复杂的表达式
4. 不应该出现 !(Var != target) 的 非否 类似的相关表达式
