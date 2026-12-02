/* 第五子 · 简单 AI
 * 先看能不能赢，再看要不要断对方的四连，最后按连线增量落子。
 * 技能：对方四连优先断链；自己或对方成形时用一次增益，灵力快满时也不憋着。
 */
(function () {
  'use strict';
  var E = null;

  function init(engine) { E = engine; }

  function choose(state) {
    var p = state.cur;
    var bestMove = null;

    for (var i = 0; i < state.board.length; i++) {
      if (!E.canPlace(state, i)) continue;
      var score = rate(state, i, p);
      if (!bestMove || score > bestMove.score) bestMove = { i: i, score: score };
    }

    return {
      place: bestMove ? bestMove.i : null,
      spirit: bestSpirit(state, p, bestMove ? bestMove.i : null)
    };
  }

  function rate(state, i, p) {
    var cell = { owner: p, spirit: 'x', shadow: false, pending: false, shield: 0, muted: 0, camo: 0, rot: 0, tax: 0, used: false };
    var prev = state.board[i];
    state.board[i] = cell;

    var own = E.bestLine(state, p).len;
    var block = E.bestLine(state, 1 - p).len;

    state.board[i] = prev;

    var x = E.px(i), y = E.py(i);
    var center = 7 - Math.max(Math.abs(x - 7), Math.abs(y - 7));

    var adj = 0;
    E.neighbors(i).forEach(function (j) {
      var c = state.board[j];
      if (c && c.owner === p) adj += 1.5;
      else if (c && c.owner !== p) adj += 0.5;
    });

    var score = own * own * 26 + adj * 9 + center * 5;
    if (own >= 5) score += 1e6;
    if (own === 4) score += 900;
    if (block >= 5) score += 2e5;
    else if (block === 4) score += 420;
    else if (block === 3) score += 90;
    return score;
  }

  function poolOf(state, p) {
    return state.players[p].spirits.filter(function (sp) {
      return (state.players[p].pool[sp] || 0) > 0;
    });
  }

  function bestSpirit(state, p, at) {
    var pool = poolOf(state, p);
    if (at == null) return pool[0] || null;
    // 优先用落子带被动收益的棋灵
    var pref = ['shushi', 'shuangzi', 'shuling', 'lishi', 'shoujiang', 'qishi', 'lvren', 'gongshou', 'huashi', 'cike', 'dushi', 'xianzhi'];
    for (var k = 0; k < pref.length; k++) if (pool.indexOf(pref[k]) >= 0) return pref[k];
    return pool[0] || null;
  }

  function maybeSkill(state, p) {
    if (state.usedSkill) return null;
    if (state.turn === 0 && p === state.first) return null;

    var foe = 1 - p;
    var foeLine = E.bestLine(state, foe);

    if (foeLine.len >= 4) {
      var cut = cutBest(state, p, foe);
      if (cut) return cut;
    }

    var mana = state.players[p].mana;
    var ownLine = E.bestLine(state, p);

    if (mana >= 5 && (ownLine.len >= 2 || foeLine.len >= 2) && Math.random() < 0.8) {
      var buff = tryBuff(state, p, ownLine, foeLine);
      if (buff) return buff;
    }
    if (mana >= 9 && Math.random() < 0.75) {
      var spend = tryBuff(state, p, ownLine, foeLine);
      if (spend) return spend;
    }
    if (mana >= 4 && Math.random() < 0.55) {
      return anySkill(state, p);
    }
    return null;
  }

  /* 兜底：挑一个耗灵够、目标合法的技能 */
  function anySkill(state, p) {
    var order = ['xianzhi', 'shushi', 'lvren', 'dushi', 'shoujiang', 'lishi', 'gongshou', 'shuling', 'cike'];
    for (var k = 0; k < order.length; k++) {
      var sp = order[k];
      if (state.players[p].spirits.indexOf(sp) < 0) continue;
      var st = E.skillStatus(state, sp);
      if (!st.usable || state.players[p].mana < st.cost) continue;
      var tg = E.targetList(state, sp, 0, []);
      if (!tg.length) continue;
      if (sp === 'gongshou') {
        var pair = E.targetList(state, sp, 1, [tg[0]]);
        if (!pair.length) continue;
        return { spirit: sp, chosen: [tg[0], pair[0]] };
      }
      if (['lishi', 'shushi', 'lvren'].indexOf(sp) >= 0) {
        for (var i = 0; i < tg.length; i++) {
          var second = E.targetList(state, sp, 1, [tg[i]]);
          if (second.length) return { spirit: sp, chosen: [tg[i], second[0]] };
        }
        continue;
      }
      return { spirit: sp, chosen: [tg[0]] };
    }
    return null;
  }

  function cutBest(state, p, foe) {
    var st = E.skillStatus(state, 'cike');
    if (!st.usable) return null;
    var best = null;
    for (var i = 0; i < state.board.length; i++) {
      var c = state.board[i];
      if (!c || c.owner === p || c.shield > 0 || c.camo > 0) continue;
      if (!E.inLongestLine(state, foe, i)) continue;
      var clone = E.clone(state);
      clone.board[i] = null;
      var len = E.bestLine(clone, foe).len;
      if (!best || len < best.len) best = { i: i, len: len };
    }
    if (!best || best.len >= E.bestLine(state, foe).len) return null;
    return { spirit: 'cike', chosen: [best.i] };
  }

  /* 用一次增益技能：优先打断对方最长线，其次封住它的延长点，再其次桥接自己 */
  function tryBuff(state, p, ownLine, foeLine) {
    var foe = 1 - p;

    if (foeLine.len >= 2) {
      var st = E.skillStatus(state, 'dushi');
      if (st.usable) {
        for (var k = 0; k < foeLine.cells.length; k++) {
          var t = foeLine.cells[k];
          var tg = E.targetList(state, 'dushi', 0, []);
          if (tg.indexOf(t) >= 0) return { spirit: 'dushi', chosen: [t] };
        }
      }
    }

    if (foeLine.len >= 3) {
      var sg = E.skillStatus(state, 'shoujiang');
      if (sg.usable) {
        var stop = extendGaps(state, foeLine.cells);
        for (var q = 0; q < stop.length; q++) {
          if (state.immune[stop[q]] > 0) continue;
          if (E.canPlace(state, stop[q]) && !state.preloads[stop[q]]) return { spirit: 'shoujiang', chosen: [stop[q]] };
        }
      }
    }

    if (ownLine.len >= 3) {
      var br = E.skillStatus(state, 'gongshou');
      if (br.usable) {
        var pair = bridgePair(state, p, ownLine.cells);
        if (pair) return { spirit: 'gongshou', chosen: pair };
      }
    }
    return null;
  }

  function extendGaps(state, cells) {
    var out = [];
    if (cells.length < 2) return out;
    var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    var a = cells[0], b = cells[cells.length - 1];
    var dx = Math.sign(E.px(b) - E.px(a)), dy = Math.sign(E.py(b) - E.py(a));
    if (!dx && !dy) return out;
    for (var s = 1; s <= 2; s++) {
      var x1 = E.px(b) + dx * s, y1 = E.py(b) + dy * s;
      if (x1 >= 0 && x1 < 15 && y1 >= 0 && y1 < 15) out.push(y1 * 15 + x1);
      var x2 = E.px(a) - dx * s, y2 = E.py(a) - dy * s;
      if (x2 >= 0 && x2 < 15 && y2 >= 0 && y2 < 15) out.push(y2 * 15 + x2);
    }
    return out;
  }

  function bridgePair(state, p, cells) {
    for (var i = 0; i < cells.length; i++) {
      for (var j = i + 1; j < cells.length; j++) {
        var a = cells[i], b = cells[j];
        if (!E.sameLine(a, b)) continue;
        if (Math.abs(E.px(a) - E.px(b)) + Math.abs(E.py(a) - E.py(b)) < 2) continue;
        if (!E.cellsBetween(a, b).every(E.emptyCell(state))) continue;
        var tg = E.targetList(state, 'gongshou', 1, [a]);
        if (tg.indexOf(b) >= 0) return [a, b];
      }
    }
    return null;
  }

  window.AI = { init: init, choose: choose, maybeSkill: maybeSkill };
})();
