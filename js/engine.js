/* 第五子 · 规则引擎 v0.2
 * 每回合二选一：落子 或 攻击。棋子即技能载体，攻击由场上棋子发动。
 */
(function () {
  'use strict';
  var N = 15;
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
      seals: {},       // idx -> {life, owner}
      marks: {},       // idx -> {life, owner}  猎手标记：周围不可落子
      immune: {},      // idx -> life
      preloads: {},    // idx -> {owner, spirit, due}
      bridges: [],     // {a,b,turn}
      quench: [0, 0],  // 铸剑师淬火
      cur: first,
      first: first,
      turn: 0,
      acted: null,     // null | 'place' | 'attack'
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
    s.players[1 - first].mana = 7;
    note(s, '开局：' + name(first) + '先行，灵力 4 / 7');
    return s;
  }

  function mkPlayer(id, spirits) {
    var pool = {};
    spirits.forEach(function (sp) { pool[sp] = 2; });
    return { id: id, spirits: spirits.slice(), pool: pool, mana: 6, revealed: {} };
  }

  function note(s, msg) {
    s.log.push({ turn: s.turn, msg: msg });
    if (s.log.length > 240) s.log.shift();
  }

  function clone(s) { return JSON.parse(JSON.stringify(s)); }
  function name(p) { return p === 0 ? '墨' : '素'; }
  function coord(i) {
    var L = 'ABCDEFGHIJKLMNO';
    return L[px(i)] + (N - py(i));
  }

  /* ---------- 查询 ---------- */

  function sealed(i, s) {
    var v = s.seals[i];
    return !!(v && v.life > 0);
  }
  function marked(i, s) {
    var v = s.marks[i];
    return !!(v && v.life > 0);
  }

  function canPlace(s, i) {
    if (s.over || !inside(px(i), py(i))) return false;
    if (s.board[i]) return false;
    if (sealed(i, s) || marked(i, s)) return false;
    return true;
  }

  function poolLeft(s, p, spirit) { return s.players[p].pool[spirit] || 0; }
  function totalLeft(s, p) {
    var t = 0; for (var k in s.players[p].pool) t += s.players[p].pool[k];
    return t;
  }

  function skillCells(s, p, spirit) {
    var out = [];
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (c && c.owner === p && c.spirit === spirit && !c.used && !c.pending && !c.shadow) out.push(i);
    }
    return out;
  }

  function lockedCell(c) { return c && (c.shield > 0 || c.stone > 0 || c.camo > 0 || c.ghost > 0); }

  function skillCost(s, cell) {
    var base = SPIRIT_MAP[cell.spirit].cost;
    var cost = base + (cell.tax > 0 ? 1 : 0) - (s.costDiscount > 0 ? 1 : 0);
    return Math.max(1, cost);
  }

  function attackLocked(s, p) {
    return (s.turn === 0 && p === s.first) || s.acted === 'place';
  }

  function skillStatus(s, spirit) {
    var p = s.cur;
    var cells = skillCells(s, p, spirit);
    var lowest = 99;
    cells.forEach(function (i) { lowest = Math.min(lowest, skillCost(s, s.board[i])); });
    var lock = attackLocked(s, p) || s.acted === 'attack';
    var awake = cells.some(function (i) { return s.board[i].muted <= 0; });
    var fullMana = s.players[p].mana;
    return {
      spirit: spirit,
      cells: cells.length,
      cost: cells.length ? lowest : SPIRIT_MAP[spirit].cost,
      locked: lock,
      usable: cells.length > 0 && awake && !lock && fullMana >= lowest
    };
  }

  /* ---------- 落子 ---------- */

  function place(s, i, spirit) {
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (s.acted === 'place') return { ok: false, msg: '本回合已落子，不能再落子' };
    if (s.acted === 'attack' && !s.extraDrop) return { ok: false, msg: '本回合已选择攻击，不能再落子' };
    if (!canPlace(s, i)) return { ok: false, msg: sealed(i, s) ? '该格已被封印' : (marked(i, s) ? '该格被标记，暂不可落' : '此格已有子') };
    var p = s.cur, pl = s.players[p];
    if (pl.spirits.indexOf(spirit) < 0) return { ok: false, msg: '本局未携带该棋灵' };
    if ((pl.pool[spirit] || 0) <= 0) return { ok: false, msg: '该棋灵的子已用完' };

    var cell = mkCell(++s.seq, p, spirit);
    s.board[i] = cell;
    pl.pool[spirit]--;

    if (s.quench[p] > 0) {
      s.quench[p] = 0;
      cell.shield = 3;
      cell.noPush = 2;
      note(s, '淬火生效：' + coord(i) + ' 落下时自带护盾');
    }

    if (s.acted === 'attack') s.extraDrop = false;
    s.acted = s.acted === 'attack' ? 'attack' : 'place';

    passive(s, i, cell);
    note(s, name(p) + ' 落 ' + coord(i) + ' ' + SPIRIT_MAP[spirit].name);
    return { ok: true, cell: cell };
  }

  function mkCell(sid, owner, spirit) {
    return {
      sid: sid, owner: owner, spirit: spirit, shadow: false, pending: false,
      shield: 0, muted: 0, camo: 0, ghost: 0, stone: 0, noPush: 0,
      rot: 0, tax: 0, rotImmune: 0, used: false
    };
  }

  function passive(s, i, cell) {
    var sp = cell.spirit, p = cell.owner, foe = 1 - p;
    var adj = neighbors(i);
    switch (sp) {
      case 'lishi':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) c.muted = 2; });
        break;
      case 'shushi': gainMana(s, p, 1); break;
      case 'shoujiang':
        adj.forEach(function (j) { s.immune[j] = 2; delete s.seals[j]; });
        break;
      case 'shuling': cell.shield = 2; break;
      case 'gongshou': autoBridge(s, i, p); break;
      case 'huashi':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner === p) c.camo = 2; });
        break;
      case 'cike':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) s.players[p].revealed[c.spirit] = true; });
        break;
      case 'dushi':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) c.tax = 2; });
        break;
      case 'shuangzi':
        if (adj.some(function (j) { var c = s.board[j]; return c && c.owner === p; })) gainMana(s, p, 1);
        break;
      case 'lvren': s.freeMove = { from: i, owner: p }; break;
      case 'xianzhi': revealOne(s, p); break;
      case 'qishi': s.costDiscount = 1; break;
      case 'tiewei':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) c.noPush = 2; });
        break;
      case 'yingxing': cell.ghost = 2; break;
      case 'yishi':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner === p) c.rotImmune = 2; });
        break;
      case 'zhujian':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner === p) c.noPush = 2; });
        break;
      case 'huanxing':
        if (adj.some(function (j) { var c = s.board[j]; return c && c.owner !== p; })) gainMana(s, p, 1);
        break;
      case 'shixiang': cell.stone = 2; break;
      case 'jingling':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) s.players[p].revealed[c.spirit] = true; });
        break;
      case 'lieshou':
        adj.forEach(function (j) { var c = s.board[j]; if (c && c.owner !== p) c.tax = 2; });
        break;
    }
  }

  function revealOne(s, p) {
    var foe = 1 - p;
    var opts = s.players[foe].spirits.filter(function (x) { return !s.players[p].revealed[x]; });
    if (!opts.length) opts = s.players[foe].spirits;
    s.players[p].revealed[opts[Math.floor(Math.random() * opts.length)]] = true;
  }

  function autoBridge(s, i, p) {
    for (var j = 0; j < s.board.length; j++) {
      var c = s.board[j];
      if (!c || c.owner !== p || c.shadow) continue;
      var d = Math.max(Math.abs(px(j) - px(i)), Math.abs(py(j) - py(i)));
      if (d >= 2 && d <= 3 && sameLine(i, j) && cellsBetween(i, j).every(emptyCell(s))) {
        s.bridges.push({ a: i, b: j, turn: s.turn });
        note(s, '弓手搭桥：' + coord(i) + ' ↔ ' + coord(j));
        return;
      }
    }
  }

  function emptyCell(s) { return function (j) { return !s.board[j] && !sealed(j, s); }; }

  function gainMana(s, p, n) {
    s.players[p].mana = Math.min(10, s.players[p].mana + n);
  }

  /* ---------- 攻击目标 ---------- */

  function targetList(s, spirit, step, chosen) {
    var p = s.cur;
    var out = [], i, c;
    chosen = chosen || [];
    var target = SPIRIT_MAP[spirit].target;

    if (step === 0) {
      if (target === 'enemy') {
        for (i = 0; i < s.board.length; i++) {
          c = s.board[i];
          if (!c || c.owner === p) continue;
          if (lockedCell(c)) continue;
          if (spirit === 'cike' && !inLongestLine(s, 1 - p, i)) continue;
          out.push(i);
        }
      } else if (target === 'own') {
        skillCells(s, p, spirit).forEach(function (j) {
          if (spirit === 'tiewei' || spirit === 'shuling' || spirit === 'shixiang' || spirit === 'yishi') out.push(j);
          else if (s.board[j].stone <= 0) out.push(j);
        });
      } else if (target === 'empty') {
        for (i = 0; i < s.board.length; i++) {
          if (s.immune[i] > 0) continue;
          if (canPlace(s, i) && !s.preloads[i]) out.push(i);
        }
      } else if (target === 'pair') {
        skillCells(s, p, spirit).forEach(function (j) { out.push(j); });
      } else if (target === 'pairOwn') {
        skillCells(s, p, spirit).forEach(function (j) { out.push(j); });
      } else if (target === 'jump') {
        skillCells(s, p, spirit).forEach(function (j) {
          if (s.board[j].stone > 0) return;
          for (var k = 0; k < 8; k++) {
            var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
            var dx = dirs[k][0], dy = dirs[k][1];
            var x = px(j) + dx * 2, y = py(j) + dy * 2;
            if (!inside(x, y)) continue;
            if (!canPlace(s, ix(x, y))) continue;
            if (out.indexOf(ix(x, y)) < 0) out.push(ix(x, y));
          }
        });
      } else if (target === 'swapEnemy') {
        skillCells(s, p, spirit).forEach(function (j) {
          if (s.board[j].stone > 0) return;
          if (neighbors(j).some(function (k) { var d = s.board[k]; return d && d.owner !== p && !lockedCell(d); })) out.push(j);
        });
      } else if (target === 'enemyPair') {
        for (i = 0; i < s.board.length; i++) {
          c = s.board[i];
          if (!c || c.owner === p || lockedCell(c)) continue;
          out.push(i);
        }
      } else if (target === 'none') {
        if (spirit === 'huashi') {
          var m = mirrorOf(s, ix(MID, MID));
          if (m >= 0 && canPlace(s, m)) out.push(m);
        }
      }
      return out;
    }

    var first = chosen[0];
    if (spirit === 'lishi' || spirit === 'shushi') {
      neighbors(first).forEach(function (j) { if (canPlace(s, j)) out.push(j); });
    } else if (spirit === 'gongshou') {
      for (i = 0; i < s.board.length; i++) {
        c = s.board[i];
        if (!c || c.owner !== p || i === first || c.shadow) continue;
        if (!sameLine(first, i)) continue;
        if (Math.abs(px(first) - px(i)) + Math.abs(py(first) - py(i)) < 2) continue;
        if (!cellsBetween(first, i).every(emptyCell(s))) continue;
        out.push(i);
      }
    } else if (spirit === 'lvren') {
      for (i = 0; i < s.board.length; i++) {
        c = s.board[i];
        if (c && c.owner === p && i !== first && c.stone <= 0) out.push(i);
      }
    } else if (spirit === 'huanxing') {
      neighbors(first).forEach(function (j) {
        c = s.board[j];
        if (c && c.owner !== p && !lockedCell(c) && s.board[first].stone <= 0) out.push(j);
      });
    } else if (spirit === 'jingling') {
      for (i = 0; i < s.board.length; i++) {
        c = s.board[i];
        if (!c || c.owner === p || i === first || lockedCell(c)) continue;
        out.push(i);
      }
    } else if (spirit === 'yingxing') {
      // 第二步由第一步的己子决定，已在 step0 里枚举了空点，这里只需校验
      out = [first];
    }
    return out;
  }

  function mirrorOf(s, i) {
    var x = 2 * MID - px(i), y = 2 * MID - py(i);
    return inside(x, y) ? ix(x, y) : -1;
  }

  /* ---------- 攻击 ---------- */

  function useSkill(s, spirit, chosen) {
    var p = s.cur;
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (s.acted === 'place') return { ok: false, msg: '本回合已落子，不能再攻击' };
    if (s.acted === 'attack') return { ok: false, msg: '本回合已攻击过' };
    if (s.turn === 0 && p === s.first) return { ok: false, msg: '先手首回合不可攻击' };
    var cells = skillCells(s, p, spirit);
    if (!cells.length) return { ok: false, msg: '场上没有可发动该攻击的棋子' };
    if (cells.every(function (i) { return s.board[i].muted > 0; })) return { ok: false, msg: '该棋灵被封技' };

    var actor = cells.filter(function (i) { return s.board[i].muted <= 0; })[0];
    var actorCell = s.board[actor];
    var cost = skillCost(s, actorCell);
    if (s.players[p].mana < cost) return { ok: false, msg: '灵力不足（需 ' + cost + '）' };

    var res = apply(s, spirit, chosen, actor);
    if (!res.ok) return res;
    s.players[p].mana -= cost;
    actorCell.used = true;
    s.acted = 'attack';
    s.costDiscount = 0;
    note(s, name(p) + ' 发动 ' + SPIRIT_MAP[spirit].active + '（耗灵 ' + cost + '）');
    return { ok: true, cost: cost, msg: res.msg };
  }

  function apply(s, spirit, chosen, actor) {
    var p = s.cur, i = chosen[0], c = s.board[i];
    switch (spirit) {
      case 'lishi': {
        var j = chosen[1];
        if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
        if (c.noPush > 0 || c.stone > 0) return { ok: false, msg: '这枚子推不动' };
        if (!inside(px(j), py(j))) return { ok: false, msg: '推出棋盘外' };
        if (s.board[j] || sealed(j, s) || marked(j, s)) return { ok: false, msg: '目标格被占或被封' };
        s.board[j] = c; s.board[i] = null;
        return { ok: true, msg: '推手：' + coord(i) + ' → ' + coord(j) };
      }
      case 'shushi': {
        var t = chosen[1];
        if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
        if (c.stone > 0) return { ok: false, msg: '石化的子挪不动' };
        if (s.board[t] || sealed(t, s)) return { ok: false, msg: '目标格被占或被封印' };
        s.board[t] = c; s.board[i] = null;
        return { ok: true, msg: '牵引：' + coord(i) + ' → ' + coord(t) };
      }
      case 'shoujiang':
        if (s.board[i] || s.immune[i] > 0) return { ok: false, msg: '该格不可封印' };
        s.seals[i] = { life: 4, owner: p };
        return { ok: true, msg: '封土：' + coord(i) + ' 封印' };
      case 'shuling':
        if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
        c.shield = 3;
        return { ok: true, msg: '扎根：' + coord(i) + ' 获护盾' };
      case 'gongshou': {
        var b = chosen[1], d = s.board[b];
        if (!c || !d || c.owner !== p || d.owner !== p) return { ok: false, msg: '须选两枚己子' };
        if (!sameLine(i, b) || !cellsBetween(i, b).every(emptyCell(s))) return { ok: false, msg: '两子须同线且中间为空' };
        s.bridges.push({ a: i, b: b, turn: s.turn });
        return { ok: true, msg: '跳桥：' + coord(i) + ' ↔ ' + coord(b) };
      }
      case 'huashi':
        i = chosen[0];
        if (i == null || i < 0) i = mirrorOf(s, ix(MID, MID));
        if (i < 0 || s.board[i] || sealed(i, s)) return { ok: false, msg: '对称点不可用' };
        s.board[i] = { sid: ++s.seq, owner: p, spirit: 'huashi', shadow: true, pending: false,
          shield: 0, muted: 0, camo: 0, ghost: 0, stone: 0, noPush: 0, rot: 0, tax: 0, rotImmune: 0, used: true };
        return { ok: true, msg: '镜像：' + coord(i) + ' 生成影子' };
      case 'cike':
        if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
        s.board[i] = null;
        return { ok: true, msg: '断链：移除 ' + coord(i) };
      case 'dushi':
        if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
        if (c.rotImmune > 0) return { ok: false, msg: '该子免疫蚀骨' };
        c.rot = 4;
        return { ok: true, msg: '蚀骨：' + coord(i) + ' 标记' };
      case 'shuangzi':
        if (totalLeft(s, p) <= 0) return { ok: false, msg: '子库已空' };
        s.extraDrop = true;
        return { ok: true, msg: '双生：这次攻击换成一次额外落子' };
      case 'lvren': {
        var t2 = chosen[1], d2 = s.board[t2];
        if (!c || c.owner !== p || !d2 || d2.owner !== p) return { ok: false, msg: '须选两枚己子' };
        if (c.stone > 0 || d2.stone > 0) return { ok: false, msg: '石化的子换不了' };
        s.board[i] = d2; s.board[t2] = c;
        return { ok: true, msg: '换位：' + coord(i) + ' ⇄ ' + coord(t2) };
      }
      case 'xianzhi':
        s.players[1 - p].spirits.forEach(function (x) { s.players[p].revealed[x] = true; });
        return { ok: true, msg: '观星：已知对方全部棋灵' };
      case 'qishi':
        if (s.board[i]) return { ok: false, msg: '该格已被占' };
        var qsp = actorSpirit(s, actor);
        if ((s.players[p].pool[qsp] || 0) <= 0) return { ok: false, msg: '该棋灵的子已用完' };
        s.players[p].pool[qsp]--;
        s.preloads[i] = { owner: p, spirit: qsp, due: s.turn + 2 };
        return { ok: true, msg: '定式：' + coord(i) + ' 预置' };
      case 'tiewei':
        if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
        c.shield = 3;
        return { ok: true, msg: '壁垒：' + coord(i) + ' 获护盾' };
      case 'yingxing': {
        if (s.board[i]) return { ok: false, msg: '落点已有子' };
        var from = findJumpSource(s, p, spirit, i);
        if (from < 0) return { ok: false, msg: '没有可跳过来的子' };
        s.board[i] = s.board[from]; s.board[from] = null;
        return { ok: true, msg: '潜行：' + coord(from) + ' → ' + coord(i) };
      }
      case 'yishi':
        if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
        c.rot = 0;
        gainMana(s, p, 1);
        return { ok: true, msg: '续命：' + coord(i) + ' 蚀骨清除' };
      case 'zhujian':
        s.quench[p] = 2;
        return { ok: true, msg: '淬火：下一次落子将被强化' };
      case 'huanxing': {
        var t3 = chosen[1], d3 = s.board[t3];
        if (!c || c.owner !== p || !d3 || d3.owner === p) return { ok: false, msg: '须选己子与相邻敌子' };
        if (c.stone > 0 || d3.stone > 0 || d3.noPush > 0) return { ok: false, msg: '有子被固定，换不了' };
        if (!neighbors(i).some(function (k) { return k === t3; })) return { ok: false, msg: '两子须相邻' };
        s.board[i] = d3; s.board[t3] = c;
        return { ok: true, msg: '错位：' + coord(i) + ' ⇄ ' + coord(t3) };
      }
      case 'shixiang':
        if (!c || c.owner !== p) return { ok: false, msg: '目标须为己子' };
        c.stone = 3;
        return { ok: true, msg: '石化：' + coord(i) + ' 固定 2 回合' };
      case 'jingling': {
        var e = chosen[1], d4 = s.board[e];
        if (!c || c.owner === p || !d4 || d4.owner === p) return { ok: false, msg: '须选两枚敌子' };
        if (c.stone > 0 || d4.stone > 0) return { ok: false, msg: '石化的子折不动' };
        s.board[i] = d4; s.board[e] = c;
        return { ok: true, msg: '折光：' + coord(i) + ' ⇄ ' + coord(e) };
      }
      case 'lieshou':
        if (!c || c.owner === p) return { ok: false, msg: '目标须为敌子' };
        neighbors(i).forEach(function (j) { s.marks[j] = { life: 2, owner: p }; });
        return { ok: true, msg: '标记：' + coord(i) + ' 周围被钉住' };
    }
    return { ok: false, msg: '未知攻击' };
  }

  function actorSpirit(s, actor) {
    var c = s.board[actor];
    return c ? c.spirit : 'qishi';
  }

  function findJumpSource(s, p, spirit, to) {
    var cells = skillCells(s, p, spirit);
    for (var k = 0; k < cells.length; k++) {
      var from = cells[k];
      if (s.board[from].stone > 0) continue;
      var dx = px(to) - px(from), dy = py(to) - py(from);
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
      if (!(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) continue;
      return from;
    }
    return -1;
  }

  /* ---------- 连线 ---------- */

  function bridged(s, a, b) {
    for (var k = 0; k < s.bridges.length; k++) {
      var x = s.bridges[k];
      if (x.turn !== s.turn) continue;
      if ((x.a === a && x.b === b) || (x.a === b && x.b === a)) return true;
    }
    return false;
  }

  function buildLines() {
    var lines = [], i, j, k;
    for (j = 0; j < N; j++) { var row = []; for (i = 0; i < N; i++) row.push(ix(i, j)); lines.push(row); }
    for (i = 0; i < N; i++) { var col = []; for (j = 0; j < N; j++) col.push(ix(i, j)); lines.push(col); }
    for (k = -N + 1; k < N; k++) {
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
  var LINES = buildLines();

  function ownerAt(s, i, owner) {
    var c = s.board[i];
    return !!(c && c.owner === owner && !c.shadow && !c.pending);
  }

  function bestLine(s, owner) {
    var best = { len: 0, cells: [] };
    for (var l = 0; l < LINES.length; l++) {
      var line = LINES[l], run = 0, prev = -1, start = 0;
      for (var k = 0; k < line.length; k++) {
        var i = line[k];
        if (!ownerAt(s, i, owner)) continue;
        var linked = prev >= 0 && (Math.abs(px(i) - px(prev)) + Math.abs(py(i) - py(prev)) === 1 || bridged(s, prev, i));
        if (!linked) { run = 0; start = k; }
        run++;
        prev = i;
        if (run > best.len) {
          var from = k - run + 1, arr = [];
          for (var q = from; q <= k; q++) arr.push(line[q]);
          best = { len: run, cells: arr };
        }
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
      var winner = b0.len >= 5 && b1.len >= 5 ? s.cur : (b0.len >= 5 ? 0 : 1);
      s.over = true;
      s.result = { type: 'five', winner: winner, cells: winner === 0 ? b0.cells : b1.cells };
      note(s, name(winner) + ' 五连成立');
      return;
    }
    if (totalLeft(s, 0) === 0 && totalLeft(s, 1) === 0 && !Object.keys(s.preloads).length) {
      s.over = true;
      var t0 = tally(s, 0), t1 = tally(s, 1);
      var w = t0 > t1 ? 0 : (t1 > t0 ? 1 : (s.first === 0 ? 1 : 0));
      s.result = { type: 'draw', winner: w, tally: [t0, t1] };
      note(s, '子库耗尽，按僵局判定：' + name(w) + ' 胜');
    }
  }

  function tally(s, p) {
    var longest = bestLine(s, p).len, center = 0, skills = 0;
    for (var y = 5; y < 10; y++) for (var x = 5; x < 10; x++) if (ownerAt(s, ix(x, y), p)) center++;
    s.players[p].spirits.forEach(function (sp) { skills += skillCells(s, p, sp).length; });
    return longest * 100000 + center * 1000 + skills;
  }

  /* ---------- 结算 ---------- */

  function endTurn(s) {
    if (s.over) return { ok: false, msg: '对局已结束' };
    if (!s.acted && totalLeft(s, s.cur) > 0) return { ok: false, msg: '本回合要落一子或发动一次攻击' };
    settle(s);
    return { ok: true };
  }

  function settle(s) {
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (!c) continue;
      if (c.rot > 0) {
        c.rot--;
        if (c.rot === 0 && c.shield <= 0 && c.stone <= 0) {
          s.board[i] = null;
          note(s, '蚀骨发作：移除 ' + coord(i));
        }
      }
    }

    for (var k in s.preloads) {
      var pre = s.preloads[k];
      if (pre.due <= s.turn) {
        delete s.preloads[k];
        if (!s.board[k] && !sealed(+k, s)) {
          s.board[+k] = mkCell(++s.seq, pre.owner, pre.spirit);
          note(s, '定式落下：' + coord(+k) + ' ' + SPIRIT_MAP[pre.spirit].name);
        } else {
          s.players[pre.owner].pool[pre.spirit] = (s.players[pre.owner].pool[pre.spirit] || 0) + 1;
        }
      }
    }

    checkEnd(s);
    if (s.over) return;

    s.turn++;
    s.cur = 1 - s.cur;
    s.acted = null;
    s.extraDrop = false;
    s.costDiscount = 0;
    s.freeMove = null;
    s.bridges = s.bridges.filter(function (b) { return b.turn >= s.turn; });

    tick(s);
    if (s.turn > 1) gainMana(s, s.cur, 2);
    note(s, name(s.cur) + ' 回合开始，灵力 ' + s.players[s.cur].mana);
  }

  function tick(s) {
    for (var k in s.seals) if (s.seals[k].life > 0) s.seals[k].life--;
    for (var q in s.marks) if (s.marks[q].life > 0) s.marks[q].life--;
    for (var r in s.immune) s.immune[r]--;
    for (var i = 0; i < s.board.length; i++) {
      var c = s.board[i];
      if (!c) continue;
      ['shield', 'muted', 'camo', 'ghost', 'stone', 'noPush', 'tax', 'rotImmune'].forEach(function (f) {
        if (c[f] > 0) c[f]--;
      });
    }

  }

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

  window.Engine = {
    N: N, ix: ix, px: px, py: py, coord: coord, name: name,
    newGame: newGame, clone: clone,
    canPlace: canPlace, place: place,
    targetList: targetList, skillStatus: skillStatus, skillCells: skillCells, skillCost: skillCost,
    useSkill: useSkill, endTurn: endTurn, settle: settle,
    bestLine: bestLine, tally: tally, totalLeft: totalLeft, poolLeft: poolLeft,
    sealed: sealed, marked: marked, freeMove: freeMove, checkEnd: checkEnd,
    neighbors: neighbors, sameLine: sameLine, cellsBetween: cellsBetween,
    emptyCell: emptyCell, owners: ownerAt, inLongestLine: inLongestLine, note: note,
    lockedCell: lockedCell
  };
})();
