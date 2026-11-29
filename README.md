# 终之空 · 属性价值计算器（桌面便携版）

终之空属性价值计算器 Windows 桌面端（Edge WebView2 + 本地轻量服务 + 模块化前端 + 在线增量热更新）。

## 功能特性
- **独立便携桌面窗口**：双击 `zzk-value-calc.exe` 直接启动，无需浏览器。
- **模块化拆分**：前端按 `index.html`、`css/`、`js/*.mjs` 分模块封装，后端按 `src/{config,storage,server,updater,window,main}.py` 拆分。
- **本地 JSON 自动存档**：所有面板、新增属性、占比、覆盖率、技能等级、魔晶、特效和上次分页自动保存到 `userdata/state.json`，重开自动恢复。
- **重置提升保留基础**：顶栏「重置提升」仅清零提升率相关输入，保留基础面板与全部基础配置。
- **源码级乘区口径**：
  - 冷却缩短（默认 `35%`，上限 `50%`）与时间流速（上限 `100%`，`CD ÷ (1 + min(1, 时速))`）按地图源码公式仅作用于本体；
  - 常规词条严格锁定本体/特效占比（基础面板仅作稀释底数）；
  - 新增特效按等效强化自适应占比（默认 `0.5/s = 3.0%`，经验区间 `2.5%~3.5%`）并入总提升与单项提升，同时完整计算基础与新增特效伤害及特效伤害加深。
- **自动更新检测与增量热更新**：启动时静默检测 `update/latest.json`，按文件 SHA-256 增量下载变化文件，前端公式/界面更新无需重下 `.exe`。

## 在线更新源地址
- 主源（jsDelivr CDN）：`https://cdn.jsdelivr.net/gh/AmanoKaguY/zzkcalc@main/update/latest.json`
- 备用镜像 1：`https://fastly.jsdelivr.net/gh/AmanoKaguY/zzkcalc@main/update/latest.json`
- 备用镜像 2（GitHub Raw）：`https://raw.githubusercontent.com/AmanoKaguY/zzkcalc/main/update/latest.json`

## 开发与发版
```powershell
# 1. 运行端到端测试（含 WebView2 与增量更新测试）
python tests/test_app.py

# 2. 打包便携版 exe（输出到 ../../ZZKValueCalc）
python build.py

# 3. 刷新在线增量更新清单并推送到 GitHub
python publish_manifest.py --notes "本次更新说明"
git add .
git commit -m "update"
git push
```
