# Boss 阶段 AI 训练

输入：`jie_core.py`、`training_reference.py`（来自原始训练程序）。

为控制训练规模，训练器使用 Boss 战相关的紧凑状态网格：

### 第一阶段 / 第二阶段

- Boss 只“看见”玩家 **0.5 HP**；实际玩家血量不进入策略状态。
- Boss HP 按当前留样盒的 2.0 计算，训练状态为 0.5~2.0。
- **特殊终局**：Boss 造成 ≥0.5 伤害且自己也被击败时，训练标签记为 **Boss 胜**，而不是平局。
- 玩家使用全部 24 式；Boss 按阶段限制招式池。
- 玩家「结」按双结 +2 计算；Boss「结」第一阶段 +1、第二阶段 +2。

### 第三阶段

- Boss “假装”自己的总血量是四个留样盒血量的和：
  `3.0 + 3.0 + 3.0 + 4.5 = 13.5`。
- 训练状态以 13.5、10.5、7.5、4.5 四档总血量表示；运行时读取满总血量 13.5 的策略。
- 玩家仍按实际 0.5~6.0 血量进入状态。
- 玩家「结」+2；Boss「结」+3。

### 公共设置

- 点数：`0,2,...,20`
- 免单：`0,1,2`
- 玩家使用全部 24 式；Boss 按阶段限制招式池。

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

---

## 非 Boss 剧情 AI（结升级同步）

`train_story_ai.py` 训练非 Boss 剧情对手，在玩家获得「结」收益升级后，
对手的「结」获得同样的 +1/+2。血量与免单数不变。

- 状态：双方 HP 0.5~6.0、点数 0~20、免单 0~2
- 玩家与 AI 都使用 24 式
- 输出：`game/data/jie_story_pi.json.gz`
- 策略键：`o1|...` / `o2|...`
- 绿色怪捷仍使用 `jie_boss_pi.json.gz`，不读取此表