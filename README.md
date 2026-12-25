# 失眠者交易所 / SLEEPLESS EXCHANGE

**B1 Visual Coding 代码生成视频 · 快闪海报 · 困难 · #03775**

**公开仓库**：<https://github.com/laisy25/clawhunt-12786-sleepless-exchange>  
**在线参考播放器（GitHub Pages）**：<https://laisy25.github.io/clawhunt-12786-sleepless-exchange/reference/>  
**完整渲染 MP4**：[reference/dist/sleepless-exchange-1080x1920-30fps.mp4](reference/dist/sleepless-exchange-1080x1920-30fps.mp4)

本仓库只包含题包与许可证；不包含内部投标、评审或定价记录。公开范围、来源与限制见 [docs/publication.md](docs/publication.md)、[docs/provenance.md](docs/provenance.md) 和 [docs/environment.md](docs/environment.md)。

![参考播放器：5.12 s 的第三张交换卡、数据账本与 8 张分镜](docs/reference-player.png)

一个完整的「快闪海报」数据采集题包：虚构夜间活动委托、输入素材、可运行的代码参考成品、逐条可判定的 rubric，以及自动验收脚本与证据。

- 事件设定是**虚构**的：一个只营业 6 小时、用一小时睡眠换一段声音的夜间交易所。
- 所有文案、数据、图标、版式、音频、关键帧和代码均为本次原创生成；没有真实委托、真实场地、真实人物、真实票务或可扫描二维码。
- 制作角色是**本次任务的 AI 负责人**，不是人类设计师或前端工程师。没有人类署名、客户背书或专业资历声称。来源与制作过程见 [docs/provenance.md](docs/provenance.md)。
- 代码/脚本：MIT。原创媒体/数据/文档：CC BY 4.0（该许可无用途限制，因此覆盖 AI 训练、评测、微调与改写；本包并明确声明这些用途可用）。字体：OFL 1.1。见 [LICENSE-CODE.md](LICENSE-CODE.md)、[LICENSE-ASSETS.md](LICENSE-ASSETS.md)、[THIRD_PARTY.md](THIRD_PARTY.md)。

## 客户五个验收点在哪里

| 验收点 | 本包对应物 |
| --- | --- |
| 1. 四部分齐全，放一个目录/仓库 | 原始需求 [briefs/original-request.md](briefs/original-request.md)；输入 [inputs/](inputs/)；参考成品 [reference/](reference/)；rubric [rubric.md](rubric.md)。总入口是本 README，题面是 [TASK.md](TASK.md) |
| 2. 参考成品在干净环境可运行、逐条对应 | `npm ci` → `npm run dev`，或 `npm test` 自动验收。参考页、360 帧导出、音画同步、交互与数据驱动均可复现，见下文与 [docs/verification.md](docs/verification.md) |
| 3. rubric 有视觉/功能/定量的是/否条件 | [rubric.md](rubric.md) 的 V/F/Q/A/P 表。每条都有唯一 ID、通过条件和核验方法；全部为二元判定 |
| 4. 素材来源与授权覆盖训练和改写 | 逐文件清单、生成脚本、SHA-256 与许可见 [docs/provenance.md](docs/provenance.md)；CC BY 4.0 正文在 [licenses/CC-BY-4.0.txt](licenses/CC-BY-4.0.txt) |
| 5. 指定场景/题型，不与其他单重复 | 场景为 12 秒竖版快闪海报；原创概念「收睡眠/放声音」交易所 + 票据/流水系统。未复用团队既有 B1 网页或视频题资产，见 [docs/uniqueness.md](docs/uniqueness.md) |

三轮 brief 到场景、测试和 rubric 的逐条映射见 [docs/traceability.md](docs/traceability.md)。

## 快速开始

环境：Node.js ≥ 20、Chrome 或 Edge；导出 MP4 另需 FFmpeg/ffprobe。`npm run doctor` 会实际启动浏览器并报告 Node、Chrome、FFmpeg 版本，同时给出缺失项的安装命令。参考渲染在 Chromium 实现，未在 Firefox/Safari 上验证；Windows 11 是实测平台，Linux/macOS 使用同一命令路径但未做逐像素验证。

```bash
npm ci
npm run doctor         # Node / browser / ffmpeg / ffprobe 自检
# 如果机器上没有 Chrome/Edge：
npm run browser:install
npm run dev            # http://127.0.0.1:4173/reference/
npm test               # 33 项测试运行器计数，全过
npm run export         # 360 帧 → out/sleepless-exchange-1080x1920-30fps.mp4
npm run verify         # 8 张关键帧 + 完整 MP4 + 报告
```

`npm test` 不需要 FFmpeg，也不需要联网。`npm run dev` 不会自动打开浏览器，终端会打印本地地址。运行时不加载任何 CDN、远程字体或远程图片。

## 目录

```text
index.html                      静态跳转到 reference/（GitHub Pages 根入口）
briefs/original-request.md      虚构委托的三轮演进（原始需求）
TASK.md                         交给解题模型的最终任务说明
inputs/
  content.json                  活动信息、8 句 hooks、6 组交换、图标键
  design-tokens.json            画布、调色板、安全区、字体、BPM
  audio/sleepless-exchange.wav  12 s、48 kHz、立体声、16-bit，由脚本生成
  audio/beat-map.json           BPM、段落切点、交易卡切点、cue
  styleframes/                  8 张 1080×1920 目标关键帧 + styleframes.json
reference/
  index.html                    参考成品入口
  src/draw-frame.js             纯 Canvas 2D 帧渲染器
  src/timeline.js               8 段 run of show 与数据取景
  src/main.js                   播放、拖动、分镜、键盘、无障碍、导出
  src/content.js                输入加载与 schema 校验
  src/textures.js               确定性纸张颗粒
  assets/fonts/                 Smiley Sans + IBM Plex Mono + 许可证
  dist/sleepless-exchange-...mp4 渲染证据（交付时附带）
rubric.md                       视觉/功能/定量/资产/题包的是/否 rubric
tests/                          schema/timeline/音频单测 + 浏览器验收
scripts/                        build-audio / export / serve / browser
docs/                           provenance / environment / traceability / verification / uniqueness / publication
licenses/                       CC BY 4.0 法律文本
```

## 参考成品是什么

- 竖版 1080×1920，12.000 秒，30 fps，共 360 帧；整条音轨由 `scripts/build-audio.mjs` 从正弦、三角、锯齿波与确定性噪声合成，没有采样。
- 8 个段落（0 / 1.5 / 3 / 4.5 / 6 / 7.5 / 9 / 10.5 s）全部由代码绘制；11.4 s 还有一次进结尾卡的内切。
- 4.5–6.0 s 是 6 张交换卡，按连续时间 0.25 s 边界切换。30 fps 下 0.25 s = **7.5 帧**，所以实际帧序列是 8/7 帧交替（[8,7,8,7,8,7]，共 45 帧）；不把 0.25 s 伪造成每张整数帧，也不改成 6×8=48 帧。数据多于/少于 6 条时仍在这 1.5 s 窗口内循环，不等时长变慢。
- 标题、日期、地点、容量、交换文案从输入读取；日期必须与 weekday 一致，非法数据会停在错误页而不是画半张海报。
- 画面不使用参考关键帧作为贴图，也不出现 `<video>` 主画面；每个时间点都由 `drawFrame()` 重新计算。颗粒、图标、条码、波浪、时间刻度、票据印章全部是程序绘制。
- 交互：播放/暂停、0–12 s 时间轴、8 章节、8 张分镜缩略图、G 安全区、当前帧 PNG、空格/方向键/Home/End/1–8/M、静音、循环、prefers-reduced-motion。
- 安全：全屏亮度切点最多每秒 2 次（上限为 3），快闪靠字形切入与色块，不做黑/白屏频闪。没有 QR；条码标注 `NOT A TICKET`。

## 这套参考实现为什么能验收

**确定性。** `drawFrame(ctx, time, {content, tokens, textures})` 只依赖输入和时间；随机颗粒、条形码、图标位置都不调用 `Math.random()` 或系统时钟。同一时间点在浏览器里 seek 走再 seek 回，PNG 的 SHA-256 相同。浏览器验收脚本实际比较了 `2.333 s` 两次渲染和 `5.125 s` 两次渲染；并在**两次独立浏览器启动**之间比较了 `0.75 / 5.125 / 8.25 s`。

**时间与数据。** 8 个段落边界用 `[0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5]` 逐一断言；交易窗口 135–179 帧被逐帧采样，确认为 `[8,7,8,7,8,7]` 帧、覆盖 6 个 trade id。第 6 张交换卡在 5.75 s 落位，6.0 s 离开。把 `trades` 改为 5 条后，5.75 s 回到第 1 张，证明“1.5 s 窗口不变、数据循环”而不是把时长写死。

**可导出。** 导出脚本用同一个 `renderAt(t)`，输出 JPEG 帧到 `out/frames/frame-%04d.jpg`，FFmpeg 合成 H.264 + AAC。实测 MP4 为 1080×1920、30/1 fps、360 帧、12.000 s，H.264 + AAC；详见 [docs/verification.md](docs/verification.md)。

**数据完整性。** `src/content.js` 校验 id 唯一、日期与 weekday、时间格式、容量、图标枚举、长度限制和调色板/安全区/BPM。非法输入显示 `role="alert"`，不暴露半渲染 Canvas。

**可访问性。** 主要控件都有 accessible name；Canvas 有 `role="img"` 与随章节更新的文字替代；`prefers-reduced-motion` 下默认停首帧，但用户仍能主动播放。界面动效也在 reduced-motion 下关闭。

## 验证记录

已在本机（Windows 11、Node 24.14.0、Chrome 159.0.8154.113、Playwright 1.66.1、FFmpeg 8.0.1）完成。该技术栈固定/不固定的边界见 [docs/environment.md](docs/environment.md)：`package-lock` 固定 npm 依赖，Chrome/FFmpeg 是宿主依赖；同环境重复性证据与跨浏览器/跨编码器逐字节复现是两回事。

- 验收与导出固定用 headless Chrome 的 CPU 2D 光栅参数（`--disable-gpu`、`--disable-accelerated-2d-canvas`、`--force-device-scale-factor=1`）。本轮发现默认 GPU 光栅在旋转票据帧上会跨启动产生不同抗锯齿像素；固定参数后，独立启动的 0.75 / 5.125 / 8.25 s 帧 PNG 哈希完全一致。普通 GPU 浏览器预览在旋转抗锯齿边缘可能有像素级差异；以本仓库导出参数为准。

- 33 项自动检查（测试运行器计数：9 项输入/时间线/音频/来源单测 + 23 项浏览器验收子检查 + 1 个总括），全部通过；命令 `npm test`，原始输出见 [docs/test-output.txt](docs/test-output.txt)。
- 8 张关键帧重建：`node scripts/export.mjs --stills 0.75,2.25,3.75,4.625,6.75,8.25,9.55,11.05 --no-video`；页面控制台无错误。
- 完整 360 帧导出；FFprobe 核对 codec、分辨率、帧率、帧数、时长、音频；本次校验和与报告在 `docs/export-report.json`（重新运行 `npm run verify` 会生成 `out/export-report.json`）。
- 浏览器实测：播放/暂停/回到开头、拖动、章节跳转、分镜点击、键盘快捷键、安全区不影响导出、PNG 下载、音频跟随、默认自动播放、reduced-motion、非法输入、改内容后循环，见 [tests/acceptance.test.mjs](tests/acceptance.test.mjs) 与 [docs/verification.md](docs/verification.md)。

未验证/不声称的事项：Firefox/Safari、真实移动设备、读屏器人工走查、音频听感的主观混音评价、独立的人类设计评审、真实买家验收。测试是 Chrome/Chromium 自动化，不替代人工视觉评审。

## 来源与边界

- 活动、文案、六组交换、条码、图标、音乐、关键帧均为本次合成。风格关键帧 `inputs/styleframes/` 由参考实现渲染，作为目标设计帧使用，不被参考实现贴进画面。**制作顺序是先有 content/design-tokens 与渲染器，再有目标帧**；它们不是参考实现之前独立存在的人类设计稿或外部参考图，若买家要求独立外部输入图，本包不满足该条。素材哈希和生成方式见 [docs/provenance.md](docs/provenance.md)、[inputs/styleframes/README.md](inputs/styleframes/README.md)。
- 字体是唯一第三方创作素材：Smiley Sans 2.0.1（OFL 1.1）与 IBM Plex Mono（OFL 1.1）；未修改，保留原许可文件。见 [THIRD_PARTY.md](THIRD_PARTY.md)。
- 明确排除：真实售票/支付、真实二维码、后端、真实用户数据、真实品牌联名、真实场地预订。条码仅装饰且写明 `NOT A TICKET`。
- 授权：原创媒体/数据/文档 CC BY 4.0（无用途限制，覆盖 AI 训练、评测、改写），代码 MIT；字体 OFL 1.1。无人类署名或客户委托背书。
