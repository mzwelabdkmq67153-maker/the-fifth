/* 第五子 · 棋灵数据
 * 12 种棋灵，五类职能。cost 为主动技能耗灵，target 为技能目标类型。
 */
(function () {
  const SPIRITS = [
    { id: 'lishi', name: '力士', role: '位移', glyph: '力', color: '#c8a45c',
      cost: 3, target: 'enemy',
      passive: '封技', passiveText: '落子时，相邻敌子下个回合不能发动技能',
      active: '推手', activeText: '把一枚敌子向任意方向推 1 格，目标格须为空' },

    { id: 'shushi', name: '术士', role: '位移', glyph: '术', color: '#8fb6c9',
      cost: 2, target: 'own',
      passive: '回灵', passiveText: '落子时回复 1 点灵力',
      active: '牵引', activeText: '把己方一枚子移到相邻空点' },

    { id: 'shoujiang', name: '守将', role: '占位', glyph: '守', color: '#a9a08e',
      cost: 3, target: 'empty',
      passive: '固土', passiveText: '落子时清除相邻封印，且相邻格 2 回合免疫封印',
      active: '封土', activeText: '在空格放下封印，2 个对方回合内双方不可落子' },

    { id: 'shuling', name: '树灵', role: '占位', glyph: '根', color: '#7fa868',
      cost: 2, target: 'own',
      passive: '自护', passiveText: '落子时自身获得 1 回合护盾',
      active: '扎根', activeText: '己方一枚子获得 1 回合护盾，不可被推、被移除' },

    { id: 'gongshou', name: '弓手', role: '连接', glyph: '弓', color: '#c98b5e',
      cost: 4, target: 'pair',
      passive: '搭桥', passiveText: '落子时自动与 3 格内、同线的己子搭一次桥',
      active: '跳桥', activeText: '指定同线两枚己子，本回合视为相邻（中间须为空格）' },

    { id: 'huashi', name: '画师', role: '占位', glyph: '画', color: '#b07ac0',
      cost: 2, target: 'none',
      passive: '伪装', passiveText: '落子时相邻己子获得 2 回合伪装，不可被断链、蚀骨选中',
      active: '镜像', activeText: '在关于中心对称的空点生成影子子，占位但不参与连线' },

    { id: 'cike', name: '刺客', role: '破坏', glyph: '刺', color: '#9aa3ad',
      cost: 5, target: 'enemy',
      passive: '窥形', passiveText: '落子时公开相邻敌子所属棋灵与技能状态',
      active: '断链', activeText: '移除一枚敌子，该子须属于对方最长连线' },

    { id: 'dushi', name: '毒师', role: '破坏', glyph: '毒', color: '#8fa85e',
      cost: 3, target: 'enemy',
      passive: '侵染', passiveText: '落子时相邻敌子技能耗灵 +1，持续 2 回合',
      active: '蚀骨', activeText: '标记一枚敌子，2 个对方回合后移除' },

    { id: 'shuangzi', name: '双子', role: '造势', glyph: '双', color: '#d0b06a',
      cost: 4, target: 'none',
      passive: '共鸣', passiveText: '落子时若与己子相邻，回复 1 点灵力',
      active: '双生', activeText: '本回合额外落 1 子（仍消耗子库）' },

    { id: 'lvren', name: '旅人', role: '位移', glyph: '旅', color: '#6fa8a0',
      cost: 2, target: 'own',
      passive: '随行', passiveText: '落子后可免费移到相邻空点（自愿，一次）',
      active: '换位', activeText: '与任意己方子交换位置' },

    { id: 'xianzhi', name: '先知', role: '信息', glyph: '星', color: '#7c8fc0',
      cost: 1, target: 'none',
      passive: '先觉', passiveText: '落子时公开对方一种棋灵与剩余可用次数',
      active: '观星', activeText: '查看对方剩余子库、场上技能与灵力上限' },

    { id: 'qishi', name: '棋士', role: '造势', glyph: '棋', color: '#c0a08a',
      cost: 2, target: 'empty',
      passive: '让子', passiveText: '落子时本回合技能耗灵 −1',
      active: '定式', activeText: '在空格预置一枚子，下次自己回合结算时落下（位置公开）' }
  ];

  window.SPIRITS = SPIRITS;
  window.SPIRIT_MAP = {};
  SPIRITS.forEach(function (s) { window.SPIRIT_MAP[s.id] = s; });
})();
