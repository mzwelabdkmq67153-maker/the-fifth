/* 第五子 · 规则引擎（纯逻辑，无渲染、无 DOM）
 * 棋盘 15×15，五连即胜；棋子即技能载体。
 */
(function () {
  'use strict';
  var N = 15;
  var DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  var MID = 7;

  function ix(x, y) { return y * N + x; }
  function px(i) { return i % N; }
  function py(i) { return (i / N) | 0; }
  function inside(x, y) { return x >= 0 && x < N && y >= 0 && y < N; }
  function neighbors(i) {
    var out = [], x = px(i), y = py(i);
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      if (inside(x + dx, y + dy)) out.push(ix(x + dx, y + dy));
    }
    return out;
  }
  function sameLine(a, b) {
    var ax = px(a), ay = py(a), bx = px(b), by = py(b);
    return ax === bx || ay === by || Math.abs(ax - bx) === Math.abs(ay - by);
  }
  function cellsBetween(a, b) {
    var ax = px(a), ay = py(a), bx = px(b), by = py(b);
    var dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
    var out = [], x = ax + dx, y = ay + dy;
    while (x !== bx || y !== by) { out.push(ix(x, y)); x += dx; y += dy; }
    return out;
  }

  /* ---------- 建局 ---------- */

  function newGame(opt) {
    var first = opt.first === 1 ? 1 : 0;
    var s = {
      n: N,
      board: new Array(N * N).fill(null),
      seals: {},        // idx -> {life, owner}
      immune: {},       // idx -> life
      preloads: {},     // idx -> {owner, spirit, due, turn}
      bridges: [],      // {a,b,turn}
      cur: first,
      first: first,
      turn: 0,
      phase: 'place',   // place | skill | end
      usedSkill: false,
      extraDrop: false,
      costDiscount: 0,
      freeMove: null,
      over: false,
      result: null,
      log: [],
      seq: 0
    };
    s.players = [mkPlayer(0, opt.p0), mkPlayer(1, opt.p1)];
    s.players[first].mana = 4;
    s.players[1 - first].mana = 6;
    note(s, '开局：' + (first === 0 ? '先手' : '后手') + '先行，灵力 4 / 6');
    return s;
  }

  function mkPlayer(id, spirits) {
    var pool = {};
    spirits.forEach(function (sp) { pool[sp] = 2; });
    return { id: id, spirits: spirits.slice(), pool: pool, mana: 6, revealed: {} };
  }

  function note(s, msg) {
    s.log.push({ turn: s.turn, msg: msg });
    if (s.log.length > 200) s.log.shift();
  }

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  /* ---------- 查询 ---------- */

  function manaOf(s, p) { return s.players[p].mana; }

  function sealed(i, s) {
    var v = s.seals[i];
    return !!(v && v.life > 0);
  }

  function canPlace(s, i) {
    if (s.over || !inside(px(i), py(i))) return false;
    if (s.board[i]) return false;
    if (sealed(i, s)) return false;
    return true;
  }

  function poolLeft(s, p, spirit) { return s.players[p].pool[spirit] || 0; }

  function totalLeft(s, p) {
    var t = 0; for (var k in s.players[p].pool) t += s.players[p].pool[k];
    return t;
  }

  /* 场上可发动某技能的棋子（未用过技能的该棋灵子） */
  function skillCells(s, p, spirit) {
    var out = [];
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (c && c.owner === p && c.spirit === spirit && !c.used && !c.pending) out.push(i);
    }
    return out;
  }

  function skillCost(s, cell) {
    var base = SPIRIT_MAP[cell.spirit].cost;
    var cost = base + (cell.tax > 0 ? 1 : 0) - (s.costDiscount > 0 ? 1 : 0);
    return Math.max(1, cost);
  }

  function firstTurnLock(s, p) { return s.turn === 0 && p === s.first; }

  function skillStatus(s, spirit) {
    var p = s.cur, pl = s.players[p];
    var cells = skillCells(s, p, spirit);
    var lowest = 99;
    cells.forEach(function (i) { lowest = Math.min(lowest, skillCost(s, s.board[i])); });
    var locked = firstTurnLock(s, p) || s.usedSkill;
    var awake = cells.filter(function (i) { return s.board[i].muted <= 0; }).length > 0;
    return {
      spirit: spirit,
      cells: cells.length,
      cost: cells.length ? lowest : SPIRIT_MAP[spirit].cost,
      used: s.usedSkill,
      locked: locked,
      usable: limited(s, cells, lowest, locked) && awake
    };
  }

  function limited(s, cells, cost, locked) {
    if (!cells.length || locked) return false;
    return s.players[s.cur].mana >= cost;
  }

  /* ---------- 落子 ---------- */

  function place(s, i, spirit) {
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (s.phase === 'end') return { ok: false, msg: '本回合已结束' };
    if (s.phase === 'skill' && !s.extraDrop) return { ok: false, msg: '本回合已落子' };
    if (!canPlace(s, i)) return { ok: false, msg: '此格不可落子' };
    var p = s.cur, pl = s.players[p];
    if (pl.spirits.indexOf(spirit) < 0) return { ok: false, msg: '本局未携带该棋灵' };
    if ((pl.pool[spirit] || 0) <= 0) return { ok: false, msg: '该棋灵的子已用完' };

    var cell = {
      sid: ++s.seq, owner: p, spirit: spirit, shadow: false, pending: false,
      shield: 0, muted: 0, camo: 0, rot: 0, tax: 0, used: false
    };
    s.board[i] = cell;
    pl.pool[spirit]--;
    if (s.phase === 'skill') s.extraDrop = false; else s.phase = 'skill';

    passive(s, i, cell);
    note(s, name(p) + ' 落 ' + coord(i) + ' ' + SPIRIT_MAP[spirit].name);
    return { ok: true, cell: cell };
  }

  function name(p) { return p === 0 ? '黑' : '白'; }
  function coord(i) {
    var letters = 'ABCDEFGHIJKLMNO';
    return letters[px(i)] + (N - py(i));
  }

  function passive(s, i, cell) {
    var sp = cell.spirit, p = cell.owner;
    if (sp === 'lishi') {
      neighbors(i).forEach(function (j) {
        var c = s.board[j];
        if (c && c.owner !== p) { c.muted = 2; }
      });
      note(s, '力士封技：相邻敌子下回合无法发动技能');
    } else if (sp === 'shushi') {
      gainMana(s, p, 1);
    } else if (sp === 'shoujiang') {
      neighbors(i).forEach(function (j) {
        s.immune[j] = 2;
        if (s.seals[j]) { delete s.seals[j]; }
      });
      note(s, '守将固土：相邻 2 回合免疫封印');
    } else if (sp === 'shuling') {
      cell.shield = 2;
    } else if (sp === 'gongshou') {
      var best = -1;
      for (var j = 0; j < s.board.length; j++) {
        var c = s.board[j];
        if (!c || c.owner !== p || c.shadow) continue;
        var d = Math.max(Math.abs(px(j) - px(i)), Math.abs(py(j) - py(i)));
        if (d >= 2 && d <= 3 && sameLine(i, j) && cellsBetween(i, j).every(emptyCell(s))) { best = j; break; }
      }
      if (best >= 0) {
        s.bridges.push({ a: i, b: best, turn: s.turn });
        note(s, '弓手搭桥：' + coord(i) + ' ↔ ' + coord(best));
      }
    } else if (sp === 'huashi') {
      neighbors(i).forEach(function (j) {
        var c = s.board[j];
        if (c && c.owner === p) c.camo = 2;
      });
    } else if (sp === 'cike') {
      neighbors(i).forEach(function (j) {
        var c = s.board[j];
        if (c && c.owner !== p) s.players[p].revealed[c.spirit] = true;
      });
      note(s, '刺客窥形：相邻敌子棋灵已公开');
    } else if (sp === 'dushi') {
      neighbors(i).forEach(function (j) {
        var c = s.board[j];
        if (c && c.owner !== p) c.tax = 2;
      });
    } else if (sp === 'shuangzi') {
      var adj = neighbors(i).some(function (j) { var c = s.board[j]; return c && c.owner === p; });
      if (adj) gainMana(s, p, 1);
    } else if (sp === 'lvren') {
      s.freeMove = { from: i, owner: p };
    } else if (sp === 'xianzhi') {
      var foe = 1 - p;
      var opts = s.players[foe].spirits.filter(function (x) { return !s.players[p].revealed[x]; });
      if (!opts.length) opts = s.players[foe].spirits;
      s.players[p].revealed[opts[Math.floor(Math.random() * opts.length)]] = true;
      note(s, '先知先觉：掌握对方一种棋灵');
    } else if (sp === 'qishi') {
      s.costDiscount = 1;
    }
  }

  function emptyCell(s) { return function (j) { return !s.board[j] && !sealed(j, s); }; }

  function gainMana(s, p, n) {
    var pl = s.players[p];
    pl.mana = Math.min(10, pl.mana + n);
  }

  /* ---------- 技能目标 ---------- */

  function targetList(s, spirit, step, chosen) {
    var p = s.cur, out = [];
    var i, c;
    chosen = chosen || [];
    if (step === 0) {
      if (spirit === 'lishi' || spirit === 'cike' || spirit === 'dushi') {
        for (i = 0; i < s.board.length; i++) {
          c = s.board[i];
          if (!c || c.owner === p) continue;
          if (c.shield > 0) continue;
          if (spirit !== 'lishi' && c.camo > 0) continue;
          if (spirit === 'cike' && !inLongestLine(s, 1 - p, i)) continue;
          out.push(i);
        }
      } else if (spirit === 'shushi' || spirit === 'shuling' || spirit === 'lvren') {
        skillCells(s, p, spirit).forEach(function (j) {
          if (spirit === 'shushi' || spirit === 'lvren') {
            if (neighbors(j).some(function (k) { return canPlace(s, k); })) out.push(j);
          } else out.push(j);
        });
      } else if (spirit === 'gongshou') {
        skillCells(s, p, spirit).forEach(function (j) { out.push(j); });
      } else if (spirit === 'shoujiang' || spirit === 'qishi') {
        for (i = 0; i < s.board.length; i++) {
          if (s.immune[i] > 0) continue;
          if (canPlace(s, i) && !s.preloads[i]) out.push(i);
        }
      } else if (spirit === 'huashi') {
        var cc = ix(MID, MID);
        if (canPlace(s, mirrorOf(s, cc))) out.push(mirrorOf(s, cc));
      }
      return out;
    }
    var first = chosen[0];
    if (spirit === 'lishi') {
      neighbors(first).forEach(function (j) { if (canPlace(s, j)) out.push(j); });
    } else if (spirit === 'shushi') {
      neighbors(first).forEach(function (j) { if (canPlace(s, j)) out.push(j); });
    } else if (spirit === 'lvren') {
      for (i = 0; i < s.board.length; i++) {
        c = s.board[i];
        if (c && c.owner === p && i !== first) out.push(i);
      }
    } else if (spirit === 'gongshou') {
      for (i = 0; i < s.board.length; i++) {
        c = s.board[i];
        if (!c || c.owner !== p || i === first) continue;
        if (!sameLine(first, i)) continue;
        if (Math.abs(px(first) - px(i)) + Math.abs(py(first) - py(i)) < 2) continue;
        if (!cellsBetween(first, i).every(emptyCell(s))) continue;
        out.push(i);
      }
    }
    return out;
  }

  function mirrorOf(s, i) {
    var x = 2 * MID - px(i), y = 2 * MID - py(i);
    return inside(x, y) ? ix(x, y) : -1;
  }

  function useSkill(s, spirit, chosen) {
    var p = s.cur;
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (s.usedSkill) return { ok: false, msg: '本回合已发动过技能' };
    if (firstTurnLock(s, p)) return { ok: false, msg: '先手首回合不可发动技能' };
    var cells = skillCells(s, p, spirit);
    if (!cells.length) return { ok: false, msg: '场上没有可用的该棋灵' };
    if (cells.every(function (i) { return s.board[i].muted > 0; })) return { ok: false, msg: '该棋灵被封技' };

    var actor = cells.filter(function (i) { return s.board[i].muted <= 0; })[0];
    var actorCell = s.board[actor];
    var cost = skillCost(s, actorCell);
    if (s.players[p].mana < cost) return { ok: false, msg: '灵力不足（需 ' + cost + '）' };

    var res = applySkill(s, spirit, chosen, actor);
    if (!res.ok) return res;
    s.players[p].mana -= cost;
    actorCell.used = true;
    s.usedSkill = true;
    s.costDiscount = 0;
    note(s, name(p) + ' 发动 ' + SPIRIT_MAP[spirit].active + '（耗灵 ' + cost + '）');
    return { ok: true, cost: cost, msg: res.msg };
  }

  function applySkill(s, spirit, chosen, actor) {
    var p = s.cur, i = chosen[0], c = s.board[i];
    if (spirit === 'lishi') {
      var j = chosen[1];
      if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
      if (!inside(px(j), py(j))) return { ok: false, msg: '推出棋盘外' };
      if (s.board[j] || sealed(j, s)) return { ok: false, msg: '目标格被占或被封印' };
      s.board[j] = c; s.board[i] = null;
      return { ok: true, msg: '推手：' + coord(i) + ' → ' + coord(j) };
    }
    if (spirit === 'shushi') {
      var t = chosen[1];
      if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
      if (s.board[t] || sealed(t, s)) return { ok: false, msg: '目标格被占或被封印' };
      s.board[t] = c; s.board[i] = null;
      return { ok: true, msg: '牵引：' + coord(i) + ' → ' + coord(t) };
    }
    if (spirit === 'shoujiang') {
      if (s.board[i] || s.immune[i] > 0) return { ok: false, msg: '该格不可封印' };
      s.seals[i] = { life: 4, owner: p };
      return { ok: true, msg: '封土：' + coord(i) + ' 封印' };
    }
    if (spirit === 'shuling') {
      if (!c || c.owner !== p || c.shadow) return { ok: false, msg: '目标须为己方真子' };
      c.shield = 3;
      return { ok: true, msg: '扎根：' + coord(i) + ' 获护盾' };
    }
    if (spirit === 'gongshou') {
      var b = chosen[1], d = s.board[b];
      if (!c || !d || c.owner !== p || d.owner !== p) return { ok: false, msg: '须选两枚己子' };
      if (!sameLine(i, b) || !cellsBetween(i, b).every(emptyCell(s))) return { ok: false, msg: '两子须同线且中间为空' };
      s.bridges.push({ a: i, b: b, turn: s.turn });
      return { ok: true, msg: '跳桥：' + coord(i) + ' ↔ ' + coord(b) };
    }
    if (spirit === 'huashi') {
      if (s.board[i] || sealed(i, s)) return { ok: false, msg: '对称点不可用' };
      s.board[i] = {
        sid: ++s.seq, owner: p, spirit: 'huashi', shadow: true, pending: false,
        shield: 0, muted: 0, camo: 0, rot: 0, tax: 0, used: true
      };
      return { ok: true, msg: '镜像：' + coord(i) + ' 生成影子' };
    }
    if (spirit === 'cike') {
      if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
      s.board[i] = null;
      return { ok: true, msg: '断链：移除 ' + coord(i) };
    }
    if (spirit === 'dushi') {
      if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
      c.rot = 4;
      return { ok: true, msg: '蚀骨：' + coord(i) + ' 标记' };
    }
    if (spirit === 'shuangzi') {
      if (totalLeft(s, p) <= 0) return { ok: false, msg: '子库已空' };
      s.extraDrop = true;
      return { ok: true, msg: '双生：本回合可再落一子' };
    }
    if (spirit === 'lvren') {
      var t2 = chosen[1], d2 = s.board[t2];
      if (!c || c.owner !== p || !d2 || d2.owner !== p) return { ok: false, msg: '须选两枚己子' };
      s.board[i] = d2; s.board[t2] = c;
      return { ok: true, msg: '换位：' + coord(i) + ' ⇄ ' + coord(t2) };
    }
    if (spirit === 'xianzhi') {
      var foe = 1 - p;
      s.players[foe].spirits.forEach(function (x) { s.players[p].revealed[x] = true; });
      return { ok: true, msg: '观星：已知对方全部棋灵' };
    }
    if (spirit === 'qishi') {
      if (s.board[i]) return { ok: false, msg: '该格已被占' };
      s.preloads[i] = { owner: p, spirit: actorSpirit(s, actor), due: s.turn + 2 };
      return { ok: true, msg: '定式：' + coord(i) + ' 预置' };
    }
    return { ok: false, msg: '未知技能' };
  }

  function actorSpirit(s, actor) {
    var c = s.board[actor];
    return c ? c.spirit : 'qishi';
  }

  /* ---------- 连线判定 ---------- */

  function bridged(s, a, b) {
    for (var k = 0; k < s.bridges.length; k++) {
      var x = s.bridges[k];
      if (x.turn !== s.turn) continue;
      if ((x.a === a && x.b === b) || (x.a === b && x.b === a)) return true;
    }
    return false;
  }

  function lineCells() {
    var lines = [], i, j;
    for (j = 0; j < N; j++) { var row = []; for (i = 0; i < N; i++) row.push(ix(i, j)); lines.push(row); }
    for (i = 0; i < N; i++) { var col = []; for (j = 0; j < N; j++) col.push(ix(i, j)); lines.push(col); }
    for (var k = -N + 1; k < N; k++) {
      var d1 = [], d2 = [];
      for (i = 0; i < N; i++) {
        j = i + k;
        if (j >= 0 && j < N) d1.push(ix(i, j));
        j = k - i;
        if (j >= 0 && j < N) d2.push(ix(i, j));
      }
      if (d1.length >= 5) lines.push(d1);
      if (d2.length >= 5) lines.push(d2);
    }
    return lines;
  }

  var LINES = lineCells();

  function ownerAt(s, i, owner) {
    var c = s.board[i];
    if (!c || c.owner !== owner || c.shadow || c.pending) return false;
    return true;
  }

  function bestLine(s, owner) {
    var best = { len: 0, cells: [] };
    for (var l = 0; l < LINES.length; l++) {
      var line = LINES[l], run = [], prev = -1;
      for (var k = 0; k < line.length; k++) {
        var i = line[k];
        if (!ownerAt(s, i, owner)) continue;
        var linked = prev >= 0 && (Math.abs(px(i) - px(prev)) + Math.abs(py(i) - py(prev)) === 1 || bridged(s, prev, i));
        if (!linked) run = [];
        run.push(i);
        prev = i;
        if (run.length > best.len) best = { len: run.length, cells: run.slice() };
      }
    }
    return best;
  }

  function inLongestLine(s, owner, i) {
    var b = bestLine(s, owner);
    return b.len >= 2 && b.cells.indexOf(i) >= 0;
  }

  function checkEnd(s) {
    if (s.over) return;
    var b0 = bestLine(s, 0), b1 = bestLine(s, 1);
    if (b0.len >= 5 || b1.len >= 5) {
      var winner = b0.len >= 5 && b1.len >= 5 ? (s.cur === 0 ? 0 : 1) : (b0.len >= 5 ? 0 : 1);
      s.over = true;
      s.result = { type: 'five', winner: winner, cells: winner === 0 ? b0.cells : b1.cells };
      note(s, name(winner) + ' 五连成立');
      return;
    }
    if (totalLeft(s, 0) === 0 && totalLeft(s, 1) === 0 && !countPending(s)) {
      s.over = true;
      var t0 = tally(s, 0), t1 = tally(s, 1);
      var w = t0 > t1 ? 0 : (t1 > t0 ? 1 : (s.first === 0 ? 1 : 0));
      s.result = { type: 'draw', winner: w, tally: [t0, t1] };
      note(s, '子库耗尽，按僵局判定：' + name(w) + ' 胜');
    }
  }

  function countPending(s) {
    return Object.keys(s.preloads).length;
  }

  function tally(s, p) {
    var longest = bestLine(s, p).len;
    var center = 0;
    for (var y = 5; y < 10; y++) for (var x = 5; x < 10; x++) if (ownerAt(s, ix(x, y), p)) center++;
    var skills = 0;
    s.players[p].spirits.forEach(function (sp) { skills += skillCells(s, p, sp).length; });
    return longest * 100000 + center * 1000 + skills;
  }

  /* ---------- 回合结算 ---------- */

  function endTurn(s, skipSkill) {
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (s.phase === 'place' && totalLeft(s, s.cur) > 0 && !s.usedSkill) return { ok: false, msg: '请先落子' };
    s.phase = 'end';
    settle(s);
    return { ok: true };
  }

  function settle(s) {
    // 1. 延迟移除
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (!c) continue;
      if (c.rot > 0) {
        c.rot--;
        if (c.rot === 0 && c.shield <= 0) {
          s.board[i] = null;
          note(s, '蚀骨发作：移除 ' + coord(i));
        }
      }
    }
    // 2. 预置转正
    for (var k in s.preloads) {
      var pre = s.preloads[k];
      if (pre.due <= s.turn) {
        delete s.preloads[k];
        if (!s.board[k] && !sealed(+k, s)) {
          s.board[+k] = {
            sid: ++s.seq, owner: pre.owner, spirit: pre.spirit, shadow: false, pending: false,
            shield: 0, muted: 0, camo: 0, rot: 0, tax: 0, used: false
          };
          note(s, '定式落下：' + coord(+k) + ' ' + SPIRIT_MAP[pre.spirit].name);
        } else {
          s.players[pre.owner].pool[pre.spirit] = (s.players[pre.owner].pool[pre.spirit] || 0) + 1;
        }
      }
    }
    // 3. 封印到期
    for (var q in s.seals) if (s.seals[q].life <= 0) delete s.seals[q];
    for (var r in s.immune) if (s.immune[r] <= 0) delete s.immune[r];

    checkEnd(s);
    if (s.over) return;

    // 4. 交接
    s.turn++;
    s.cur = 1 - s.cur;
    s.phase = 'place';
    s.usedSkill = false;
    s.extraDrop = false;
    s.costDiscount = 0;
    s.freeMove = null;
    s.bridges = s.bridges.filter(function (b) { return b.turn >= s.turn; });

    // 5. 新回合开始
    tickStatus(s);
    if (s.turn > 1) gainMana(s, s.cur, 2);
    note(s, name(s.cur) + ' 回合开始，灵力 ' + s.players[s.cur].mana);
  }

  function tickStatus(s) {
    for (var k in s.seals) if (s.seals[k].life > 0) s.seals[k].life--;
    for (var q in s.immune) s.immune[q]--;
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (!c) continue;
      if (c.shield > 0) c.shield--;
      if (c.muted > 0) c.muted--;
      if (c.camo > 0) c.camo--;
      if (c.tax > 0) c.tax--;
    }
  }

  /* ---------- 自由移动（旅人被动） ---------- */

  function freeMove(s, to) {
    if (!s.freeMove) return { ok: false, msg: '没有可移动的子' };
    var from = s.freeMove.from, c = s.board[from];
    if (!c) return { ok: false, msg: '子已不在原位' };
    if (!canPlace(s, to)) return { ok: false, msg: '目标格不可落' };
    s.board[to] = c; s.board[from] = null;
    s.freeMove = null;
    note(s, '旅人随行：' + coord(from) + ' → ' + coord(to));
    return { ok: true };
  }

  /* ---------- 对外 ---------- */

  window.Engine = {
    N: N,
    ix: ix, px: px, py: py, coord: coord,
    newGame: newGame,
    clone: clone,
    canPlace: canPlace,
    place: place,
    targetList: targetList,
    skillStatus: skillStatus,
    skillCells: skillCells,
    skillCost: skillCost,
    useSkill: useSkill,
    endTurn: endTurn,
    settle: settle,
    bestLine: bestLine,
    tally: tally,
    totalLeft: totalLeft,
    poolLeft: poolLeft,
    sealed: sealed,
    freeMove: freeMove,
    checkEnd: checkEnd,
    name: name,
    neighbors: neighbors,
    sameLine: sameLine,
    cellsBetween: cellsBetween,
    emptyCell: emptyCell,
    owners: ownerAt,
    inLongestLine: inLongestLine,
    note: note
  };
})();
