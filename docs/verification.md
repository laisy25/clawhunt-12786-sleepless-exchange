# 验证记录

日期：2026-12-25  
主机：Windows 11 家庭版 10.0.26300  
运行时：Node 24.14.0、npm 11.9.0、Chrome 159.0.8154.113、Playwright 1.66.1、FFmpeg/ffprobe 8.0.1  
范围：本仓库参考实现与题包；不是买家验收，也不是独立人类评审。

## 1. 干净依赖状态测试

```powershell
npm ci --no-audit --no-fund   # added 2 packages
npm run doctor               # ok:true, Chrome 159.0.8154.113, ffmpeg/ffprobe 8.0.1
npm test
```

结果：**33 / 33 通过，0 失败**，耗时约 13–15 s。测试运行器计数构成为：

- 9 项单元检查：输入 schema、非法 schema、时间线/360 帧、八段切点与 45 帧 / 7-8 帧交替、weekday、WAV 头、字体/许可、无视频替换。
- 23 项浏览器验收子检查：加载/元数据、非空画面、往返渲染一致、8 个段落边界、六张交易卡与 30 fps 帧数、关键帧差异、播放/暂停/重置、声音跟随用户点击、循环关闭停在 12 s、拖动/章节/分镜、键盘、安全区、PNG 导出、分镜 Canvas、音频元数据、可访问名称、账本数据、内容变化后仍驱动、默认自动播放与 reduced-motion、非法内容、控制台/网络、两次独立浏览器启动的字节一致、关键帧清单。
- 1 个测试总括项。

原始测试输出见 [test-output.txt](test-output.txt)。`npm ci` 是干净依赖状态验证，不是在全新 OS 镜像上重装。系统 Chrome 和 FFmpeg 是外部依赖；`npm run browser:install` 可在无 Chrome/Edge 的机器上安装 Playwright Chromium。

## 2. 构建/导出实测

```powershell
node scripts/export.mjs --stills 0.75,2.25,3.75,4.625,6.75,8.25,9.55,11.05 --out out
```

- 退出码 0；耗时 18.58 s；页面 error 0、console error 0。
- 生成 8 张关键帧（`inputs/styleframes/`）与 360 帧（临时，默认删除）。
- 生成 [reference/dist/sleepless-exchange-1080x1920-30fps.mp4](../reference/dist/sleepless-exchange-1080x1920-30fps.mp4)。
- 检索/复核 30 fps 时间基准：0.25 s = 7.5 帧，不能当作整数帧；详见第 2.1 节。

### 2.1 30 fps 下交易卡的帧量化

- 连续时间边界：4.5、4.75、5.0、5.25、5.5、5.75、6.0 s。
- 30 fps 采样帧 135–179（4.5–6.0 s，含头不含尾），对 `getTradeCardAt(frame/30)` 逐帧统计得到 **8/7/8/7/8/7** 帧，共 **45 帧**；对应六张卡，不是 6×8=48 帧，也不是每张 7.5 帧。该结果同时由内容单测和浏览器 `renderAt(frame/30)` 测试断言。
- 代码没有把边界改成整数帧；`getTradeCardAt(t)` 仍按连续时间 0.25 s 计算，30 fps 输出只是按实际帧采样。`inputs/audio/beat-map.json` 和 `timeline.js` 记录了这个帧信息。
- 60 fps 下 0.25 s 才是每张 15 帧；本单固定 30 fps，因此明确以 8/7 交替为验收口径。

实测文件：

| 属性 | 值 | 依据 |
| --- | --- | --- |
| 分辨率 | 1080 × 1920 | ffprobe |
| 帧率 | 30/1 fps | ffprobe `r_frame_rate` / `avg_frame_rate` |
| 视频帧数 | 360 | ffprobe `nb_frames` 与 `-count_frames` 均 360 |
| 时长 | 12.000000 s | ffprobe format |
| 视频编码 | H.264 | ffprobe |
| 音频编码 | AAC, 48 kHz, 2 channels | ffprobe |
| 大小 | 6,605,434 bytes | ffprobe / 文件 |
| SHA-256 | `12417B6000FEB58F5A8EE06EE6329D96BA75312CB18626859274D85B05E8F9FE` | `Get-FileHash` / 报告 |
| 容器 | MP4 (`isom`) | ffprobe |

**独立完整导出复跑**：在相同代码、相同 Chrome、相同 flags、相同 FFmpeg 参数下再完整导出 360 帧，MP4 的 SHA-256 同样为 `12417B6000FEB58F5A8EE06EE6329D96BA75312CB18626859274D85B05E8F9FE`。干净依赖状态下的最终导出也相同。即视频文件在当前环境下字节可复现，而不仅是画面相似。

完整报告：[export-report.json](export-report.json)。

## 3. 关键帧与画面检查

8 张目标关键帧由同一 `drawFrame()` 渲染，时间为 0.75 / 2.25 / 3.75 / 4.625 / 6.75 / 8.25 / 9.55 / 11.05 s。哈希在 `inputs/styleframes/styleframes.json` 和 `docs/asset-manifest.json`。

人工逐帧检查（作者自检，不是独立评审）：

- 0.75 s：倒计时 23:59:59；三行 hooks、时间刻度和安全区正常。
- 2.25 s：标题「失眠者」+ 橙色块、英文名、tagline、日期、时间、场地、SAT 块完整；无文字越界。
- 3.75 s：标题「交易所」的纸白偏移、6H 块和「收睡眠 / 放声音」ticker；没有裁切。
- 4.625 s / 4.75 s：两张相邻交换卡分别左/右对齐，图标、强调色、代码可见；修复了先前小字与大字重叠、代码与图标环相撞的问题。
- 6.75 s：6 小时、SAT 时钟弧、日期与小时刻度；比例正常。
- 8.25 s：旋转票据；场地、时间、60 人、入场提示、`NOT A TICKET`、LIMITED 印章与条码均可见。
- 9.55 s：荧光黄「放声音」、底栏 marquee、背景保持墨黑；未见整屏亮/暗频闪。
- 11.05 s：标题与票据式信息；11.7 s：`00:00 见` 结尾卡；修复了初版「见」盖住时间字符的碰撞。
- 从最终 MP4 抽 2.25 / 4.75 / 11.70 s 复核，版式与网页导出一致（允许 H.264 压缩差异）。

## 4. 确定性：发现了什么、怎么处理

第一次跨启动比较发现：默认 GPU 加速的 Canvas 在 **8.25 s 的旋转票据**上，两个独立 Chrome 启动会得到不同抗锯齿像素（SHA-256 不一致）。这不是画面内容不同，但足以破坏“同时间点完全一致”的验收。

处理：

- `scripts/browser.mjs` 的参考导出/测试统一启动：
  - `--disable-gpu`
  - `--disable-accelerated-2d-canvas`
  - `--force-device-scale-factor=1`
- 使用 CPU 2D 光栅后，两个独立启动在 0.75 / 5.125 / 8.25 s 的 PNG SHA-256 全部一致；该检查已加入 33 项测试。
- 同一页面内，2.333 s、5.125 s 的 seek-away-and-back 比较也通过。
- 完整 360 帧导出复跑得到相同 MP4 字节哈希。

**边界**：普通用户浏览器如果没有这些 flags，旋转边缘仍可能有 GPU 抗锯齿差异。验收/导出以仓库脚本的 headless CPU 环境为准；不声称跨 GPU/浏览器逐像素一致。具体固定栈和未固定项见 [environment.md](environment.md)。

## 5. 音频

```powershell
ffprobe -v error -show_entries format=duration:stream=codec_name,sample_rate,channels inputs/audio/sleepless-exchange.wav
ffmpeg -i inputs/audio/sleepless-exchange.wav -af astats -f null -
```

- PCM s16le，48,000 Hz，2 channels，时长 12.000000 s，2,304,044 bytes。
- 峰值约 −2.41 dBFS，RMS 约 −16.72 dB，无削波；生成脚本无采样，峰值限制在 0.94 以下。
- 浏览器 `Audio` 的 `loadedmetadata` 为 12 s；页面启动时把 2.3 MB WAV fetch 成 blob 并等待 metadata，再允许播放，避免冷启动时 0.2 s 级固定领先。测试点击播放后比较 `audio.currentTime` 与画面时钟，启动后差值 < 0.06 s，seek 到 7.0 s 后 450 ms 再比较仍 < 0.06 s；tick 中漂移纠正阈值为 0.04 s。

音频为机器合成的电子底轨；未做专业监听/混音评价，不声称录音棚级音质。

## 6. 未验证/不声称

- 未做 Firefox、Safari、移动真机、不同 GPU 的逐像素验证；跨 Chrome/FFmpeg 版本只主张能启动、能导出，不主张字节一致。
- 未做读屏器人工走查；仅做 accessible name、role、aria-current、键盘与 reduced-motion 自动检查。
- 未做独立人类视觉评审、独立复现或买家验收；作者自检不能替代这些。
- 没有真实委托、真实客户、真实场地或真实生产数据；没有人类设计师/工程师署名。
- 没有使用图像/视频/音乐生成模型；音频和视觉均为程序生成。LLM 参与代码、文案与文档。
- 没有在所有 B1 订单中做全局去重；[uniqueness.md](uniqueness.md) 说明的是可核对的项目级原创性与无复用证据，最终数据库去重由买家完成。
