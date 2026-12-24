<div align="center">
  <img src="build/icon.svg" width="92" alt="Pixelsound 图标" />
  <h1>Pixelsound</h1>
  <p><strong>像素与声，一处精修。</strong></p>
  <p>一款本地优先的 Windows 桌面工作室：无损图像精修、批量图像转换，以及多格式音频转换。</p>

  <p>
    <a href="https://github.com/hhxpoint/pixelsound/releases/latest"><img src="https://img.shields.io/github/v/release/hhxpoint/pixelsound?style=flat-square&color=7C6CFF&label=release" alt="最新版本"></a>
    <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0EA5E9?style=flat-square" alt="Windows 10/11 x64">
    <img src="https://img.shields.io/badge/license-MIT-5EEAD4?style=flat-square" alt="MIT 许可证">
    <a href="https://github.com/hhxpoint/pixelsound/actions/workflows/ci.yml"><img src="https://github.com/hhxpoint/pixelsound/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  </p>

  <p>
    <a href="README.md">English</a> ·
    <a href="docs/USER_GUIDE.md">使用指南</a> ·
    <a href="docs/ARCHITECTURE.md">架构设计</a> ·
    <a href="docs/DESIGN.md">设计系统</a> ·
    <a href="https://github.com/hhxpoint/pixelsound/releases/latest">下载</a>
  </p>
</div>

![Pixelsound 图像工作室](docs/screenshots/image-studio.png)

## 为什么是 Pixelsound

多数格式转换器像一串弹窗。Pixelsound 从一个更克制的想法出发：**原文件永远不是工作副本**。所有修图操作被记录为一份「配方」——方向、裁剪、色彩、水印与输出设置——预览使用轻量代理图，导出时再从原图以完整分辨率执行同一份配方。结果是可重复、可撤销、不伤原片的。

所有处理都在本机完成。无账号、无上传、无遥测、无广告。渲染进程运行在沙箱中，FFmpeg 作为本地子进程运行，输出永不静默覆盖同名文件。

## 核心能力

### 图像工作室

- 非破坏式编辑，撤销/重做，原分辨率导出。
- After / Before / 可拖动 Split 分屏擦除对比，按住 `Space` 随时查看原图。
- 实时 RGB 直方图，常驻底部导出栏显示格式、尺寸与目标目录。
- 裁剪支持三分法参考线、7 种比例预设和精确像素读数。
- 90° 旋转、水平/垂直翻转，裁剪区域随方向变化智能映射。
- 亮度、对比度、饱和度、色温与锐化控制（双击标签恢复默认值）。
- 8 款实时缩略图滤镜，以及黑白、复古效果。
- 文字水印：九宫格位置、字号、不透明度、颜色、边距、纯文字/底板两种样式。
- 自定义图像预设落盘保存（`presets.json`），重启后仍可使用。
- `发送到批量` 将当前修图配方一键带入批量转换。
- JPEG、PNG、WebP、AVIF、TIFF 导出；质量、长边/百分比缩放、EXIF/GPS 清除。
- 命名模板（`{name}`、`{format}`、`{date}`、`{time}`、`{index}`）与防覆盖命名。

### 批量图像转换

- 一次添加最多 500 张图片，共享同一套转换/缩放/压缩配方。
- Web、社交、缩略图、归档四组预设，也可逐项调整。
- 可勾选「应用图像工作室修图」模板，把调色、滤镜、几何变换与水印应用到整批图片，编码参数仍由批量配方控制。
- 队列实时进度、图像并发控制、安全命名。
- 原文件永不覆盖；不支持的图片会被跳过并提示。

### 音频工作室

- 输出 **MP3、M4A (AAC)、WAV、FLAC、OGG (Vorbis)、Opus、AIFF**。
- 交互式波形，可拖动修剪手柄，也可精确输入起止时间、微步进调节或按播放头设为起点/终点。
- 波形 1×/2×/4×/8× 缩放、缩略图导航视口与时间表尺。
- 修剪区间内循环试听；应用内代理音频播放支持跳转与终点自停。
- 类 EBU R128 响度标准化（−16 LUFS），另支持 dB 增益。
- 比特率、采样率、单/立体声、位深、FLAC 压缩级别均可设置。
- 播客、流媒体、无损、语音四组内置预设，另支持自定义音频预设落盘保存。
- 可直接从视频中提取音频（MP4、MKV、MOV、WebM、AVI、M4V、FLV、3GP 等）。
- 批量队列、FFmpeg 并发控制、可取消任务。

### 围绕工具的工作室

- 首页光学台：纯代码 WebGL 棱镜色散装置，按斯涅尔定律追迹光谱扇面；shader 非阻塞异步链接，链接期间与 WebGL 不可用时显示同投影纯代码 SVG 图纸回退；开启减少动态效果时只画静态帧。
- 命令面板（`Ctrl K`）、键盘导航、自绘标题栏。
- 实时任务队列、任务栏进度、批处理完成通知。
- 持久化历史记录：搜索、类型筛选、快速定位、清理。
- 中文 / English 双语界面，Obsidian 暗色与 Porcelain 亮色双主题，本地自托管字体，黄铜点缀的精密仪器视觉风格。
- 所有处理均在本机完成；临时预览代理会自动清理。

## 界面

| 图像工作室 | 音频工作室 |
| --- | --- |
| ![图像工作室](docs/screenshots/image-studio.png) | ![音频工作室](docs/screenshots/audio-studio.png) |

| 批量转换 | 任务队列 |
| --- | --- |
| ![批量转换](docs/screenshots/batch.png) | ![任务队列](docs/screenshots/queue.png) |

| 裁剪 | 历史记录 |
| --- | --- |
| ![裁剪](docs/screenshots/crop.png) | ![历史记录](docs/screenshots/history.png) |

| 首页 | 设置 |
| --- | --- |
| ![首页](docs/screenshots/home.png) | ![设置](docs/screenshots/settings.png) |

## 安装

支持 Windows 10/11 x64。前往
[GitHub Releases](https://github.com/hhxpoint/pixelsound/releases/latest)
下载最新构建：

- **Pixelsound-0.3.0-Setup.exe** — 当前用户安装包，可自定义安装目录。
- **Pixelsound-0.3.0-Portable.exe** — 单文件便携版。

当前构建**未进行代码签名**，Windows SmartScreen 可能提示未知应用。运行前请核对发布页附带的 SHA-256 校验值。

## 工作方式

```mermaid
flowchart LR
  UI["React 渲染进程<br/>沙箱"] -->|"通过 preload 的类型化 IPC"| Main["Electron 主进程<br/>队列 · 设置 · 历史"]
  Main --> Image["Sharp / libvips<br/>图像管线"]
  Main --> AV["FFmpeg / FFprobe<br/>音频管线"]
  Image --> Disk[("本地文件")]
  AV --> Disk
  Main --> Media["ps-media://<br/>支持 Range 的预览"] --> UI
```

- **原文件只读。** 编辑器保存配方，预览从代理副本渲染；导出时用同一配方处理原图。
- **图像操作顺序固定**：EXIF 自动方向 → 旋转 → 翻转 → 裁剪 → 缩放 → 调色/效果 → 锐化 → 水印 → 编码。
- **音频预览使用真实代理。** FFmpeg 生成轻量 MP3 与波形供界面使用；正式导出在主进程执行，并解析进度。
- **队列可靠**：图像/音频分离的并发池、单任务取消、失败重试、原子临时文件重命名、防覆盖命名与历史记录。
- **默认安全**：渲染进程沙箱、`contextIsolation`、界面无 Node 权限、打包版 CSP、令牌化媒体 URL、受控外链。

完整管线、IPC 契约与安全模型见[架构文档](docs/ARCHITECTURE.md)。

## 支持格式

| 方向 | 格式 |
| --- | --- |
| 图像输入 | JPEG、PNG、WebP、AVIF、TIFF、GIF、BMP；HEIC/HEIF 取决于内置图像引擎支持 |
| 图像输出 | JPEG、PNG、WebP、AVIF、TIFF |
| 音频输出 | MP3、M4A (AAC)、WAV、FLAC、OGG (Vorbis)、Opus、AIFF |
| 音频/视频输入 | MP3、WAV、FLAC、M4A/AAC、OGG、Opus、AIFF、WMA、MP4、MKV、MOV、WebM、AVI、M4V、FLV、3GP |

说明：Opus 输出会重采样为 48 kHz（libopus 限制）。WMA 与视频容器目前仅作为音频提取的**输入**；v0.1 不包含视频转码。

## 开发

环境要求：Windows 上安装 Node.js 20+ 与 npm 即可；**不需要 Rust**。FFmpeg/FFprobe 通过 npm 安装并随应用打包。

```bash
git clone https://github.com/hhxpoint/pixelsound.git
cd pixelsound
npm install
npm run dev          # electron-vite 开发模式
npm test             # 单元测试 + 真实 Sharp/FFmpeg 集成测试
npm run build        # 类型检查 + 生产构建
npm run dist         # NSIS 安装包 + 便携版
```

常用脚本：

| 脚本 | 用途 |
| --- | --- |
| `npm run typecheck` | 主进程、preload、渲染进程严格类型检查 |
| `npm test` | 111 项测试，包含真实图像/音频转换 |
| `npm run lint` | ESLint 静态检查（零警告门禁） |
| `npm run audit:i18n` | 检查重复与缺失的中文文案 |
| `npm run capture` | 构建并启动 Electron，端到端生成截图 |
| `npm run icons` | 从 `build/icon.svg` 重新生成 PNG/ICO 图标 |
| `npm run fixtures` | 生成演示风景与音频素材 |

代码地图、环境变量、测试策略与发布流程见[开发指南](docs/DEVELOPMENT.md)。

## 隐私

- 处理过程不依赖网络请求。
- 设置、历史与自定义预设以 JSON 存放于 `%APPDATA%\Pixelsound`。
- 输出只写入你选择的目录（或源文件旁）。
- 临时音频预览位于系统临时目录，并会自动清理。
- 仓库不包含任何用户数据、凭据或第三方数据集。

## 状态与路线

v0.3.0 是当前 Windows 版本，已包含自定义预设、批量套用修图模板、分屏对比与直方图、音频缩放与循环工作台，以及首页 WebGL 光学台。后续方向包括：音频标签与封面编辑、曲线与色温细分调整、更多无损格式、签名安装包、macOS/Linux 构建，以及无界面 CLI。见 [ROADMAP.md](docs/ROADMAP.md)；路线图不是承诺。

## 参与贡献

欢迎提交问题、格式建议与 Pull Request。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 许可证

Pixelsound 源代码以 [MIT License](LICENSE) 开源。
随应用分发的 FFmpeg/FFprobe 可执行文件为 GPL-3.0 组件，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。Pixelsound 名称、标识与界面设计属于本开源项目。

基于 Electron、React、TypeScript、Sharp 与 FFmpeg 构建。
