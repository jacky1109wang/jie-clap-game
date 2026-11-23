# 音效素材与授权

## 龙吼来源

- 名称：**Monster Bellowing**
- 作者：Thanra
- 来源：<https://creazilla.com/media/audio/15414887/monster-bellowing>（Creazilla，原始素材来自 Freesound）
- 授权：**CC0 1.0 Universal（公共领域）**
- 授权文本：<https://creativecommons.org/publicdomain/zero/1.0/>
- 原始文件：[monster-bellowing-cc0.flac](monster-bellowing-cc0.flac)

## 本游戏中的派生文件

| 文件 | 来源片段 | 处理 |
|---|---|---|
| `dragon-cyan.wav` | 原素材约 0.35s–3.20s 的第一段低吼 | 裁剪、淡入淡出、高通/低通、峰值归一化 |
| `dragon-gold.wav` | 原素材约 7.28s–10.13s 的第二段低吼 | 裁剪、降调（约 0.78×）、叠层、低频增强、失真染色、压缩、峰值归一化 |

金龙波版本刻意做得比青龙波更长、更低、更厚，以体现更强的气势。

## 其他音效

除上述两段龙吼外，游戏的点击、出招、格挡、受击、胜负结算等音效均由 `game/js/audio.js`
使用 Web Audio API 实时合成，不包含外部采样，也没有背景音乐。

## 说明

CC0 不要求署名；这里保留作者与来源信息，便于追溯和后续替换素材。
