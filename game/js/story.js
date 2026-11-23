/**
 * 故事模式 demo 数据。
 *
 * 本次实现序章「旧礼堂」、第一章「橘子树角落」、第二章「工坊 / 盥洗廊」。
 * 第三章及之后只显示“未开放”，不展示章节名。
 *
 * 对手招式规则：
 * - 对手的防御招式必须对应当前玩家可用的攻击；玩家还没有高费攻击时，对手不使用大防。
 * - 对手的攻击必须是玩家当前防御招式可以处理的；世界末日作为例外。
 */

const INITIAL_SKILLS = [1, 2, 9, 11, 14];

export const STORY_INITIAL_SKILLS = INITIAL_SKILLS;

export function createStoryProgress() {
  return {
    version: 1,
    completed: [],
    unlocked: ["prologue"],
    skills: [...INITIAL_SKILLS],
    memories: [],
    ending: null,
    bonuses: { hp: 0, pt: 0, tk: 0, opGain: 0 },
  };
}

export function normalizeStoryProgress(raw) {
  const base = createStoryProgress();
  if (!raw || typeof raw !== "object") return base;
  return {
    version: 1,
    completed: Array.isArray(raw.completed) ? [...new Set(raw.completed.filter((id) => typeof id === "string"))] : [],
    unlocked: Array.isArray(raw.unlocked) && raw.unlocked.length
      ? [...new Set(["prologue", ...raw.unlocked.filter((id) => typeof id === "string")])]
      : base.unlocked,
    skills: Array.isArray(raw.skills) && raw.skills.length
      ? [...new Set(raw.skills.filter((id) => Number.isInteger(id) && id >= 1 && id <= 24))]
      : base.skills,
    memories: Array.isArray(raw.memories) ? [...new Set(raw.memories.filter((id) => typeof id === "string"))] : [],
    ending: typeof raw.ending === "string" ? raw.ending : null,
    bonuses: {
      hp: Number(raw.bonuses?.hp) || 0,
      pt: Number(raw.bonuses?.pt) || 0,
      tk: Number(raw.bonuses?.tk) || 0,
      opGain: Number(raw.bonuses?.opGain) || 0,
    },
  };
}

export function chapterUnlocked(progress, chapterId) {
  return progress.unlocked.includes(chapterId);
}

export function chapterCompleted(progress, chapterId) {
  return progress.completed.includes(chapterId);
}

export function applyChapterRewards(progress, chapter) {
  if (!chapter.rewards) return progress;
  for (const sid of chapter.rewards.skills || []) {
    if (!progress.skills.includes(sid)) progress.skills.push(sid);
  }
  for (const memory of chapter.rewards.memories || []) {
    if (!progress.memories.includes(memory)) progress.memories.push(memory);
  }
  const bonuses = chapter.rewards.bonuses || {};
  progress.bonuses.hp += Number(bonuses.hp) || 0;
  progress.bonuses.pt += Number(bonuses.pt) || 0;
  progress.bonuses.tk += Number(bonuses.tk) || 0;
  progress.bonuses.opGain += Number(bonuses.opGain) || 0;
  if (chapter.next && !progress.unlocked.includes(chapter.next)) {
    progress.unlocked.push(chapter.next);
  }
  return progress;
}

export function storySkillIds(progress) {
  return [...progress.skills].sort((a, b) => a - b);
}

/**
 * 章节入场时的固定招式/心印。
 * 即使玩家已经通关后面章节，回到前面的章节也只用当时已解锁的内容。
 */
export function storyEntryState(chapterId) {
  const index = STORY_CHAPTERS.findIndex((chapter) => chapter.id === chapterId);
  const skills = [...INITIAL_SKILLS];
  const bonuses = { hp: 0, pt: 0, tk: 0, opGain: 0 };
  for (let i = 0; i < Math.max(0, index); i += 1) {
    const chapter = STORY_CHAPTERS[i];
    if (!chapter.rewards) continue;
    for (const sid of chapter.rewards.skills || []) {
      if (!skills.includes(sid)) skills.push(sid);
    }
    const b = chapter.rewards.bonuses || {};
    bonuses.hp += Number(b.hp) || 0;
    bonuses.pt += Number(b.pt) || 0;
    bonuses.tk += Number(b.tk) || 0;
    bonuses.opGain += Number(b.opGain) || 0;
  }
  if (chapterId === "finale") {
    // 未结之命：进入绿厅时再 +1 HP，并带一次致命保护。
    bonuses.hp += 1;
    bonuses.fatalShield = true;
  }
  return { skills: skills.sort((a, b) => a - b), bonuses };
}

export const STORY_CHAPTERS = [
  {
    id: "prologue",
    order: "序章",
    title: "旧礼堂",
    label: "序章 · 旧礼堂",
    summary: "蓝色桌台、发光白板与一个纸人。",
    scene: "prologue",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "prologue",
        lines: [
          { speaker: "旁白", text: "旧礼堂的灯还亮着。蓝色升降桌台排成几列，桌侧的卡扣没有扣回去。" },
          { speaker: "旁白", text: "最前面的白板上留着一个没擦干净的卡通脸，只剩一只眼睛。粉笔槽里搁着一支没有笔帽的触控笔。" },
          { speaker: "你", text: "……" },
          { speaker: "阿结", text: "先别起来。你压着我的角了。" },
          { speaker: "阿结", text: "你连自己叫什么都不知道。但你在这里待过四年，四年足够把名字磨掉。" },
          { speaker: "旁白", text: "你记得桌沿有一道刻痕，却不记得是谁刻的。" },
          { speaker: "阿结", text: "那就先拍两下。第一下告诉走廊你还在，第二下决定谁先开口。", effect: "clap" },
          { speaker: "旁白", text: "讲台后面，一个纸人慢慢站了起来。它的边角被压得很平，像从旧书里剪下来的。" },
          { speaker: "纸人·试印", text: "试印。请。" },
        ],
      },
      {
        type: "battle",
        scene: "prologue",
        opponent: {
          id: "paper-man",
          name: "纸人·试印",
          tag: "TRIAL",
          hp: 1,
          pt: 2,
          tk: 1,
          deck: [
            { sid: 9, weight: 4 },
            { sid: 11, weight: 3 },
            { sid: 14, weight: 2 },
            { sid: 1, weight: 1 },
          ],
        },
      },
      {
        type: "dialogue",
        scene: "prologue",
        lines: [
          { speaker: "阿结", text: "你赢了。比试印多一点。" },
          { speaker: "旁白", text: "纸人从胸腔里掉出一张空白的签收单，纸边还带着旧礼堂的灰。" },
          { speaker: "阿结", text: "别看了。这张单子不是你的。" },
          { speaker: "旁白", text: "你想起某个下午：蓝色桌台升到胸口高，窗外有人在喊，粉笔灰在光里飘。" },
          { speaker: "阿结", text: "记忆不是一下子回来的。先记住这个下午，再去记下一件。" },
          { speaker: "旁白", text: "走廊尽头亮着一盏绿灯。灯下贴着一张旧通知：" },
          { speaker: "旁白", text: "“绿厅，非工作人员勿入。”" },
        ],
      },
    ],
    rewards: {
      skills: [],
      memories: ["蓝色桌台的高度"],
      bonuses: {},
      text: "序章完成 · 第一章「橘子树角落」已解锁 · 记忆碎片：蓝色桌台的高度",
    },
    next: "chapter1",
  },
  {
    id: "chapter1",
    order: "第一章",
    title: "橘子树角落",
    label: "第一章 · 橘子树角落",
    summary: "橘子树、器材库与一沓旧票。",
    scene: "yard",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "旁白", text: "旧区边缘的空场。一棵橘子树长在围墙和器材库之间，橘子落在白线边，没有人捡。" },
          { speaker: "旁白", text: "器材库门口摆着一张旧木桌，桌上是一本借还登记本。借出那一栏，比归还长。" },
          { speaker: "阿结", text: "你以前来过这里。也许是来借球，也许是来还什么。" },
          { speaker: "老票", text: "新来的？你身上有旧账的味道。" },
          { speaker: "阿结", text: "别听他胡说，他连自己的借还本都记不清。" },
          { speaker: "老票", text: "名字不值钱。值钱的是你还没还的那一次。" },
          { speaker: "你", text: "……" },
          { speaker: "老票", text: "四年。四年里借出去的东西，最后都要有个去处。" },
          { speaker: "旁白", text: "橘子树的影子落在登记本上，像一条很慢的河。" },
        ],
      },
      {
        type: "battle",
        scene: "yard",
        opponent: {
          id: "guards",
          name: "纸扎看守",
          tag: "LEDGER",
          hp: 1.5,
          pt: 2,
          tk: 1,
          deck: [
            { sid: 9, weight: 3 },
            { sid: 11, weight: 3 },
            { sid: 14, weight: 2 },
            { sid: 1, weight: 2 },
          ],
        },
      },
      {
        type: "dialogue",
        scene: "ticket",
        lines: [
          { speaker: "旁白", text: "看守散成纸屑。老票把借还本合上，从窗口后面站起来。窗口里有一盏很旧的台灯。" },
          { speaker: "老票", text: "登记本上，借出那一栏比归还长。你知道为什么吗？" },
          { speaker: "你", text: "……" },
          { speaker: "老票", text: "因为归还的人，通常不会再回来。" },
          { speaker: "旁白", text: "你想起一只气不太足的球，被推进操场草丛；第二天又被人翻出来。" },
          { speaker: "阿结", text: "旧区的球，总是有人藏，也总是有人找。" },
        ],
      },
      {
        type: "battle",
        scene: "ticket",
        opponent: {
          id: "old-ticket",
          name: "老票",
          tag: "TICKET",
          hp: 2.5,
          pt: 2,
          tk: 1,
          deck: [
            { sid: 9, weight: 3 },
            { sid: 14, weight: 3 },
            { sid: 15, weight: 2 },
            { sid: 11, weight: 2 },
            { sid: 1, weight: 1 },
          ],
        },
      },
      {
        type: "dialogue",
        scene: "ticket",
        lines: [
          { speaker: "老票", text: "你以为你赢了？你只是让我少了一张票。" },
          { speaker: "旁白", text: "你把那张空白签收单放在桌上。老票没有接。" },
          { speaker: "老票", text: "……这张单子，不是绿厅的。" },
          { speaker: "老票", text: "是上一个你，留给我抵账的。" },
          { speaker: "阿结", text: "上一个你？" },
          { speaker: "老票", text: "每个来这里的人，都带着同一片旧区的影子。只是有些人记得，有些人忘了。" },
          { speaker: "旁白", text: "你想起橘子落在跑道边，滚进草丛；有人弯腰去捡，起身时天已经暗了。" },
          { speaker: "阿结", text: "记住这个。这是第二块。" },
          { speaker: "老票", text: "行了。第一章到这里。" },
          { speaker: "旁白", text: "老票把器材库后门的钥匙推过来。钥匙牌上写着“工坊”。" },
        ],
      },
    ],
    rewards: {
      skills: [3, 13],
      memories: ["操场草丛里的旧球"],
      bonuses: { opGain: 1 },
      text: "第一章完成 · 解锁：致命、大防、回响结 · 记忆碎片：操场草丛里的旧球",
    },
    next: "chapter2",
  },
  {
    id: "chapter2",
    order: "第二章",
    title: "工坊 / 盥洗廊",
    label: "第二章 · 工坊 / 盥洗廊",
    summary: "小圆柱木块、自行车模型与漏水的走廊。",
    scene: "workshop",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "旁白", text: "工坊的长桌上摆着一排小圆柱形木块，大小不一；有一块滚到了桌脚边。" },
          { speaker: "旁白", text: "台钳上夹着半辆自行车模型，链条还没有装。灯管一闪一闪，墙上的安全操作规范被铅笔划了一道。" },
          { speaker: "旁白", text: "走廊尽头的盥洗廊一直在漏水。第三个隔间上方在滴，水落进一只塑料桶。" },
          { speaker: "钉三", text: "别踩那摊水。第三格上面在漏，报修单贴了，没人来。" },
          { speaker: "阿结", text: "他数了三年零件。" },
          { speaker: "钉三", text: "三年，七千三百零一次输。你猜我为什么还在这儿？" },
          { speaker: "你", text: "……" },
          { speaker: "钉三", text: "因为只要还在装，就还没装完。四年里，我装坏过很多辆。" },
          { speaker: "旁白", text: "水桶已经满了，桶沿搭着一块旧抹布。工坊里有一股木屑和机油混在一起的味道。" },
        ],
      },
      {
        type: "battle",
        scene: "wash",
        opponent: {
          id: "wash-apprentice",
          name: "修车学徒",
          tag: "WASH",
          hp: 2,
          pt: 2,
          tk: 1,
          deck: [
            { sid: 1, weight: 3 },
            { sid: 5, weight: 1 },
            { sid: 14, weight: 2 },
            { sid: 11, weight: 2 },
            { sid: 9, weight: 2 },
          ],
        },
      },
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "旁白", text: "水声停了一拍。学徒把拖把靠在墙边，退进走廊的暗处。" },
          { speaker: "钉三", text: "你知道自行车模型最难装的是哪一步吗？" },
          { speaker: "你", text: "……" },
          { speaker: "钉三", text: "不是链条。是你明知道装完还会拆，还是要把每一节都对准。" },
          { speaker: "旁白", text: "你想起午后的工坊：小圆柱木块在桌上排成一条歪歪扭扭的路，有人用它们搭桥。" },
          { speaker: "阿结", text: "第三块。" },
        ],
      },
      {
        type: "battle",
        scene: "workshop",
        opponent: {
          id: "ding-san",
          name: "钉三",
          tag: "WORKSHOP",
          hp: 3,
          pt: 2,
          tk: 1,
          deck: [
            { sid: 1, weight: 2 },
            { sid: 5, weight: 2 },
            { sid: 10, weight: 2 },
            { sid: 14, weight: 2 },
            { sid: 13, weight: 2 },
          ],
        },
      },
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "钉三", text: "你赢了。帮我把这枚螺丝拧下来。" },
          { speaker: "旁白", text: "你接过螺丝刀。台钳上的自行车前叉很紧，比你记得的更紧。" },
          { speaker: "钉三", text: "……原来这么紧。" },
          { speaker: "钉三", text: "去吧。白板室那边有个丫头，和你一样，想找绿厅问个问题。" },
          { speaker: "旁白", text: "你想起工坊窗外的雨，落在铁皮雨棚上，声音很密。有人把自行车模型举起来，链条在灯下发亮。" },
          { speaker: "阿结", text: "四年不是一个数字。是很多个这样的下午，叠在一起。" },
          { speaker: "旁白", text: "你把自行车模型钥匙扣收进掌心。钥匙牌背面刻着鸟在书本上空飞翔。" },
        ],
      },
    ],
    rewards: {
      skills: [4, 5, 10, 15, 17],
      memories: ["工坊里的小圆柱木块", "漏水走廊的脚步声"],
      bonuses: { hp: 1 },
      text: "第二章完成 · 解锁：地波、片波、反弹、吸、拉、厚掌",
    },
    next: "chapter3",
  },
  {
    id: "chapter3",
    order: "第三章",
    title: "白板室",
    label: "第三章 · 白板室",
    summary: "会发光的白板、倒影与镜面。",
    scene: "prologue",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "prologue",
        lines: [
          { speaker: "旁白", text: "旧值班室的白板还亮着。上面留着一个没擦干净的卡通脸，旁边是被擦掉一半的字。" },
          { speaker: "旁白", text: "蓝色桌台被推到墙边，卡扣露在外面。白露站在白板前，手里转着一支触控笔。" },
          { speaker: "白露", text: "你也是来问问题的？" },
          { speaker: "阿结", text: "她是来赢的。" },
          { speaker: "白露", text: "赢和问问题，不冲突。" },
          { speaker: "白露", text: "我想问绿厅——如果一个人被记成输家，他做的那些事，还算不算数？" },
          { speaker: "旁白", text: "你想起白板上曾经画过一只很丑的鸟，被值日生擦掉一半。" },
        ],
      },
      { type: "battle", scene: "prologue", ai: "nash", opponent: { id: "bai-lu-1", name: "白露", tag: "MIRROR", hp: 2, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "prologue",
        lines: [
          { speaker: "白露", text: "你赢了。别把触控笔放回去，它本来就不该在这儿。" },
          { speaker: "旁白", text: "白板上的卡通脸忽然多了一个对话框，里面是空的。" },
          { speaker: "阿结", text: "退后一点。它要出来了。" },
        ],
      },
      { type: "battle", scene: "prologue", ai: "nash", opponent: { id: "zhaoying", name: "照影", tag: "REFLECTION", hp: 3, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "prologue",
        lines: [
          { speaker: "照影", text: "你赢不了我。我就是你。" },
          { speaker: "旁白", text: "你收起招式。照影停在原地，像一块不知道下一步该复制什么的镜子。" },
          { speaker: "阿结", text: "它只会复制“打”。你不会。" },
          { speaker: "白露", text: "绿厅见。到时候，我不会再让你。" },
          { speaker: "旁白", text: "你想起白板前值日生擦不掉的那只小鸟，和粉笔槽里断成两截的粉笔。" },
        ],
      },
    ],
    rewards: {
      skills: [7, 6, 21],
      memories: ["白板擦不掉的涂鸦"],
      bonuses: { opGain: 1 },
      text: "第三章完成 · 解锁：气波、派波、收、双结 · 记忆碎片：白板擦不掉的涂鸦",
    },
    next: "chapter4",
  },
  {
    id: "chapter4",
    order: "第四章",
    title: "看台",
    label: "第四章 · 看台",
    summary: "鼓点、看台与午间监控。",
    scene: "yard",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "旁白", text: "旧区中央的看台。地面刚拖过，白色边线还没有干。看台前沿摆着一面没有皮的鼓。" },
          { speaker: "旁白", text: "鼓婆站在看台边，手里拿着鼓槌。看台后面的小监控间亮着红灯。" },
          { speaker: "鼓婆", text: "都到齐了？" },
          { speaker: "阿结", text: "今天没有音乐。" },
          { speaker: "鼓婆", text: "正好。听鼓。" },
          { speaker: "旁白", text: "午间广播里，闭眼操的前奏从同一只旧喇叭里传出来。" },
        ],
      },
      { type: "battle", scene: "yard", ai: "nash", opponent: { id: "drum-team", name: "无声鼓队", tag: "DRUM", hp: 2.5, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "旁白", text: "鼓队停下来，鼓槌悬在半空。鼓婆从看台前沿走下来。" },
          { speaker: "鼓婆", text: "你听见了吗？" },
          { speaker: "你", text: "……" },
          { speaker: "鼓婆", text: "真正输的那一次，是没有声音的。" },
        ],
      },
      { type: "battle", scene: "yard", ai: "nash", opponent: { id: "drum-granny", name: "鼓婆", tag: "STAND", hp: 4, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "鼓婆", text: "绿厅的账本没有脸。它只认数。你去了，记得多拍两下。" },
          { speaker: "旁白", text: "值夜人坐在监控间的屏幕前，手里转着一支笔。屏幕里是午睡时合上的眼睛。" },
          { speaker: "旁白", text: "你想起看台前有人把衣摆塞进裤腰；也想起午休时教室里很轻的呼吸声。" },
          { speaker: "阿结", text: "这些也算数。别让账本替你决定它们算不算。" },
        ],
      },
    ],
    rewards: {
      skills: [19, 20],
      memories: ["看台鼓点的回声", "午间闭眼操"],
      bonuses: { hp: 1 },
      text: "第四章完成 · 解锁：摩擦、大摩、龙息护脉",
    },
    next: "chapter5",
  },
  {
    id: "chapter5",
    order: "第五章",
    title: "旧操场",
    label: "第五章 · 旧操场",
    summary: "草丛里的旧球、看台与龙息。",
    scene: "yard",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "旁白", text: "自由活动时刻。旧操场空出一大块，足球门和篮球架之间没有人排队。" },
          { speaker: "旁白", text: "看台下面的草丛里藏着几只旧球，气不太足。橘子树的影子落在跑道上。" },
          { speaker: "青鳞", text: "你听见了？" },
          { speaker: "你", text: "……" },
          { speaker: "青鳞", text: "那是青龙。它已经死了三百年，但每隔一段时间，还是会叫。" },
          { speaker: "阿结", text: "龙也会不甘心啊。" },
          { speaker: "青鳞", text: "不。龙只是想让天知道，它来过。" },
        ],
      },
      { type: "battle", scene: "yard", ai: "nash", opponent: { id: "qing-disciple", name: "青鳞的徒弟", tag: "DRAGON", hp: 3, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "旁白", text: "徒弟收起手。旧操场只剩风声，草丛里的旧球被风吹得轻轻动了一下。" },
          { speaker: "青鳞", text: "青龙波不是攻击。它是把胸口那口气吐出去。" },
          { speaker: "你", text: "……" },
          { speaker: "青鳞", text: "你也有那口气。只是你一直没找到方向。" },
        ],
      },
      { type: "battle", scene: "yard", ai: "nash", opponent: { id: "qing-lin", name: "青鳞", tag: "DRAGON", hp: 5, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "yard",
        lines: [
          { speaker: "青鳞", text: "去吧。绿厅里有一条金色的龙。它比你听过的所有声音都老。" },
          { speaker: "旁白", text: "你想起体锻课的自由活动：有人从草丛里翻出旧球，拍了两下，又放回去。" },
          { speaker: "旁白", text: "你想起橘子落在跑道边，谁也没有捡。四年里，那些橘子每年都落。" },
          { speaker: "阿结", text: "记住这些。它们比账本上的数字重。" },
        ],
      },
    ],
    rewards: {
      skills: [8, 16, 22],
      memories: ["草丛里的旧球", "旧操场的风"],
      bonuses: { hp: 1 },
      text: "第五章完成 · 解锁：青龙波、大吸、青龙收、长息",
    },
    next: "chapter6",
  },
  {
    id: "chapter6",
    order: "第六章",
    title: "旧办公楼 / 监控间",
    label: "第六章 · 旧办公楼 / 监控间",
    summary: "监控屏幕、蓝色桌台与最后一扇门。",
    scene: "workshop",
    playable: true,
    steps: [
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "旁白", text: "旧办公楼三层。蓝色升降桌台被推到走廊里，台面全部升起，卡扣扣在桌侧。" },
          { speaker: "旁白", text: "监控间的门虚掩着，里面是一面由小屏幕组成的墙。数数坐在门口，面前摆着一本账、一把算盘。" },
          { speaker: "数数", text: "姓名？" },
          { speaker: "你", text: "……" },
          { speaker: "数数", text: "无名。二十式。五枚心印。可以进。" },
          { speaker: "阿结", text: "等等，不是说好要打赢你吗？" },
          { speaker: "数数", text: "打赢我，是进门的礼数。不是进门的资格。" },
        ],
      },
      { type: "battle", scene: "workshop", ai: "nash", opponent: { id: "ledger-shadow", name: "账房影子", tag: "LEDGER", hp: 3, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "旁白", text: "纸影散成算珠。数数没有抬头，只把账本翻过一页。" },
          { speaker: "旁白", text: "白露从走廊尽头走来，手里拿着铜镜。监控屏幕的光落在她肩上。" },
          { speaker: "白露", text: "我进不去。它说我没有“未结的账”。" },
          { speaker: "白露", text: "你有。你一直都有。" },
          { speaker: "白露", text: "进去以后，帮我问一句——被记下来的输，算不算真的输？" },
        ],
      },
      { type: "battle", scene: "workshop", ai: "nash", opponent: { id: "bai-lu-2", name: "白露", tag: "MIRROR", hp: 4, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "白露", text: "如果它不回答，你就替它回答。" },
          { speaker: "数数", text: "够了。" },
          { speaker: "旁白", text: "数数站起来，身体像算盘一样一节一节展开。监控间的屏幕同时暗了一排。" },
        ],
      },
      { type: "battle", scene: "workshop", ai: "nash", opponent: { id: "shu-shu", name: "数数", tag: "MONITOR", hp: 6, pt: 2, tk: 1 } },
      {
        type: "dialogue",
        scene: "workshop",
        lines: [
          { speaker: "数数", text: "最后一式不是学来的。是你走到这里，自己长出来的。" },
          { speaker: "旁白", text: "他打开监控间后面的铁门。门后是绿厅的走廊，绿色瓷砖一直铺到看不见的地方。" },
          { speaker: "数数", text: "进去以后，不要看它的脸。它没有脸。看它的算盘。" },
          { speaker: "旁白", text: "你想起午睡时监控屏幕上的小格，想起闭眼操响起时走廊里停下来的脚步。" },
        ],
      },
    ],
    rewards: {
      skills: [12, 18, 23, 24],
      memories: ["监控屏幕的冷光", "蓝色桌台的卡扣"],
      bonuses: { pt: 1, tk: 1 },
      text: "第六章完成 · 解锁：金龙波、大拉、金龙收、世界末日、行囊",
    },
    next: "finale",
  },
  {
    id: "finale",
    order: "终章",
    title: "绿厅",
    label: "终章 · 绿厅",
    summary: "十二个留样盒、绿色账本与最后一次签收。",
    scene: "green-hall",
    playable: true,
    isFinale: true,
    steps: [
      {
        type: "dialogue",
        scene: "green-hall",
        lines: [
          { speaker: "旁白", text: "绿厅在旧区最里面。绿色瓷砖从门口一直铺到验收台，墙上挂着菜单、留样记录和签收单。" },
          { speaker: "旁白", text: "十二个绿色餐箱靠墙叠着，箱盖上的“捷”字掉了一半。验收台后面坐着绿色怪捷。" },
          { speaker: "绿色怪捷", text: "请报数。" },
          { speaker: "你", text: "……" },
          { speaker: "绿色怪捷", text: "无名。二十四式。六命。可以开始。" },
          { speaker: "阿结", text: "它不是人。它是账本。" },
          { speaker: "白露", text: "回答它。用你自己的方式。" },
        ],
      },
      {
        type: "battle",
        scene: "green-hall",
        ai: "nash",
        opponent: {
          id: "green-jie",
          name: "绿色怪捷",
          tag: "GREEN HALL",
          hp: 2,
          pt: 2,
          tk: 1,
          boss: true,
        },
      },
      {
        type: "dialogue",
        scene: "green-hall",
        lines: [
          { speaker: "绿色怪捷", text: "现在，谁赢了？" },
          { speaker: "阿结", text: "别回答它。" },
          { speaker: "白露", text: "回答你自己。" },
        ],
      },
    ],
    rewards: {
      skills: [],
      memories: ["绿厅的十二个留样盒"],
      bonuses: {},
      text: "终章完成",
    },
    next: null,
  },
];

export function getStoryChapter(id) {
  return STORY_CHAPTERS.find((chapter) => chapter.id === id) || null;
}
