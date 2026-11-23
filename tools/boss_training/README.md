# Boss 阶段 AI 训练

输入：`jie_core.py`、`training_reference.py`（来自原始训练程序）。

为控制训练规模，训练器使用 Boss 战相关的紧凑状态网格：

- 玩家 HP：`1,2,3,4,6,8,10,12`（半血单位，即 0.5~6.0）
- Boss HP：第一阶段 `1~4`（0.5~2.0），第二阶段 `1~4`，第三阶段 `1~9`（0.5~4.5）
- 点数：`0,2,...,20`
- 免单：`0,1,2`
- 玩家使用全部 24 式；Boss 按阶段限制招式池。
- 玩家「结」按双结 +2 计算；Boss「结」按阶段 +1/+2/+3 计算。

运行：

```powershell
cd tools/boss_training
python -X utf8 train_boss.py
```

输出：`game/data/jie_boss_pi.json.gz`

策略键格式：

```text
p{phase}|{bossHp},{bossPt},{bossTk},{playerHp},{playerPt},{playerTk}
```

游戏只会在 Boss 战读取该表；其他战斗仍读取原 `jie_pi.json.gz`。
