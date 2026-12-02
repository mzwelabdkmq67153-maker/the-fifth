/* 第五子 · 自测 v0.2
 * node tools/selftest.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { console, Math, JSON, Date, setTimeout, requestAnimationFrame() {} };
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);
['js/spirits.js', 'js/engine.js', 'js/ai.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
});
const E = sandbox.Engine;
const AI = sandbox.AI;
AI.init(E);

const ix = E.ix;
let SID = 0;
const ALL = sandbox.SPIRIT_IDS.slice();

function C(owner, spirit, extra) {
  return Object.assign({
    sid: ++SID, owner, spirit, shadow: false, pending: false, shield: 0, muted: 0,
    camo: 0, ghost: 0, stone: 0, noPush: 0, rot: 0, tax: 0, rotImmune: 0, used: false
  }, extra || {});
}
function put(s, i, owner, spirit, extra) { s.board[i] = C(owner, spirit, extra); return s.board[i]; }
function fresh() {
  const s = E.newGame({ first: 0, p0: ALL, p1: ALL });
  s.turn = 2;
  s.cur = 0;
  s.acted = null;
  s.players[0].mana = 10;
  s.players[1].mana = 10;
  return s;
}

let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, info) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; fails.push(name + (info ? ' — ' + info : '')); console.log('  ✗ ' + name + (info ? ' — ' + info : '')); }
}

console.log('\n【单项技能】');

/* 1 力士 推手 */
(function () {
  const s = fresh();
  put(s, ix(5, 5), 0, 'lishi');
  put(s, ix(7, 7), 1, 'shushi');
  const r = E.useSkill(s, 'lishi', [ix(7, 7), ix(8, 7)]);
  ok('力士·推手', r.ok && s.board[ix(8, 7)] && !s.board[ix(7, 7)], r.msg);
})();

/* 2 术士 牵引 */
(function () {
  const s = fresh();
  put(s, ix(3, 3), 0, 'shushi');
  const r = E.useSkill(s, 'shushi', [ix(3, 3), ix(4, 3)]);
  ok('术士·牵引', r.ok && s.board[ix(4, 3)] && !s.board[ix(3, 3)], r.msg);
})();

/* 3 守将 封土 */
(function () {
  const s = fresh();
  put(s, ix(1, 1), 0, 'shoujiang');
  const r = E.useSkill(s, 'shoujiang', [ix(5, 5)]);
  ok('守将·封土', r.ok && E.sealed(ix(5, 5), s) && !E.canPlace(s, ix(5, 5)), r.msg);
})();

/* 4 树灵 扎根 */
(function () {
  const s = fresh();
  const c = put(s, ix(2, 2), 0, 'shuling');
  const r = E.useSkill(s, 'shuling', [ix(2, 2)]);
  ok('树灵·扎根', r.ok && c.shield === 3, r.msg);
})();

/* 5 弓手 跳桥 */
(function () {
  const s = fresh();
  put(s, ix(1, 1), 0, 'gongshou');
  put(s, ix(4, 1), 0, 'shushi');
  const r = E.useSkill(s, 'gongshou', [ix(1, 1), ix(4, 1)]);
  ok('弓手·跳桥', r.ok && s.bridges.length === 1, r.msg);
})();

/* 6 画师 镜像 */
(function () {
  const s = fresh();
  put(s, ix(1, 1), 0, 'huashi');
  const r = E.useSkill(s, 'huashi', []);
  const c = s.board[ix(7, 7)];
  ok('画师·镜像', r.ok && c && c.shadow === true, r.msg);
})();

/* 7 刺客 断链 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'cike');
  [1, 2, 3, 4].forEach((x) => put(s, ix(x, 1), 1, 'shushi'));
  const before = E.bestLine(s, 1).len;
  const r = E.useSkill(s, 'cike', [ix(2, 1)]);
  const after = E.bestLine(s, 1).len;
  ok('刺客·断链', r.ok && before === 4 && after < 4, 'before ' + before + ' after ' + after + ' ' + r.msg);
})();

/* 8 毒士 蚀骨 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'dushi');
  const c = put(s, ix(6, 6), 1, 'shushi');
  const r = E.useSkill(s, 'dushi', [ix(6, 6)]);
  ok('毒士·蚀骨', r.ok && c.rot === 4, r.msg);
})();

/* 9 双子 双生 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'shuangzi');
  const r = E.useSkill(s, 'shuangzi', []);
  const flagged = r.ok && s.extraDrop;
  const r2 = E.place(s, ix(5, 5), 'shushi');
  ok('双子·双生（换额外落子）', flagged && r2.ok, r.msg + ' / ' + r2.msg);
})();

/* 10 旅人 换位 */
(function () {
  const s = fresh();
  put(s, ix(2, 2), 0, 'lvren');
  put(s, ix(5, 5), 0, 'shushi');
  const r = E.useSkill(s, 'lvren', [ix(2, 2), ix(5, 5)]);
  ok('旅人·换位', r.ok && s.board[ix(2, 2)].spirit === 'shushi' && s.board[ix(5, 5)].spirit === 'lvren', r.msg);
})();

/* 11 先知 观星 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'xianzhi');
  const r = E.useSkill(s, 'xianzhi', []);
  const all = s.players[1].spirits.every((x) => s.players[0].revealed[x]);
  ok('先知·观星', r.ok && all, r.msg);
})();

/* 12 棋士 定式 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'qishi');
  const before = s.players[0].pool['qishi'];
  const r = E.useSkill(s, 'qishi', [ix(6, 6)]);
  ok('棋士·定式预置', r.ok && s.preloads[ix(6, 6)] && s.players[0].pool['qishi'] === before - 1, r.msg);
})();

/* 13 铁卫 壁垒 */
(function () {
  const s = fresh();
  const c = put(s, ix(4, 4), 0, 'tiewei');
  const r = E.useSkill(s, 'tiewei', [ix(4, 4)]);
  ok('铁卫·壁垒', r.ok && c.shield === 3, r.msg);
})();

/* 14 影行者 潜行 */
(function () {
  const s = fresh();
  put(s, ix(5, 5), 0, 'yingxing');
  put(s, ix(6, 5), 1, 'shushi');
  const r = E.useSkill(s, 'yingxing', [ix(7, 5)]);
  ok('影行者·潜行（越过阻挡）', r.ok && s.board[ix(7, 5)] && !s.board[ix(5, 5)], r.msg);
})();

/* 15 医师 续命 */
(function () {
  const s = fresh();
  const c = put(s, ix(3, 3), 0, 'yishi', { rot: 4 });
  const r = E.useSkill(s, 'yishi', [ix(3, 3)]);
  ok('医师·续命', r.ok && c.rot === 0, r.msg);
})();

/* 16 铸剑师 淬火 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'zhujian');
  const r = E.useSkill(s, 'zhujian', []);
  s.turn = 3; s.cur = 0; s.acted = null;
  const p = E.place(s, ix(5, 5), 'shushi');
  const c = s.board[ix(5, 5)];
  ok('铸剑师·淬火', r.ok && p.ok && c && c.shield === 3 && c.noPush === 2, r.msg + ' / ' + p.msg);
})();

/* 17 换形师 错位 */
(function () {
  const s = fresh();
  put(s, ix(4, 4), 0, 'huanxing');
  put(s, ix(5, 4), 1, 'shushi');
  const r = E.useSkill(s, 'huanxing', [ix(4, 4), ix(5, 4)]);
  ok('换形师·错位', r.ok && s.board[ix(4, 4)].owner === 1 && s.board[ix(5, 4)].owner === 0, r.msg);
})();

/* 18 石像 石化 */
(function () {
  const s = fresh();
  const c = put(s, ix(2, 2), 0, 'shixiang');
  const r = E.useSkill(s, 'shixiang', [ix(2, 2)]);
  ok('石像·石化', r.ok && c.stone === 3, r.msg);
})();

/* 19 镜灵 折光 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'jingling');
  put(s, ix(2, 2), 1, 'shushi');
  put(s, ix(3, 3), 1, 'cike');
  const r = E.useSkill(s, 'jingling', [ix(2, 2), ix(3, 3)]);
  ok('镜灵·折光', r.ok && s.board[ix(2, 2)].spirit === 'cike' && s.board[ix(3, 3)].spirit === 'shushi', r.msg);
})();

/* 20 猎手 标记 */
(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'lieshou');
  put(s, ix(5, 5), 1, 'shushi');
  const r = E.useSkill(s, 'lieshou', [ix(5, 5)]);
  ok('猎手·标记', r.ok && E.marked(ix(6, 6), s) && !E.canPlace(s, ix(6, 6)), r.msg);
})();

console.log('\n【行动互斥】');

(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'shoujiang');
  const p = E.place(s, ix(5, 5), 'shushi');
  const r = E.useSkill(s, 'shoujiang', [ix(6, 6)]);
  ok('落子后不可攻击', p.ok && !r.ok, r.msg);
})();

(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'shoujiang');
  const a = E.useSkill(s, 'shoujiang', [ix(6, 6)]);
  const r = E.place(s, ix(5, 5), 'shushi');
  ok('攻击后不可落子', a.ok && !r.ok, r.msg);
})();

(function () {
  const s = E.newGame({ first: 0, p0: ['shoujiang'], p1: ['shushi'] });
  put(s, ix(9, 9), 0, 'shoujiang');
  const r = E.useSkill(s, 'shoujiang', [ix(6, 6)]);
  ok('先手首回合禁攻击', !r.ok, r.msg);
})();

(function () {
  const s = fresh();
  put(s, ix(9, 9), 0, 'shoujiang');
  put(s, ix(9, 8), 0, 'shoujiang');
  E.useSkill(s, 'shoujiang', [ix(6, 6)]);
  const again = E.useSkill(s, 'shoujiang', [ix(7, 7)]);
  ok('每回合只能攻击一次', !again.ok, again.msg);
})();

(function () {
  const s = fresh();
  E.place(s, ix(5, 5), 'shushi');
  const again = E.place(s, ix(6, 6), 'shushi');
  ok('落子后回合立即结束', !again.ok, again.msg);
})();

console.log('\n【AI 对局 300 局】');

const PA = ['shushi', 'shuling', 'lishi', 'gongshou', 'cike'];
const PB = ['dushi', 'shoujiang', 'lvren', 'huanxing', 'lieshou'];

function playOut() {
  const s = E.newGame({ first: Math.random() < 0.5 ? 0 : 1, p0: PA, p1: PB });
  let guard = 0;
  while (!s.over && guard++ < 220) {
    const d = AI.decide(s);
    let done = false;
    if (d.type === 'attack' && d.skill) {
      done = E.useSkill(s, d.skill.spirit, d.skill.chosen).ok;
    }
    if (!done) {
      const sp = d.spirit || AI.bestSpirit(s, s.cur);
      const cell = d.place != null ? d.place : AI.bestPlace(s, s.cur);
      if (cell != null && sp) done = E.place(s, cell, sp).ok;
    }
    if (!done) {
      const cell = AI.bestPlace(s, s.cur);
      if (cell != null) done = E.place(s, cell, AI.bestSpirit(s, s.cur)).ok;
    }
    if (!done) {
      const et = E.endTurn(s);
      if (!et.ok) break;
      continue;
    }
    E.endTurn(s);
  }
  return s;
}

let five = 0, draw = 0, stuck = 0, errs = 0, firstWin = 0, turns = 0, skills = 0;

/* ---- 四个方向的五连判定（含斜线）---- */
(function () {
  const sp5 = ['lishi', 'shushi', 'shoujiang', 'shuling', 'gongshou'];
  const dirs = {
    '横向': [[0, 7], [1, 7], [2, 7], [3, 7], [4, 7]],
    '纵向': [[7, 0], [7, 1], [7, 2], [7, 3], [7, 4]],
    '斜向↘': [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]],
    '斜向↗': [[3, 7], [4, 6], [5, 5], [6, 4], [7, 3]]
  };
  Object.keys(dirs).forEach(function (name) {
    const s = E.newGame({ first: 0, p0: ALL, p1: ALL });
    s.turn = 2; s.cur = 0; s.acted = null;
    let ended = false;
    dirs[name].forEach(function (c, k) {
      s.cur = 0; s.acted = null;
      if (!E.place(s, E.ix(c[0], c[1]), sp5[k]).ok) return;
      if (s.over) { ended = true; }
      else { E.endTurn(s); s.cur = 0; }
    });
    ok(name + '五连判胜', s.over && !!s.result && s.result.type === 'five' && s.result.winner === 0,
      s.result ? JSON.stringify(s.result) : '未判胜');
  });
})();

const t0 = Date.now();
for (let n = 0; n < 300; n++) {
  let s;
  try { s = playOut(); } catch (e) { errs++; console.log('异常：' + e.message); continue; }
  if (!s.over) stuck++;
  else if (s.result.type === 'five') five++;
  else draw++;
  if (s.result && s.result.winner === s.first) firstWin++;
  turns += s.turn;
  let sk = 0;
  for (let i = 0; i < s.board.length; i++) if (s.board[i] && s.board[i].used) sk++;
  skills += sk;
}
const ms = Date.now() - t0;

ok('300 局全部正常结束', stuck === 0 && errs === 0, 'stuck ' + stuck + ' err ' + errs);
ok('五连占比 > 90%', five / 300 > 0.9, five + '/300');
console.log('  五连 ' + five + ' · 僵局 ' + draw + ' · 先手胜率 ' + (firstWin / 300 * 100).toFixed(1) + '%');
console.log('  平均回合 ' + (turns / 300).toFixed(1) + ' · 平均已用技能子 ' + (skills / 300).toFixed(1) + ' · 耗时 ' + ms + 'ms');

console.log('\n========================================');
console.log('通过 ' + pass + ' · 失败 ' + fail);
if (fail) { fails.forEach((f) => console.log('  ! ' + f)); process.exitCode = 1; }
else console.log('全部通过');
