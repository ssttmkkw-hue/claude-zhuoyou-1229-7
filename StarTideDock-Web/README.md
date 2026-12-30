# 星潮船坞（StarTideDock-Web）

离线单机的原创酒馆式自走棋。你在夜航的浮空修船厂招募船员、编排登舰顺序，与七位电脑船长轮流自动交锋，活到最后的人获胜。

世界观、角色、布局、图标、文字、特效与音效全部原创；不含任何第三方素材、代码库、字体或音频。

## 怎么运行

1. 解压到任意文件夹（文件夹名可以有中文和空格）。
2. 双击 `index.html`，浏览器以 `file://` 打开即可。不需要安装软件、启动服务器、联网或登录。
3. 标题页点「新航程」→ 选船长 →「启航」。

双击 `tests.html` 可以跑一遍规则自检，页面显示通过数、失败原因和种子。

目标环境是 macOS 上的 Safari 与 Chrome，鼠标或触控板，1280×720 到 2560×1440。**目前只在 Linux 的无头 Chromium 上做过自动验收**，Safari 与 macOS 没有实测，详见 `docs/known-issues.md`。

## 文档

| 文件 | 内容 |
|---|---|
| `docs/manual.md` | 操作说明：一轮怎么过、鼠标与键盘、设置、潮汐航线、**存档位置与备份恢复**、常见问题 |
| `docs/licenses.md` | 资源许可清单（汇总）；逐文件清单在 `assets/credits.csv` |
| `docs/test-report.md` | 测试报告：规则回归、整局流程、存档、性能实测、离线包验证，以及没有验证的项目 |
| `docs/known-issues.md` | 已知问题 |
| `docs/balance.md` | 45 名船员、8 名船长、三条航线的一览与平衡记录 |

## 存档（简要）

- 自动存档在浏览器的本地存储里，跟着「页面地址」走。移动或改名文件夹、换浏览器、用无痕窗口都会看不到原来的自动存档。
- 「设置 → 导出存档」下载一个 JSON 文件；标题页或设置里「导入存档」读回。换位置、换浏览器、换电脑之前先导出。
- `saves/` 里有随包存档：三份中盘存档（第 5、9、12 轮）、一份演示存档（第 8 轮）、三份潮汐航线选择存档。说明见 `saves/README.txt`。

## 其他入口

- `index.html?scene=full&seed=任意文字&hero=flo&routes=1`：跳过标题页直接开局；同种子同操作结果一致；`routes=1` 打开潮汐航线。
- `index.html?scene=full&auto=1`：电脑代管你的席位，旁观一整局。
- `index.html?scene=practice`：一对一练习。`index.html?scene=sample`：固定数据的演出测试场景。

## 潮汐航线（可选规则）

选船长页下方的开关，默认关闭。第 3 轮起每 3 轮公开三条航线，选一条管三场战斗，按甲板固定号位照顾初始船员：顺风线（1、2 号位首次主动攻击 +3）、雾港线（5、6 号位首次受到的伤害 −3）、回流线（第一名初始船员阵亡后补一架 2/2 无人机）。详见 `docs/manual.md` 第 5 节。

## 目录

| 路径 | 内容 |
|---|---|
| `index.html` / `tests.html` | 游戏入口 / 测试入口 |
| `css/` | 界面样式 |
| `js/core/` | 命名空间、补间、随机数、槽位排布 |
| `js/data/`、`js/rules/` | 船员、船长、平衡表与规则核心（只处理数据） |
| `js/view/` | Canvas 场景、立牌、粒子、主循环 |
| `js/ui/` | DOM 界面与输入 |
| `js/ai/` | 电脑船长（只发命令，不改数据） |
| `js/app/` | 会话、演出导演、对局流程、存档、启动 |
| `js/audio/` | WebAudio 合成音效 |
| `js/test/` | 测试用例与框架（`tests.html` 使用） |
| `assets/` | 立绘、徽章与 `credits.csv` 许可清单 |
| `saves/` | 随包存档 |
| `docs/` | 说明文档 |

以下只在**源工程**里有，离线包里没有：

| 路径 | 内容 |
|---|---|
| `tools/` | 开发、验收、测量与打包脚本（需要 Node 与 Playwright） |
| `shots/` | 每一步的实机截图与录像 |
| `docs/handoff/` | 每一步的交接记录 |
| `docs/balance/`、`docs/perf.json`、`docs/dist-report.json` | 平衡模拟、性能测量、离线包验证的原始数据 |
| `docs/art-brief.md` | 美术缺口与终稿替换规格 |
| `dist/` | 离线包 `StarTideDock-Web.zip`、校验值、文件清单 |

## 开发脚本（源工程）

规则测试：

```bash
node tools/run-tests.js
```

各步验收（第 5 步是总回归）：

```bash
node tools/accept-step5.js
```

性能测量（三个场景各 60 秒 + 连续 10 局内存）：

```bash
node tools/measure.js
```

素材与许可核对：

```bash
node tools/check-assets.js
```

测试报告（由上面几项的实测数据生成，报告本身会进离线包，所以先生成再打包）：

```bash
node tools/test-report.js
```

打包与离线包验证：

```bash
node tools/pack.js
```

```bash
node tools/verify-dist.js
```

录一段未剪辑的实机录像：

```bash
node tools/record.js
```

平衡（改 `js/data/balance.js` 之后）：

```bash
node tools/sim.js --games 1000 --seed bal --routes
```

```bash
node tools/balance-report.js
```

重新生成随包存档（规则版本变了就要重跑）：

```bash
node tools/make-demo.js
```

```bash
node tools/make-saves.js
```
