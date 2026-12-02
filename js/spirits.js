/* 第五子 · 棋灵数据（20 种）
 * cost 为攻击耗灵；target 为攻击目标类型。
 * guide 用于攻击面板的分步指导文案。
 */
(function () {
  var S = [
    /* ---- 第一批 12 种 ---- */
    { id: 'lishi', name: '力士', role: '位移', glyph: '力', color: '#c8a45c', cost: 3, target: 'enemy',
      passive: '封技', passiveText: '落子时，相邻敌子下个回合不能发动攻击',
      active: '推手', activeText: '把一枚敌子向任意方向推 1 格，目标格须为空',
      guide: '第 1 步：点一枚敌子。第 2 步：点它相邻的空格，棋子会被推向那里。' },

    { id: 'shushi', name: '术士', role: '位移', glyph: '术', color: '#8fb6c9', cost: 2, target: 'own',
      passive: '回灵', passiveText: '落子时回复 1 点灵力',
      active: '牵引', activeText: '把己方一枚子移到相邻空点',
      guide: '第 1 步：点一枚己子。第 2 步：点它相邻的空格，棋子会挪过去。' },

    { id: 'shoujiang', name: '守将', role: '占位', glyph: '守', color: '#a9a08e', cost: 3, target: 'empty',
      passive: '固土', passiveText: '落子时清除相邻封印，且相邻格 2 回合免疫封印',
      active: '封土', activeText: '在空格放下封印，2 个对方回合内双方不可落子',
      guide: '点一个空格。该格会被封住，双方 2 个回合内都不能在这里落子。' },

    { id: 'shuling', name: '树灵', role: '占位', glyph: '根', color: '#7fa868', cost: 2, target: 'own',
      passive: '自护', passiveText: '落子时自身获得 1 回合护盾',
      active: '扎根', activeText: '己方一枚子获得护盾，不可被推、被移除',
      guide: '点一枚己子。它会在对方下个回合里无法被推动、无法被移除。' },

    { id: 'gongshou', name: '弓手', role: '连接', glyph: '弓', color: '#c98b5e', cost: 4, target: 'pair',
      passive: '搭桥', passiveText: '落子时自动与 3 格内、同线的己子搭一次桥',
      active: '跳桥', activeText: '指定同线两枚己子，本回合视为相邻（中间须为空格）',
      guide: '第 1 步：点一枚己子。第 2 步：点同一直线上、中间全空的另一枚己子。本回合它们算相邻，可以凑成五连。' },

    { id: 'huashi', name: '画师', role: '占位', glyph: '画', color: '#b07ac0', cost: 2, target: 'none',
      passive: '伪装', passiveText: '落子时相邻己子获得 2 回合伪装，不可被断链、蚀骨、折光选中',
      active: '镜像', activeText: '在关于中心对称的空点生成影子子，占位但不参与连线',
      guide: '无需选目标。会自动在棋盘中心对称的空点放一枚影子，它挡位但不连成线。' },

    { id: 'cike', name: '刺客', role: '破坏', glyph: '刺', color: '#9aa3ad', cost: 5, target: 'enemy',
      passive: '窥形', passiveText: '落子时公开相邻敌子所属棋灵与技能状态',
      active: '断链', activeText: '移除一枚敌子，该子须属于对方最长连线',
      guide: '点一枚敌子，它必须在对方当前最长的那条线上。棋子直接移除，对方的连线会断。' },

    { id: 'dushi', name: '毒师', role: '破坏', glyph: '毒', color: '#8fa85e', cost: 3, target: 'enemy',
      passive: '侵染', passiveText: '落子时相邻敌子攻击耗灵 +1，持续 2 回合',
      active: '蚀骨', activeText: '标记一枚敌子，2 个对方回合后移除',
      guide: '点一枚敌子。它会被标记，对方有两个回合的时间用护盾或移子规避，到期直接移除。' },

    { id: 'shuangzi', name: '双子', role: '造势', glyph: '双', color: '#d0b06a', cost: 4, target: 'none',
      passive: '共鸣', passiveText: '落子时若与己子相邻，回复 1 点灵力',
      active: '双生', activeText: '把本回合的攻击换成一次落子：额外落 1 子',
      guide: '无需选目标。这次攻击会变成一次额外落子，子库照常扣除。' },

    { id: 'lvren', name: '旅人', role: '位移', glyph: '旅', color: '#6fa8a0', cost: 2, target: 'pairOwn',
      passive: '随行', passiveText: '落子后可免费移到相邻空点（自愿，一次）',
      active: '换位', activeText: '与任意己方子交换位置',
      guide: '第 1 步：点一枚己子。第 2 步：点另一枚己子。两者交换位置，连线可能断也可能接上。' },

    { id: 'xianzhi', name: '先知', role: '信息', glyph: '星', color: '#7c8fc0', cost: 1, target: 'none',
      passive: '先觉', passiveText: '落子时公开对方一种棋灵与剩余可用次数',
      active: '观星', activeText: '查看对方剩余子库、场上技能与灵力',
      guide: '无需选目标。直接公开对方全部构筑与剩余次数，不改变棋盘。' },

    { id: 'qishi', name: '棋士', role: '造势', glyph: '棋', color: '#c0a08a', cost: 2, target: 'empty',
      passive: '让子', passiveText: '落子时本回合攻击耗灵 −1',
      active: '定式', activeText: '在空格预置一枚子，下次自己回合结算时落下（位置公开）',
      guide: '点一个空格。那里会先立一枚虚影，下一次你回合结算时落成真子，对手有一整个回合可以封堵。' },

    /* ---- 第二批 8 种 ---- */
    { id: 'tiewei', name: '铁卫', role: '占位', glyph: '铁', color: '#9db3c4', cost: 3, target: 'own',
      passive: '挡拆', passiveText: '落子时，相邻敌子本回合不可被推动或交换',
      active: '壁垒', activeText: '己方一枚子获得护盾，持续到下个对方回合结束',
      guide: '点一枚己子，给它加一层护盾。对方这回合推不走、也移除不了它。' },

    { id: 'yingxing', name: '影行者', role: '位移', glyph: '影', color: '#6f7b8f', cost: 2, target: 'jump',
      passive: '隐步', passiveText: '落子后该子本回合不可被断链、蚀骨、折光选中',
      active: '潜行', activeText: '己方一枚子沿直线跳过 1 格，落到第 2 格空点',
      guide: '第 1 步：点一枚己子。第 2 步：点它在同一直线上、距离 2 格的空点。中间那格有子也能跳。' },

    { id: 'yishi', name: '医师', role: '恢复', glyph: '医', color: '#9cc0a8', cost: 2, target: 'own',
      passive: '净身', passiveText: '落子时，相邻己子 2 回合内免疫蚀骨',
      active: '续命', activeText: '清除己方一枚子身上的蚀骨标记，并回复 1 点灵力',
      guide: '点一枚己子。如果它身上有蚀骨标记会被清掉，同时你回 1 点灵力。' },

    { id: 'zhujian', name: '铸剑师', role: '造势', glyph: '剑', color: '#d8b98f', cost: 3, target: 'none',
      passive: '锋锐', passiveText: '落子时，相邻己子本回合不可被推动',
      active: '淬火', activeText: '为下一次落子附魔：那枚子带 2 回合护盾，且不可被推动',
      guide: '无需选目标。下一次你落下的子会更硬，对方推不动、也移除不了。' },

    { id: 'huanxing', name: '换形师', role: '位移', glyph: '换', color: '#b58fa8', cost: 2, target: 'swapEnemy',
      passive: '适应', passiveText: '落子时若相邻有敌子，回复 1 点灵力',
      active: '错位', activeText: '己方一枚子与它相邻的敌子交换位置',
      guide: '第 1 步：点一枚己子。第 2 步：点它相邻的敌子。两者互换位置，你可能直接插进对方连线中间。' },

    { id: 'shixiang', name: '石像', role: '占位', glyph: '石', color: '#8f8f8f', cost: 2, target: 'own',
      passive: '沉身', passiveText: '落子时自身获得 1 回合石化',
      active: '石化', activeText: '己方一枚子 2 回合内不可被推动、交换、移除',
      guide: '点一枚己子。它会在 2 个回合里固定不动，谁也推不走、换不了、移除不掉。' },

    { id: 'jingling', name: '镜灵', role: '破坏', glyph: '镜', color: '#9aa8c0', cost: 4, target: 'enemyPair',
      passive: '映照', passiveText: '落子时公开相邻敌子的棋灵与剩余次数',
      active: '折光', activeText: '交换两枚敌子的位置，打乱对方连线',
      guide: '第 1 步：点一枚敌子。第 2 步：点另一枚敌子。两者互换位置，对方刚搭好的线会被折散。' },

    { id: 'lieshou', name: '猎手', role: '破坏', glyph: '猎', color: '#b08a6a', cost: 3, target: 'enemy',
      passive: '追踪', passiveText: '落子时，相邻敌子攻击耗灵 +1，持续 2 回合',
      active: '标记', activeText: '标记一枚敌子，它周围 8 格 1 个对方回合内不可落子',
      guide: '点一枚敌子。它周围的八格会被钉住，对方这一个回合没法靠近它落子。' }
  ];

  window.SPIRITS = S;
  window.SPIRIT_MAP = {};
  S.forEach(function (x) { window.SPIRIT_MAP[x.id] = x; });
  window.SPIRIT_IDS = S.map(function (x) { return x.id; });

  /* 推荐搭配：一句话打法 + 5 个棋灵 */
  window.RECOMMENDED = [
    {
      id: 'swift',
      name: '疾锋',
      tag: '快攻 · 抢先成线',
      note: '跳桥拉长、双生多落一枚，靠节奏压死对手；断链专门拆对手的连线子。',
      plan: '目标是在 10 回合内成线。核心是「数量 + 跳桥」：双子把攻击换成额外落子，一回合铺两枚；弓手用跳桥把同线两子直接视作相邻，跳过中间空格补齐五连。力士封技压住贴身的敌子，刺客断链只拆对手最长的那条线。',
      keys: [
        { k: '弓手·跳桥', d: '同线两子中间全空时视为相邻，一次攻击就能补上缺口，是最快的成线手段。' },
        { k: '双子·双生', d: '把本回合攻击换成额外落子，子库够时一回合两枚，节奏领先对手一回合。' },
        { k: '刺客·断链', d: '移除一枚属于对手最长连线的子。越到后期越值钱，专治对手反超。' },
        { k: '画师·镜像', d: '在中心对称空点补一枚影子子，占位但不连线，挡住对手从中腹起线。' },
        { k: '力士·推手', d: '把正在靠近的敌子推开一格，落子时还顺手封掉它下回合的攻击。' }
      ],
      spirits: ['gongshou', 'shuangzi', 'huashi', 'lishi', 'cike']
    },
    {
      id: 'wall',
      name: '铁壁',
      tag: '防守 · 后手反打',
      note: '封土与护盾拖时间，树灵扎根堆中线，医师补子，等对手露出断点再反打。',
      plan: '不跟对手比速度。先用封印和护盾把中线变成「谁都不许进」的区域，让自己的连线子两回合推不动、换不走、拆不掉；等对手为了成线走出破绽，再用封土堵死他的落点，把他的攻势拖成僵局，靠盘上剩余子更多取胜。',
      keys: [
        { k: '守将·封土', d: '在对手要落的关键格放封印，2 个对方回合内双方都不能落子，断线最直接的一手。' },
        { k: '石像·石化 + 树灵·扎根', d: '自己的连线子连续两回合不可被推、被换、被移除，对手的破坏系技能全部失效。' },
        { k: '铁卫·壁垒', d: '给关键子加盾到下个对方回合结束，扛住断链与蚀骨。' },
        { k: '医师·续命', d: '清掉蚀骨标记并回 1 点灵力，把消耗战变成对你有利的持久战。' },
        { k: '守将·固土', d: '落子时清除相邻封印，自己被对手封住的要点能重新打开。' }
      ],
      spirits: ['shoujiang', 'tiewei', 'shuling', 'yishi', 'shixiang']
    },
    {
      id: 'weave',
      name: '织网',
      tag: '操控 · 挪子断点',
      note: '牵引、换位、换形把双方棋子重新摆位，专门制造对手连线的缺口。',
      plan: '不靠落子堆线，靠「改坐标」。对手每搭出一条线，就用错位把自己的子塞进他线中间，或用折光把他两枚子互换，让线当场断掉；同时用牵引、换位、潜行给自己人找位置。赢法是把对手的线长期压在 4 子，等他子库耗尽再收。',
      keys: [
        { k: '换形师·错位', d: '己子与相邻敌子互换，直接把自己人插进对手连线中间，一击断线还占了要点。' },
        { k: '镜灵·折光', d: '互换两枚敌子的位置，对手摆好的直线斜线当场散架。' },
        { k: '影行者·潜行', d: '沿直线跳过 1 格落到第 2 格空点，中间有子也能过，抢点快对手一步。' },
        { k: '术士·牵引 + 旅人·换位', d: '低耗调整自己的线，补上空缺或把子腾到关键格。' },
        { k: '旅人·随行', d: '落子后可免费挪一格，落子和归位一回合做完。' }
      ],
      spirits: ['shushi', 'lvren', 'huanxing', 'yingxing', 'jingling']
    },
    {
      id: 'press',
      name: '压制',
      tag: '信息 · 消耗',
      note: '观星先看对手藏的牌，定式预埋要点，蚀骨与铸剑一点点削弱对手的棋子。',
      plan: '先看清再下手。先知落子就公开对手一种棋灵与剩余次数，观星一次看全对方子库与灵力——知道他还能不能成线，才知道该堵哪一格。然后用蚀骨、标记把他的关键子做掉或钉住，棋士预埋落点抢节奏，铸剑师淬火让自己的子在他火力区里也站得住。',
      keys: [
        { k: '先知·观星', d: '一次看全对手剩余子库、场上技能与灵力，直接决定你堵哪一格。' },
        { k: '毒师·蚀骨', d: '标记 2 回合后移除，专挑对手连线上最不好替换的那枚。' },
        { k: '猎手·标记', d: '敌子周围 8 格一个对方回合不可落子，把对手的扩展方向整体封死。' },
        { k: '棋士·定式', d: '预置一枚子下回合自动落下，配合封堵节奏抢先占点。' },
        { k: '铸剑师·淬火', d: '为下一枚子附魔：带 2 回合护盾且推不动，硬占对手的要点。' }
      ],
      spirits: ['xianzhi', 'qishi', 'dushi', 'lieshou', 'zhujian']
    }
  ];
  window.RECOMMENDED_MAP = {};
  window.RECOMMENDED.forEach(function (r) { window.RECOMMENDED_MAP[r.id] = r; });
})();
