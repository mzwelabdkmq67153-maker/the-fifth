/* 第五子 · 无头自测：跑 N 局 AI 互打，并逐个验证 12 个技能的落地效果
 * 用法：node tools/selftest.js
 */
global.window = global;
require('../js/spirits.js');
require('../js/engine.js');
require('../js/ai.js');

const E = global.Engine;
global.AI.init(E);
const SPIRITS = global.SPIRITS.map(s => s.id);

function pick5() {
  const pool = SPIRITS.slice();
  const out = [];
  for (let i = 0; i < 5; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

function runGame(first) {
  const s = E.newGame({ p0: pick5(), p1: pick5(), first });
  let guard = 0, skills = 0, fails = [];
  while (!s.over && guard++ < 120) {
    if (s.phase === 'place' && E.totalLeft(s, s.cur) > 0) {
      const pick = global.AI.choose(s);
      if (pick.place == null) { fails.push('no place'); break; }
      const r = E.place(s, pick.place, pick.spirit);
      if (!r.ok) fails.push('place: ' + r.msg);
    }
    const sk = global.AI.maybeSkill(s, s.cur);
    if (sk) {
      const r = E.useSkill(s, sk.spirit, sk.chosen);
      if (r.ok) skills++;
      else if (!s.usedSkill) fails.push('skill: ' + r.msg);
    }
    const r2 = E.endTurn(s);
    if (!r2.ok) { fails.push('end: ' + r2.msg); break; }
  }
  return { s, guard, skills, fails };
}

let stats = { five: 0, draw: 0, stall: 0, turns: 0, skills: 0, p0: 0, p1: 0, fails: [] };

for (let g = 0; g < 300; g++) {
  const res = runGame(g % 2);
  if (!res.s.over) stats.stall++;
  else if (res.s.result.type === 'five') {
    stats.five++;
    if (res.s.result.winner === 0) stats.p0++; else stats.p1++;
  } else stats.draw++;
  stats.turns += res.guard;
  stats.skills += res.skills;
  if (res.fails.length) stats.fails.push(res.fails.slice(0, 3));
}

console.log('=== 300 局 AI 互打 ===');
console.log('五连结束:', stats.five, ' 僵局结束:', stats.draw, ' 未结束:', stats.stall);
console.log('先手胜:', stats.p0, ' 后手胜:', stats.p1, ' 先手胜率:', (stats.p0 / Math.max(1, stats.five + stats.draw) * 100).toFixed(1) + '%');
console.log('平均回合:', (stats.turns / 300).toFixed(1), ' 平均技能:', (stats.skills / 300).toFixed(1));
console.log('异常:', stats.fails.length ? JSON.stringify(stats.fails.slice(0, 5)) : 'none');

/* ---------- 技能单项验证 ---------- */
function fresh(spirit) {
  const s = E.newGame({ p0: [spirit, 'shushi', 'shuling', 'lishi', 'qishi'], p1: ['shushi', 'shuling', 'lishi', 'qishi', 'cike'], first: 0 });
  s.turn = 2;
  s.players[0].mana = 10;
  s.players[1].mana = 10;
  return s;
}

function cell(s, i) { return s.board[i]; }
function put(s, i, owner, spirit) {
  s.board[i] = { sid: 1000 + i, owner, spirit, shadow: false, pending: false, shield: 0, muted: 0, camo: 0, rot: 0, tax: 0, used: false };
  return s.board[i];
}

const checks = [];
function ok(name, cond, extra) { checks.push({ name, cond: !!cond, extra }); }

// 1 推手
{
  const s = fresh('lishi');
  s.players[0].mana = 10;
  put(s, E.ix(4, 4), 1, 'cike');
  put(s, E.ix(2, 2), 0, 'lishi');
  const r = E.useSkill(s, 'lishi', [E.ix(4, 4), E.ix(4, 3)]);
  ok('推手把敌子推开', r.ok && !cell(s, E.ix(4, 4)) && cell(s, E.ix(4, 3)) && cell(s, E.ix(4, 3)).owner === 1, r.msg);
}
// 2 牵引
{
  const s = fresh('shushi');
  s.players[0].mana = 10;
  put(s, E.ix(4, 4), 0, 'shushi');
  const r = E.useSkill(s, 'shushi', [E.ix(4, 4), E.ix(5, 4)]);
  ok('牵引移动己子', r.ok && !cell(s, E.ix(4, 4)) && cell(s, E.ix(5, 4)), r.msg);
}
// 3 封土 + 不可落
{
  const s = fresh('shoujiang');
  s.players[0].mana = 10;
  put(s, E.ix(2, 2), 0, 'shoujiang');
  const t = E.ix(7, 7);
  const r = E.useSkill(s, 'shoujiang', [t]);
  ok('封土禁止落子', r.ok && E.sealed(t, s) && !E.canPlace(s, t), r.msg);
}
// 4 扎根护盾挡移除
{
  const s = fresh('shuling');
  s.players[0].mana = 10;
  const own = put(s, E.ix(4, 4), 0, 'shuling');
  put(s, E.ix(9, 9), 0, 'shushi');
  const r = E.useSkill(s, 'shuling', [E.ix(4, 4)]);
  ok('扎根给护盾', r.ok && own.shield > 0, r.msg);
}
// 5 断链
{
  const s = fresh('cike');
  s.players[0].mana = 10;
  put(s, E.ix(3, 3), 0, 'cike');
  [E.ix(4, 4), E.ix(5, 5), E.ix(6, 6)].forEach(i => put(s, i, 1, 'shushi'));
  const t = E.ix(5, 5);
  const r = E.useSkill(s, 'cike', [t]);
  ok('断链移除最长线中的子', r.ok && !cell(s, t), r.msg);
}
// 6 蚀骨延迟移除
{
  const s = fresh('dushi');
  s.players[0].mana = 10;
  put(s, E.ix(3, 3), 0, 'dushi');
  const t = E.ix(6, 6);
  const enemy = put(s, t, 1, 'shushi');
  const r = E.useSkill(s, 'dushi', [t]);
  let gone = false;
  for (let k = 0; k < 10 && !gone; k++) {
    E.endTurn(s);
    if (s.phase === 'place') {
      if (E.totalLeft(s, s.cur) > 0) { const p = global.AI.choose(s); if (p.place != null) E.place(s, p.place, p.spirit); }
      E.endTurn(s);
    }
    gone = !cell(s, t);
  }
  ok('蚀骨两回合后移除', r.ok && gone, 'rot=' + (enemy.rot || 0));
}
// 7 跳桥成五
{
  const s = fresh('gongshou');
  [E.ix(2, 3), E.ix(3, 3), E.ix(4, 3), E.ix(6, 3), E.ix(7, 3)].forEach(i => put(s, i, 0, 'shushi'));
  put(s, E.ix(5, 6), 0, 'gongshou');
  const before = E.bestLine(s, 0).len;
  const r = E.useSkill(s, 'gongshou', [E.ix(4, 3), E.ix(6, 3)]);
  const after = E.bestLine(s, 0).len;
  ok('跳桥把断开的五连接起来', before === 3 && after === 5, before + '->' + after);
}
// 8 镜像影子不成线
{
  const s = fresh('huashi');
  s.players[0].mana = 10;
  put(s, E.ix(2, 2), 0, 'huashi');
  const r = E.useSkill(s, 'huashi', [E.ix(12, 12)]);
  ok('镜像生成不连线的影子', r.ok && cell(s, E.ix(12, 12)) && cell(s, E.ix(12, 12)).shadow, r.msg);
}
// 9 双生额外落子
{
  const s = fresh('shuangzi');
  s.players[0].mana = 10;
  put(s, E.ix(1, 1), 0, 'shuangzi');
  const r = E.useSkill(s, 'shuangzi', []);
  ok('双生开启额外落子', r.ok && s.extraDrop === true, r.msg);
}
// 10 换位
{
  const s = fresh('lvren');
  s.players[0].mana = 10;
  put(s, E.ix(2, 2), 0, 'lvren');
  put(s, E.ix(9, 9), 0, 'shushi');
  const r = E.useSkill(s, 'lvren', [E.ix(2, 2), E.ix(9, 9)]);
  ok('换位交换两枚己子', r.ok && cell(s, E.ix(2, 2)).spirit === 'shushi' && cell(s, E.ix(9, 9)).spirit === 'lvren', r.msg);
}
// 11 观星
{
  const s = fresh('xianzhi');
  s.players[0].mana = 10;
  put(s, E.ix(2, 2), 0, 'xianzhi');
  const r = E.useSkill(s, 'xianzhi', []);
  ok('观星公开对方棋灵', r.ok && Object.keys(s.players[0].revealed).length >= 5, r.msg);
}
// 12 定式预置转正
{
  const s = fresh('qishi');
  put(s, E.ix(2, 2), 0, 'qishi');
  const t = E.ix(10, 10);
  const r = E.useSkill(s, 'qishi', [t]);
  ok('定式写下预置', r.ok && !!s.preloads[t], r.msg);
  let guard = 0;
  while (s.preloads[t] && guard++ < 8) {
    s.phase = 'skill';
    s.usedSkill = true;
    E.endTurn(s); // 双方都空过，只推进回合
  }
  ok('定式延迟落子', !!cell(s, t), 'turn=' + s.turn);
}

console.log('\n=== 技能单项 ===');
let bad = 0;
checks.forEach(c => { if (!c.cond) bad++; console.log((c.cond ? 'OK   ' : 'FAIL ') + c.name + (c.extra ? '  (' + c.extra + ')' : '')); });
console.log('技能检查:', checks.length - bad + '/' + checks.length);

process.exitCode = (bad || stats.fails.length || stats.stall) ? 1 : 0;
