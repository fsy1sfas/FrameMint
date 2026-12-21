# FrameMint

**[打开 FrameMint](https://fsy1sfas.github.io/FrameMint/)**，在浏览器里对齐角色脚底，修正走路动画的上下抖动。图片只在本地处理。

当你把一张精灵表切成单帧（或用 AI 生成动画帧）后，角色的脚底常常在每一帧里高度不同。直接播放就会一上一下、像在蹦迪。FrameMint 会自动测量每张帧的可见内容框，把选定的锚点（默认是脚底中心）对齐到同一位置，再输出尺寸统一的 PNG。

![对齐前后对比](assets/demo-before-after.gif)

**[在线对齐](https://fsy1sfas.github.io/FrameMint/)**　·　[切分精灵图](https://fsy1sfas.github.io/FrameMint/slicer.html)　·　[打包精灵图](https://fsy1sfas.github.io/FrameMint/packer.html)　·　[提取 GIF 帧](https://fsy1sfas.github.io/FrameMint/gif2frames.html)　·　[离线下载](https://github.com/fsy1sfas/FrameMint/releases/latest)

## 立即使用

1. 打开 **https://fsy1sfas.github.io/FrameMint/**（GitHub Pages），或者下载本仓库后直接双击 `index.html`。
2. 选择已经切好的 PNG 帧（2 张以上）。
3. 选择锚点：**Bottom**（脚底落地线）、**Center**（跳跃/飞行）、**Top** 或 **Manual**（手动指定内容框内的百分比位置）。
4. 个别帧有举剑、披风之类的道具时，用 X/Y 偏移滑块单独微调。
5. 点 **PNG frames (ZIP)** 导出对齐后的 PNG；点 **Animated preview (HTML)** 生成可循环播放的预览页。

所有处理都在浏览器本地完成：没有网络请求、没有统计、没有构建步骤。

## 命令行版

```bash
pip install pillow numpy
python framemint.py raw_frames/ --mode bottom --padding 4 --out aligned/
```

参数：`--mode bottom|center|top|manual`、`--threshold 0-255`（透明度阈值）、`--padding px`（透明边距）、`--manual RX RY`（锚点在内容框中的比例）。

CLI 与网页版使用同一套算法：

1. 找到每帧的内容包围盒（RGBA 帧按 alpha > 阈值的像素；不透明图片按亮度 < 235）。
2. 在包围盒上取锚点（bottom 模式为「水平中心，底边 +1」）。
3. 输出画布的锚点位置：bottom 模式为「画布水平中心，底边 - padding」。
4. 平移每一帧，使锚点落在目标位置，导出到统一画布。

## 文件说明

| 文件 | 用途 |
|------|------|
| `index.html`、`app.js` | 离线网页版（单页、无第三方依赖）。 |
| `slicer.html`、`slicer.js` | 配套的**精灵表切图工具**：把精灵表按网格切成单帧 PNG 并打包 ZIP，同样纯离线。 |
| `gif2frames.html`、`gif2frames.js` | 配套的 **GIF 拆帧工具**：把动图逐帧导出为 PNG（Chromium WebCodecs），纯本地。 |
| `packer.html`、`packer.js` | 配套的**精灵表打包工具**：把单帧 PNG 拼成一张精灵表（列数 / 间距）并下载 PNG，纯本地。 |
| `framemint.py` | 同算法的命令行工具。 |
| `tests/make_demo.py` | 生成 8 张带抖动的合成帧及前后对比图。 |
| `tests/test_web.py` | 浏览器端到端测试（Playwright + Edge）：载入、对齐、ZIP 导出、预览导出。 |
| `assets/` | README 中使用的演示 GIF 和截图。 |

## 工作原理（细节）

- **内容框** —— 对 RGBA 帧，`alpha > threshold`（默认 8）的像素算作内容，所以可以调高阈值来排除柔和阴影和抗锯齿边缘。对不透明的白底图，亮度 < 235 的像素算作内容。
- **锚点模式** —— `bottom` 把所有帧的脚底放在同一条地面线上；`center` 固定内容中心（适合跳跃/飞行循环）；`top` 对齐顶边；`manual` 允许把锚点放在内容框内的任意比例位置。
- **统一画布** —— 输出尺寸为「最大帧宽 + 2×padding」×「最大帧高 + 2×padding」，平移后不会被裁切。
- **逐帧偏移** —— 在自动对齐之后叠加的像素偏移，用来修正个别有道具的帧，不必重新计算。

## 局限（如实说明）

- FrameMint 对齐的是**内容包围盒**，不是语义骨架。如果某帧包含向上伸出的长剑、飘起的披风，锚点会跟着包围盒走——这时请用 **Manual** 锚点或逐帧偏移，或者调高阈值忽略浅色像素。
- 透明帧里非常浅的像素（alpha 1–8）默认会被忽略；如果画风有柔和光晕，请按需调整阈值。
- 网页版不会上传任何图片；页面里的微信赞赏码只是一张静态图片。

## 关于 / 赞赏（可选）

作者 fsy1sfas。工具免费使用，不需要登录或账号，全部功能都不锁。如果它帮你省了时间，欢迎自愿赞赏（金额随意）：

| 微信赞赏码 | 支付宝收款码 |
|:---:|:---:|
| <img src="support/wechat-tip-crop.jpg" width="240" alt="微信赞赏码"> | <img src="support/alipay-tip.png" width="240" alt="支付宝收款码"> |

也可以打开 [pay.html](pay.html) 扫描屏幕上的二维码。赞赏属于个人之间的自愿转账，不是购买商品；不付钱也能用全部功能。

MIT License。
