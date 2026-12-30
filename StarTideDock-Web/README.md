# 星潮船坞（StarTideDock-Web）

离线单机的原创酒馆式自走棋。玩家在浮空修船厂招募船员、编排登舰顺序、观看自动交锋。

## 怎么运行

解压后双击 `index.html`，浏览器以 `file://` 打开即可。不需要安装软件、启动服务器、联网或登录。

测试入口是 `tests.html`，同样双击运行，页面显示通过数、失败原因和种子。

- `index.html`：标题页 → 新航程 → 选船长 → 八人整局（你对七名电脑船长）。
- `index.html?scene=full&seed=任意文字&hero=flo`：跳过标题页直接开一局，同种子同操作结果一致。
- `index.html?scene=full&auto=1`：电脑代管你的席位，可以旁观一整局。
- `index.html?scene=practice`：双人练习（第 2 步的对局）。
- `index.html?scene=sample`：固定数据的表现测试场景（第 1 步样片，用真实规则结算）。

## 存档在哪里

- 自动存档写在浏览器的本地存储里（键名 `std.save.a` 与 `std.save.b`，两份轮流写，带版本、序号与校验）。每次有效的招募操作后保存一次，出航前另存一份完整快照。
- 浏览器按「页面地址」区分本地存储：把文件夹挪到别处、换一个浏览器、用无痕窗口，都会看不到原来的自动存档。部分浏览器对 `file://` 页面会直接禁用本地存储，这时标题页会用红字提示，游戏照常能玩。
- 任何时候都可以在「设置 → 导出存档」下载一个 JSON 文件，在标题页或设置里「导入存档」读回来。换电脑、换浏览器、备份进度都用这个办法。
- `saves/demo-midgame.json` 是随包的中盘演示存档（第 8 轮），标题页「载入演示存档」可以直接进入。

## 目录

| 路径 | 内容 |
|---|---|
| `index.html` / `tests.html` | 游戏入口 / 测试入口 |
| `css/` | 界面样式 |
| `js/core/` | 命名空间、补间、随机数、槽位排布 |
| `js/data/`、`js/rules/` | 船员数据与规则核心（只处理数据） |
| `js/view/` | Canvas 场景、立牌、粒子、主循环 |
| `js/ui/` | DOM 界面与输入 |
| `js/ai/` | 电脑船长（只发命令，不改数据） |
| `js/app/` | 会话、演出导演、对局流程、存档、启动 |
| `saves/` | 中盘演示存档 |
| `js/audio/` | WebAudio 合成音效 |
| `js/test/` | 测试用例与框架 |
| `assets/` | 素材与 `credits.csv` 许可清单 |
| `docs/handoff/` | 每一步的交接记录 |
| `tools/` | 开发与验收脚本（需要 Node 与 Playwright，玩家不需要） |
| `shots/` | 实机截图与录像 |

## 开发脚本

```bash
node tools/run-tests.js
```

```bash
node tools/accept-step3.js
```

```bash
node tools/make-demo.js
```

```bash
node tools/accept-step2.js
```

```bash
node tools/check-input.js
```

```bash
node tools/accept-step1.js
```

```bash
node tools/gen-art.js
```

各步的验收结果见 `docs/handoff/`。
