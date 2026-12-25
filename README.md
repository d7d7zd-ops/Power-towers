# Power Towers 插电小镇

手机竖屏 3D 塔防（three.js）。只有两个动作：**单指拖线通电，手指一划剪断**。

## 运行

```bash
npm install
npm run dev      # 局域网内手机可直接打开终端里的地址
npm run build    # 产出 dist/index.html（JS/CSS/字体全内联，可离线、可放进 WebView）
npm test         # 机制单测 + 50 关摆位与可通关验证
```

## 操作

| 手势 | 效果 |
| --- | --- |
| 从电池/零件拖到电器 | 接一根新线 |
| 从通电的电器拖出 | 拔下插头，甩到另一台；松在空地就是拔掉 |
| 从打瞌睡的电器拖出 | 反向去找电源 |
| 在空地横划 | 剪断划过的所有电线 |
| 点跷跷板 | 电流换边 |

## 代码结构

- `src/config.js` 全部数值
- `src/specs.js` 50 关设计稿（零件、波次、主题开关）
- `src/levels.data.js` 由 `npm run bake` 生成：自动摆位，机器人试玩定难度，并附一份验证过的示范接线（失败后的“给点提示”用它）
- `src/sim.js` 纯逻辑，不依赖 three，可在 node 里跑
- `src/gfx/` 材质与光照图、程序化模型、特效、舞台、表现层
- `src/audio.js` 全合成音乐与音效

只改某几关时可以只重算这几关：`node tools/bake.mjs 12 26`。改了文案要重跑 `sh tools/font.sh`，否则新字会退回系统字体。

URL 参数：`?l=26` 直达第 26 关，`?q=0..3` 固定画质档（默认按帧率自动降档），`?debug` 暴露 `window.PT`。

字体：站酷快乐体（SIL OFL，见 `tools/font/OFL.txt`）。
