# 星潮船坞（StarTideDock-Web）

离线单机的原创酒馆式自走棋。玩家在浮空修船厂招募船员、编排登舰顺序、观看自动交锋。

## 怎么运行

解压后双击 `index.html`，浏览器以 `file://` 打开即可。不需要安装软件、启动服务器、联网或登录。

测试入口是 `tests.html`，同样双击运行，页面显示通过数、失败原因和种子。

- `index.html`：真实规则对局。
- `index.html?scene=sample`：固定数据的表现测试场景（第 1 步样片，现用真实规则结算）。
- `index.html?seed=任意文字`：指定种子，同种子同操作结果一致。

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
| `js/app/` | 会话、演出导演、对局流程、启动 |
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
