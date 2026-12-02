/* 第五子 · AI v0.2
 * 每回合在"落子"和"攻击"里二选一：能赢就落，对方要成线就断，其余按局势取舍。
 */
(function () {
  'use strict';
  var E = null;
  function init(engine) { E = engine; }

  function decide(state) {
    var p = state.cur;
    var canAttack = !(state.turn === 0 && p === state.first);

    var win = findWin(state, p);
    if (win != null) return { type: 'place', place: win, spirit: bestSpirit(state, p) };

    if (canAttack) {
      var cut = cutBest(state, p);
      if (cut) return { type: 'attack', skill: cut };
    }

    var mana = state.players[p].mana;
    if (canAttack && mana >= 4 && Math.random() < 0.45) {
      var atk = pickAttack(state, p);
      if (atk) return { type: 'attack', skill: atk };
    }

    var place = bestPlace(state, p), sp = bestSpirit(state, p);
    if (place != null && sp) return { type: 'place', place: place, spirit: sp };

    // 子库已空：只能攻击，否则这回合无事可做
    if (canAttack) {
      var any = pickAttack(state, p);
      if (any) return { type: 'attack', skill: any };
    }
    return { type: 'skip' };
  }

  function findWin(state, p) {
    for (var i = 0; i < state.board.length; i++) {
      if (!E.canPlace(state, i)) continue;
      if (nearCount(state, i, p) < 3) continue;
      var prev = state.board[i];
      state.board[i] = { owner: p, spirit: 'x', shadow: false, pending: false, shield: 0, muted: 0, camo: 0, ghost: 0, stone: 0, noPush: 0, rot: 0, tax: 0, rotImmune: 0, used: false };
      var len = E.bestLine(state, p).len;
      state.board[i] = prev;
      if (len >= 5) return i;
    }
    return null;
  }

  function nearCount(state, i, p) {
    var x0 = E.px(i), y0 = E.py(i), c = 0;
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        var x = x0 + dx, y = y0 + dy;
        if (x < 0 || x > 14 || y < 0 || y > 14) continue;
        var q = state.board[y * 15 + x];
        if (q && q.owner === p) c++;
      }
    }
    return c;
  }

  function bestPlace(state, p) {
    var best = null;
    for (var i = 0; i < state.board.length; i++) {
      if (!E.canPlace(state, i)) continue;
      var score = rate(state, i, p);
      if (!best || score > best.score) best = { i: i, score: score };
    }
    return best ? best.i : null;
  }

  function rate(state, i, p) {
    var prev = state.board[i];
    state.board[i] = { owner: p, spirit: 'x', shadow: false, pending: false, shield: 0, muted: 0, camo: 0, ghost: 0, stone: 0, noPush: 0, rot: 0, tax: 0, rotImmune: 0, used: false };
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

  function bestSpirit(state, p) {
    var pool = poolOf(state, p);
    var pref = ['shushi', 'shuangzi', 'shuling', 'huanxing', 'lishi', 'tiewei', 'gongshou', 'zhujian', 'qishi', 'lvren', 'huashi', 'cike', 'dushi', 'lieshou', 'yishi', 'shixiang', 'yingxing', 'jingling', 'xianzhi'];
    for (var k = 0; k < pref.length; k++) if (pool.indexOf(pref[k]) >= 0) return pref[k];
    return pool[0] || null;
  }

  /* 断链：只打对方最长线，且移除后要真的变短 */
  function cutBest(state, p) {
    var foe = 1 - p;
    if (E.bestLine(state, foe).len < 4) return null;
    var st = E.skillStatus(state, 'cike');
    if (!st.usable) return null;

    var best = null;
    for (var i = 0; i < state.board.length; i++) {
      var c = state.board[i];
      if (!c || c.owner === p || E.lockedCell(c)) continue;
      if (!E.inLongestLine(state, foe, i)) continue;
      var copy = E.clone(state);
      copy.board[i] = null;
      var len = E.bestLine(copy, foe).len;
      if (!best || len < best.len) best = { i: i, len: len };
    }
    if (!best || best.len >= E.bestLine(state, foe).len) return null;
    return { spirit: 'cike', chosen: [best.i] };
  }

  function needsTwo(spirit) {
    return ['lishi', 'shushi', 'gongshou', 'lvren', 'huanxing', 'jingling'].indexOf(spirit) >= 0;
  }

  function pickAttack(state, p) {
    var order = ['dushi', 'shoujiang', 'gongshou', 'lieshou', 'huanxing', 'jingling', 'lishi', 'shixiang', 'tiewei', 'shuling', 'lvren', 'yishi', 'yingxing', 'shushi', 'zhujian'];
    for (var k = 0; k < order.length; k++) {
      var sp = order[k];
      if (state.players[p].spirits.indexOf(sp) < 0) continue;
      var st = E.skillStatus(state, sp);
      if (!st.usable) continue;
      var chosen = buildChosen(state, sp);
      if (!chosen) continue;
      return { spirit: sp, chosen: chosen };
    }
    return null;
  }

  function buildChosen(state, spirit) {
    var t = SPIRIT_MAP[spirit].target;
    var tg = E.targetList(state, spirit, 0, []);
    if (!tg.length) return null;
    if (t === 'none') return [];
    if (!needsTwo(spirit)) return [tg[0]];

    for (var k = 0; k < tg.length; k++) {
      var second = E.targetList(state, spirit, 1, [tg[k]]);
      if (second.length) return [tg[k], second[0]];
    }
    return null;
  }

  window.AI = { init: init, decide: decide, bestPlace: bestPlace, bestSpirit: bestSpirit };
})();
