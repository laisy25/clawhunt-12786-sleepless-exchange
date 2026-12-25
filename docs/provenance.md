# 来源、制作过程与授权

本文件回答四个不同的问题：活动场景是否虚构、素材从哪里来、制作人/制作角色是谁、制作过程是什么。四者分开写，不把“原创虚构”写成“真实委托”，也不把“AI 制作”写成“人类设计师作品”。

## 1. 场景：虚构

- 活动名「失眠者交易所 / SLEEPLESS EXCHANGE」、日期 2027.03.20、场地「河岸仓库 3 号门」、城市「上海」、60 人上限、六组“用睡眠换声音”的交换，均为本次原创设定。
- 没有真实客户、真实主办方、真实售票、真实场地合作、真实人物、真实联系方式或真实生产数据。
- 条码是装饰图形，并标注 `NOT A TICKET`；不编码 URL、票号、支付或身份信息。
- 事件日期在未来，所有人物/组织名称都是虚构的。字体许可证的版权信息是真实的第三方来源，见第 3 节。

## 2. 来源路径与制作角色

**本包走的不是以下两条路径：**

1. 不是“真实委托脱敏”——没有可脱敏的真实项目或客户。
2. 不是“由人类设计师、前端工程师等从业者按真实项目制作”——没有人类设计师/工程师署名，也没有人类作品集。

**本包实际路径：原创虚构活动 + 本次任务的 AI 负责人制作。** 所有代码、文案、数据、音频、图像关键帧均由 AI 在本任务内编写/合成；没有使用生成式图像模型或生成式音乐模型，音频是节点脚本从基础波形合成，视觉是 Canvas 2D 程序绘制。没有把其他项目的代码/素材搬运进来。

客户【来源】条若要求上述两条路径之一，本包在**来源路径**上不满足；这一点不由代码质量、视觉完成度或测试通过率补足。本包不申请豁免，也不将虚构写成真实委托/人类从业者项目。买家应按原条款单独判断完整性。

## 3. 素材与文件来源

| 文件 | 来源/方法 | 许可 | SHA-256（前 16 位） |
| --- | --- | --- | --- |
| `inputs/content.json` | 本次纯手写原创活动数据；无真实事件/人物 | CC BY 4.0 | `8995ffbce6463ac0` |
| `inputs/design-tokens.json` | 本次手写视觉令牌 | CC BY 4.0 | `f220f5e790de3595` |
| `inputs/audio/sleepless-exchange.wav` | `scripts/build-audio.mjs` 从零合成；无采样 | CC BY 4.0 | `c701593ce73c3a1a` |
| `inputs/audio/beat-map.json` | 本次手写时间线/cue；含 30 fps 下 `[8,7,8,7,8,7]` 帧信息 | CC BY 4.0 | `3c8ced93dfeab307` |
| `inputs/styleframes/*.png` | 由 `scripts/export.mjs` 从当前参考实现渲染，作为目标设计帧；参考实现不把它们当贴图；制作顺序见下文 | CC BY 4.0 | 见 `inputs/styleframes/styleframes.json` |
| `reference/assets/fonts/SmileySans-Oblique.*` | Smiley Sans v2.0.1 官方 release（未修改） | OFL 1.1 | `731f22973349404b` (woff2) / `b447d7e781f08bc9` (ttf) |
| `reference/assets/fonts/IBMPlexMono-*.ttf` | Google Fonts `ofl/ibmplexmono`（未修改） | OFL 1.1 | `6a3412f058c7d8df` / `a9b4c49bb299e05b` |
| `reference/dist/sleepless-exchange-1080x1920-30fps.mp4` | 当前参考实现 360 帧 + 合成音频经 FFmpeg 编码 | CC BY 4.0（视频）；代码 MIT | `12417b6000feb58f`（完整哈希见下） |
| `reference/src/*`, `reference/index.html`, `scripts/*`, `tests/*` | 本次 AI 编写；无复制第三方实现 | MIT | 见 `docs/asset-manifest.json` |
| 图标/条码/票据/颗粒/印章/文字排版 | `draw-frame.js` 运行时程序绘制；无外部图片 | CC BY 4.0 / MIT | 随代码 |
| `briefs/`, `TASK.md`, `rubric.md`, `README.md`, `docs/` | 本次撰写 | CC BY 4.0 | 文档在仓库中；代码/媒体哈希见 `docs/asset-manifest.json` |

完整逐文件 SHA-256、字节数与类别见 [asset-manifest.json](asset-manifest.json)。生成命令：

```bash
npm run manifest
```

音频完整 SHA-256：`c701593ce73c3a1a1d0fef941f9f64419b5886d6e728b61abc7e308f1c2285fb`。

视频完整 SHA-256：`12417B6000FEB58F5A8EE06EE6329D96BA75312CB18626859274D85B05E8F9FE`。

文件大小：MP4 6,605,434 字节（1080×1920、30 fps、360 帧、12.000 s、H.264 + AAC）。  
字体来源、版本与许可证全文：

- Smiley Sans：<https://github.com/atelier-anchor/smiley-sans>，v2.0.1 release，OFL 1.1，版权属于 atelierAnchor；许可证文件 `reference/assets/fonts/SmileySans-LICENSE.txt`。
- IBM Plex Mono：<https://github.com/google/fonts/tree/main/ofl/ibmplexmono> / <https://github.com/IBM/plex>，OFL 1.1，许可证文件 `reference/assets/fonts/IBMPlexMono-OFL.txt`。
- 字体未做子集化、改名或再许可。它们是本包唯一的第三方创作素材。

**目标帧的生成顺序（重要）**：先有 `inputs/content.json` 与 `design-tokens.json`，再有 `reference/src/draw-frame.js`，最后由 `scripts/export.mjs` *用参考实现* 渲染 8 张 `inputs/styleframes/`。因此它们是**输出衍生的目标帧**，不是参考实现之前独立存在的人类设计稿或外部参考图；参考实现不读取它们，也不把它们当贴图。制作链在 `inputs/styleframes/README.md` 中同样写明。如果买家要求“输入图必须是独立于参考实现的外部设计资产”，本包不满足该条；本包不把这条包装成已满足。固定的生产环境与版本范围见 [environment.md](environment.md)。

## 4. 制作过程与验证

1. 写委托的三轮演进和输入数据；先固定 12 s / 8 段 / 0.25 s 连续边界的时间线，并记录 30 fps 下交易窗口是 45 帧（8/7 帧交替）。
2. 用普通 JavaScript 手写 `draw-frame.js` 场景；所有图标、条码、票据、刻度、纸张颗粒均为 Canvas 指令。
3. 用 Node 写 `build-audio.mjs`，按 120 BPM 做 12 s 立体声合成（kick / snare / hat / bass / pad / pluck / noise），输出 48 kHz 16-bit WAV。用 ffprobe 核对 12.000 s、L/R、峰值约 −2.4 dBFS，不削波。
4. 用 Playwright 启动真实 Chrome，以页面 `renderAt(t)` 渲染关键帧和 360 帧 JPEG；FFmpeg 合成 MP4。关键帧在写入 `inputs/styleframes/` 前由同一渲染器产生。
5. 用 Node test + Playwright 做 33 个测试；检查时间线、30 fps 下交易卡的 7/8 帧采样、内容替换、错误输入、键盘、导出 PNG、音频同步、变长循环、同时间像素哈希与跨启动一致性。
6. 用 `docs/verification.md` 记录环境、命令、结果、未验证项。

**数据/隐私**：没有真实用户、交易、位置轨迹、联系方式、设备标识、账号或凭证。`content.json` 只有合成文案和通用地点/人数。字体许可证中的第三方版权信息是有意保留的许可元数据。

**人类参与**：无人类设计师、插画师、音频工程师、前端工程师或客户参与。没有宣称任何人类专业资历。“视觉设计/前端 QA 清单”是评审方法，不是人类签署。

**生成模型/工具**：本包未使用图像生成模型、视频生成模型或音乐生成模型；视觉由 Canvas 程序生成，音乐由数学波形合成。LLM 参与代码、文档、数据文本的编写；所有产物已保存为可审计文件。

## 5. 授权摘要

- **代码**：MIT（`LICENSE-CODE.md`），可修改、再分发、商用、训练/评测。
- **原创媒体、数据、文档**：CC BY 4.0（`LICENSE-ASSETS.md` 与 `licenses/CC-BY-4.0.txt`）。CC BY 4.0 对使用目的不作限制，因此复制、改编、再发布、商业使用以及 AI 训练、微调、评测、benchmark 与数据集再分发均在许可范围内；需署名、链接许可证、标明修改。本包另以文字明确声明允许这些用途（并非声称 CC BY 法律文本逐字出现“AI training”）。
- **字体**：OFL 1.1，不重新许可；再分发字体时保留版权与许可证。
- **参考视频**：作为原创媒体按 CC BY 4.0 提供；其中的代码按 MIT。视频的 H.264/AAC 编码不引入第三方创作内容。
- 本包不包含 npm 依赖的源码；`node_modules` 不随包分发。运行时无第三方 JS 依赖。
- 任何使用都不应暗示作者或平台为你的使用背书；也不要把虚构活动误当真实售票活动。

## 6. 复现命令

```bash
npm ci
npm run audio       # 从零重建 WAV（确定性）
npm run styleframes # 重建 8 张目标关键帧
npm run export      # 360 帧 + MP4
npm run verify      # 关键帧 + MP4 + 报告
npm test            # 33 个测试
npm run manifest    # 重写 docs/asset-manifest.json 哈希
```

## 7. 未验证与边界

- 没有独立人类评审；没有真实买家验收；没有 Firefox/Safari 验证；没有移动真机验证；没有屏幕阅读器人工走查。
- 音频是程序合成的展示用底轨，未经过专业混音/母带审核；听感是主观项。
- 字体跨浏览器字宽会有细微差异；参考保证在随包 Chrome 环境内可复现，不保证跨渲染器逐像素一致。
- 若验收要求“真实委托脱敏”或“人类从业者按真实项目制作”的来源路径，见第 2 节：本包不满足该路径要求，不能用其他部分的完成度替代。
