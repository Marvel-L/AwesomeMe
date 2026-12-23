# 首页动效与阅读页

`/` 和 `/library/` 共用一份[服务端模板](../packages/server/internal/site/index.html)。首页首屏只有网格；铺满视口的入口是可聚焦的普通链接，鼠标、触摸或键盘都能进入。直接访问 `/library/` 时，服务器在首个响应中输出可见的阅读页，无需播放动效。

## 点击之后

1. **收拢。** 指针所在格最先升高、变白，周边方柱更矮、更灰。点击后，当前高度逐渐释放，原有格线向点击处收拢；用键盘进入时，坍缩点取视口中心。
2. **开口与穿越。** 平面逐渐弯成有圆滑边缘的通道。镜头先对准开口，再沿同一曲面穿过去。拉伸、开口和推进的时间有重叠，黑洞没有独立贴图。
3. **抵达。** 正文在镜头减速时开始显现，此时暂不可交互。镜头在出口短暂停住，再轻微回弹、对焦。停稳后焦点移到正文；这一帧与直接访问文库的机位相同。

页面下方始终是同一张固定的网格。方柱有顶面、侧壁和随高度变化的投影；环境光的波峰与波谷也会推拉方块。正文上方的指针同样能影响背景。字体和版式由阅读页右上角的「Aa 排版」设置，本机仅保存这两个偏好。

## 从哪里改

| 想调整什么 | 对应实现 |
| --- | --- |
| 各阶段的顺序、速度、悬停释放、停帧、透明度和回弹 | [`journey.js`](../packages/server/internal/site/assets/journey.js) 的 `frameAt(seconds)`。它只依赖输入时间，可在没有 DOM 和 GPU 的情况下验证。 |
| 指针与键盘、浏览器历史、阅读焦点、逐帧更新 | [`experience.js`](../packages/server/internal/site/assets/experience.js)。每帧只采样一次时间轴，把同一份状态交给正文和画布。 |
| WebGL 初始化、分辨率上限、格子尺寸与着色器输入 | [`surface.js`](../packages/server/internal/site/assets/surface.js)。格子尺寸由指针命中和着色器共用。 |
| 方柱高度、受光、阴影、黑洞的形状与穿梭时看到的网格 | [`fabric.frag`](../packages/server/internal/site/assets/fabric.frag)。`piston` 计算局部高度，`pillars` 绘制遮挡与侧面，`distanceToSheet` 定义穿梭曲面。 |
| 正文样式、静态网格和排版偏好 | [`site.css`](../packages/server/internal/site/assets/site.css)、[`type.js`](../packages/server/internal/site/assets/type.js)。 |

## 浏览器验收

- 在首页停在一个格子上，再原地点击：柱子应逐渐下降，黑洞从同一位置形成。穿过出口时，镜头应连续减速，正文从模糊渐渐变清晰。
- 进入文库后使用浏览器后退、前进，再刷新 `/library/`：入口和文库的可见性应与 URL 相符。切换一次排版，刷新后应保留选择；浏览器禁止存储时仍可在当前页面切换。
- 打开系统「减少动态效果」：点击直接进入阅读页，背景不持续播放。禁用 JavaScript 或无法创建 WebGL 上下文时，静态网格和原生链接仍可使用。
