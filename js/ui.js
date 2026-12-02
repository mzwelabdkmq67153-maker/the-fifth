/* 第五子 · 界面层（canvas 棋盘 + 触屏交互） */
(function () {
  'use strict';
  var E = window.Engine;
  window.AI.init(E);

  var $ = function (id) { return document.getElementById(id); };
  var cv = $('board'), ctx = cv.getContext('2d');
  var N = 15;

  var G = {
    state: null,
    mode: 'ai',
    picks: [],
    human: 0,
    ai: 1,
    aim: null,        // {spirit, chosen, step}
    selSpirit: null,  // 待落子棋灵
    moveAim: false,
    busy: false,
    pad: 0,
    step: 0,
    size: 0,
    hover: -1,
    flash: 0,
    toastTill: 0
  };

  var COLORS = {
    dark: { fill: '#2c333a', edge: '#89aabb', text: '#dbeaf2' },
    light: { fill: '#efe3c8', edge: '#a9855a', text: '#3b2d18' }
  };

  /* ---------------- 构筑界面 ---------------- */

  function buildPicker() {
    var wrap = $('picker');
    wrap.innerHTML = '';
    window.SPIRITS.forEach(function (sp) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      b.dataset.id = sp.id;
      b.innerHTML =
        '<div class="card__top"><span class="card__glyph" style="color:' + sp.color + '">' + sp.glyph + '</span>' +
        '<span class="card__name">' + sp.name + '</span><span class="card__role">' + sp.role + '</span></div>' +
        '<p class="card__text"><b>' + sp.active + '</b>（' + sp.cost + '）· ' + sp.activeText + '</p>' +
        '<p class="card__text">被动 <b>' + sp.passive + '</b>：' + sp.passiveText + '</p>';
      b.addEventListener('click', function () { togglePick(sp.id, b); });
      wrap.appendChild(b);
    });
  }

  function togglePick(id, el) {
    var k = G.picks.indexOf(id);
    if (k >= 0) {
      G.picks.splice(k, 1);
      el.classList.remove('is-on');
    } else {
      if (G.picks.length >= 5) { toast('最多携带 5 种棋灵'); return; }
      G.picks.push(id);
      el.classList.add('is-on');
    }
    $('pickCount').textContent = G.picks.length + ' / 5';
    $('startBtn').disabled = G.picks.length !== 5;
  }

  function toast(msg) {
    G.toastMsg = msg;
    G.toastTill = Date.now() + 2500;
    $('hint').textContent = msg;
  }

  /* ---------------- 开局 ---------------- */

  function startGame() {
    var humanSpirits = G.picks.slice();
    var foeSpirits;
    if (G.mode === 'local') {
      foeSpirits = humanSpirits.slice();
    } else if ($('foeRandom').checked) {
      foeSpirits = shuffleAll().slice(0, 5);
    } else {
      var rest = window.SPIRITS.map(function (s) { return s.id; })
        .filter(function (id) { return humanSpirits.indexOf(id) < 0; });
      foeSpirits = humanSpirits.slice(0, 3).concat(rest.slice(0, 2));
    }

    var first = Math.random() < 0.5 ? 0 : 1;
    G.state = E.newGame({ p0: humanSpirits, p1: foeSpirits, first: first });
    G.selSpirit = null;
    G.aim = null;
    G.moveAim = false;
    G.busy = false;
    G.flash = Date.now();

    $('setup').classList.add('hidden');
    $('over').classList.add('hidden');
    layout();
    render();
    pump();
  }

  function shuffleAll() {
    var arr = window.SPIRITS.map(function (s) { return s.id; });
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ---------------- 绘制 ---------------- */

  function layout() {
    var stage = $('stage');
    var w = stage.clientWidth - 16;
    var h = stage.clientHeight - 16;
    var size = Math.max(220, Math.min(w, h));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.style.width = size + 'px';
    cv.style.height = size + 'px';
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    G.size = size;
    G.pad = size * 0.052;
    G.step = (size - G.pad * 2) / (N - 1);
    draw();
  }

  function gx(i) { return E.px(i); }
  function gy(i) { return E.py(i); }
  function sx(i) { return G.pad + gx(i) * G.step; }
  function sy(i) { return G.pad + gy(i) * G.step; }

  function draw() {
    if (!G.state) return;
    var s = G.state, size = G.size, pad = G.pad, step = G.step;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    var bg = ctx.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0, '#1d1710');
    bg.addColorStop(0.45, '#241c13');
    bg.addColorStop(1, '#161210');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // 纹底
    ctx.strokeStyle = 'rgba(200,164,92,0.05)';
    ctx.lineWidth = 1;
    for (var k = 0; k < 26; k++) {
      var y0 = (k * 41) % size;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(size * 0.3, y0 + 14, size * 0.7, y0 - 10, size, y0 + 4);
      ctx.stroke();
    }

    // 网格
    ctx.strokeStyle = 'rgba(200,164,92,0.30)';
    ctx.lineWidth = 1;
    for (var i = 0; i < N; i++) {
      var p = pad + i * step;
      ctx.beginPath(); ctx.moveTo(pad, p); ctx.lineTo(size - pad, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, pad); ctx.lineTo(p, size - pad); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(200,164,92,0.55)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad - 1, pad - 1, size - pad * 2 + 2, size - pad * 2 + 2);

    // 星位
    var stars = [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]];
    ctx.fillStyle = 'rgba(200,164,92,0.55)';
    stars.forEach(function (t) {
      ctx.beginPath();
      ctx.arc(pad + t[0] * step, pad + t[1] * step, Math.max(1.6, step * 0.09), 0, Math.PI * 2);
      ctx.fill();
    });

    // 桥
    s.bridges.forEach(function (b) {
      if (b.turn !== s.turn) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(227,201,143,0.75)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx(b.a), sy(b.a));
      ctx.lineTo(sx(b.b), sy(b.b));
      ctx.stroke();
      ctx.restore();
    });

    // 封印
    Object.keys(s.seals).forEach(function (key) {
      var idx = +key, v = s.seals[key];
      if (!v || v.life <= 0) return;
      var x = sx(idx), y = sy(idx), r = step * 0.36;
      ctx.save();
      ctx.strokeStyle = 'rgba(200,96,74,0.85)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.55); ctx.lineTo(x + r * 0.55, y + r * 0.55);
      ctx.moveTo(x + r * 0.55, y - r * 0.55); ctx.lineTo(x - r * 0.55, y + r * 0.55);
      ctx.stroke();
      ctx.restore();
    });

    // 定式预置
    Object.keys(s.preloads).forEach(function (key) {
      var idx = +key, pre = s.preloads[key];
      var x = sx(idx), y = sy(idx), r = step * 0.42;
      ctx.save();
      ctx.strokeStyle = 'rgba(200,164,92,0.55)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(200,164,92,0.5)';
      ctx.font = (step * 0.42) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(window.SPIRIT_MAP[pre.spirit].glyph, x, y + 0.5);
      ctx.restore();
    });

    // 棋子
    for (var c = 0; c < s.board.length; c++) {
      var cell = s.board[c];
      if (!cell) continue;
      drawStone(c, cell, c === G.lastCell);
    }

    // 目标高亮
    if (G.aim) {
      var tg = E.targetList(s, G.aim.spirit, G.aim.chosen.length, G.aim.chosen);
      var pulse = 0.45 + 0.35 * Math.sin((Date.now() - G.flash) / 380);
      ctx.save();
      tg.forEach(function (t) {
        var x = sx(t), y = sy(t), r = step * 0.42;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(227,201,143,' + (0.16 * pulse + 0.1) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(227,201,143,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      ctx.restore();
    } else if (G.moveAim) {
      E.neighbors(G.state.freeMove.from).forEach(function (t) {
        if (!E.canPlace(s, t)) return;
        ctx.strokeStyle = 'rgba(143,182,201,0.7)';
        ctx.beginPath(); ctx.arc(sx(t), sy(t), step * 0.4, 0, Math.PI * 2); ctx.stroke();
      });
    } else if (!s.over) {
      // 可落点提示
      ctx.fillStyle = 'rgba(236,226,207,0.14)';
      for (var q = 0; q < s.board.length; q++) {
        if (!E.canPlace(s, q)) continue;
        ctx.beginPath();
        ctx.arc(sx(q), sy(q), Math.max(1.2, step * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawStone(i, cell, isLast) {
    var x = sx(i), y = sy(i), r = G.step * 0.43;
    var skin = cell.owner === 0 ? COLORS.dark : COLORS.light;
    var sp = window.SPIRIT_MAP[cell.spirit] || { glyph: '?' };

    ctx.save();
    if (cell.shadow) {
      ctx.strokeStyle = 'rgba(176,122,192,0.7)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(176,122,192,0.24)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    var grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r);
    grad.addColorStop(0, skin.fill);
    grad.addColorStop(1, shade(skin.fill, cell.owner === 0 ? -18 : -26));
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = skin.edge;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();

    // 蚀骨
    if (cell.rot > 0) {
      ctx.strokeStyle = 'rgba(200,96,74,0.9)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, -0.9, 0.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,96,74,0.95)';
      ctx.beginPath();
      ctx.arc(x + r * 0.55, y - r * 0.55, Math.max(1.4, G.step * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }

    // 护盾
    if (cell.shield > 0) {
      ctx.strokeStyle = 'rgba(200,164,92,0.85)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(x, y, r + 2.2, 0, Math.PI * 2); ctx.stroke();
    }
    // 伪装
    if (cell.camo > 0) {
      ctx.strokeStyle = 'rgba(176,122,192,0.6)';
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r + 3.6, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // 字
    ctx.fillStyle = skin.text;
    ctx.font = '600 ' + (G.step * 0.46) + 'px Georgia, "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sp.glyph, x, y + G.step * 0.01);

    // 已发动技能
    if (cell.used) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 最后一手
    if (isLast) {
      ctx.strokeStyle = 'rgba(227,201,143,0.95)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - r - 3, y - r - 3, (r + 3) * 2, (r + 3) * 2);
    }
    ctx.restore();
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.max(0, Math.min(255, (n >> 16) + amt));
    var g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    var b = Math.max(0, Math.min(255, (n & 255) + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* ---------------- 交互 ---------------- */

  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (!G.state || G.state.over || G.busy) return;
    if (G.state.cur !== G.human && G.mode === 'ai') return;
    var rect = cv.getBoundingClientRect();
    var x = e.clientX - rect.left, y = e.clientY - rect.top;
    var c = Math.round((x - G.pad) / G.step);
    var r = Math.round((y - G.pad) / G.step);
    if (c < 0 || c > 14 || r < 0 || r > 14) return;
    var i = r * N + c;
    tapCell(i);
  });

  function tapCell(i) {
    var s = G.state;

    if (G.moveAim) {
      var res0 = E.freeMove(s, i);
      if (res0.ok) { G.moveAim = false; G.lastCell = i; afterAction(); }
      else toast(res0.msg);
      return;
    }

    if (G.aim) {
      var allowed = E.targetList(s, G.aim.spirit, G.aim.chosen.length, G.aim.chosen);
      if (allowed.indexOf(i) < 0) { toast('这一步不能选这里'); return; }
      G.aim.chosen.push(i);
      var need = pairSkill(G.aim.spirit) ? 2 : 1;
      if (G.aim.chosen.length < need) { render(); return; }
      var res = E.useSkill(s, G.aim.spirit, G.aim.chosen);
      G.aim = null;
      if (!res.ok) toast(res.msg); else G.flash = Date.now();
      afterAction();
      return;
    }

    if (s.phase === 'skill' && !s.extraDrop) {
      toast('本回合已落子，点下方棋灵发动技能，或结束回合');
      return;
    }

    if (!G.selSpirit) { toast('先在下方选一枚棋灵，再点棋盘落子'); return; }

    var r2 = E.place(s, i, G.selSpirit);
    if (!r2.ok) { toast(r2.msg); return; }
    G.lastCell = i;
    G.selSpirit = null;
    G.flash = Date.now();
    afterAction();
  }

  function pairSkill(spirit) {
    return ['lishi', 'shushi', 'lvren', 'gongshou'].indexOf(spirit) >= 0;
  }

  function afterAction() {
    var s = G.state;
    if (s.over) { showOver(); render(); return; }
    render();
    pump();
  }

  function onSlot(spirit) {
    var s = G.state;
    if (!s || s.over || G.busy) return;
    if (s.cur !== G.human && G.mode === 'ai') return;

    if (s.phase === 'skill' && !s.extraDrop) {
      var st = E.skillStatus(s, spirit);
      if (st.cells === 0) { toast('场上没有这枚棋灵的子'); return; }
      if (st.locked) { toast('本回合不能发动技能'); return; }
      if (s.players[s.cur].mana < st.cost) { toast('灵力不足，需 ' + st.cost); return; }
      G.aim = { spirit: spirit, chosen: [] };
      G.selSpirit = null;
      render();
      return;
    }

    if (E.poolLeft(s, s.cur, spirit) <= 0) { toast('该棋灵的子已用完'); return; }
    G.selSpirit = spirit;
    G.aim = null;
    render();
  }

  $('endBtn').addEventListener('click', function () {
    var s = G.state;
    if (!s || s.over || G.busy) return;
    if (s.cur !== G.human && G.mode === 'ai') return;
    var res = E.endTurn(s);
    if (!res.ok) { toast(res.msg); return; }
    G.aim = null; G.selSpirit = null; G.moveAim = false;
    afterAction();
  });

  $('moveBtn').addEventListener('click', function () {
    if (!G.state || !G.state.freeMove) return;
    G.moveAim = !G.moveAim;
    G.aim = null;
    render();
  });

  /* ---------------- AI 回合 ---------------- */

  function pump() {
    var s = G.state;
    if (!s || s.over) return;
    if (G.mode !== 'ai' || s.cur !== G.ai) return;
    G.busy = true;
    render();
    setTimeout(function () { aiPlace(); }, 380);
  }

  function aiPlace() {
    var s = G.state;
    if (!s || s.over || s.cur !== G.ai) { G.busy = false; render(); return; }
    if (s.phase === 'place' && E.totalLeft(s, s.cur) > 0) {
      var pick = window.AI.choose(s);
      if (pick.place != null && pick.spirit) {
        E.place(s, pick.place, pick.spirit);
        G.lastCell = pick.place;
      }
    }
    render();
    setTimeout(aiSkill, 360);
  }

  function aiSkill() {
    var s = G.state;
    if (!s || s.over) { G.busy = false; render(); return; }
    var sk = window.AI.maybeSkill(s, s.cur);
    if (sk) {
      var r = E.useSkill(s, sk.spirit, sk.chosen);
      if (!r.ok) console.warn('AI skill failed', r.msg);
    }
    render();
    setTimeout(aiEnd, 320);
  }

  function aiEnd() {
    var s = G.state;
    if (!s || s.over) { G.busy = false; render(); return; }
    E.endTurn(s);
    G.busy = false;
    if (s.over) { showOver(); }
    render();
    pump();
  }

  /* ---------------- 渲染 ---------------- */

  function render() {
    var s = G.state;
    if (!s) return;
    draw();
    renderBars();
    renderSlots();
    renderButtons();
  }

  function renderBars() {
    var s = G.state;
    var me = G.human, foe = 1 - me;
    if (G.mode === 'local') foe = 1 - s.cur;

    $('foeName').textContent = (G.mode === 'ai' ? 'AI · ' : '') + (foe === 0 ? '素方' : '墨方');
    $('foeSub').textContent = '子 ' + E.totalLeft(s, foe) + ' · 灵 ' + s.players[foe].mana;

    var foeSkills = s.players[foe].spirits.map(function (id) {
      var sp = window.SPIRIT_MAP[id];
      var live = E.skillCells(s, foe, id).length;
      return '<span style="color:' + sp.color + ';opacity:' + (live ? 1 : 0.35) + '">' + sp.glyph + '</span>';
    }).join('');
    $('foeSkills').innerHTML = foeSkills;

    var cur = s.cur;
    var who = cur === me ? '你' : (G.mode === 'ai' ? 'AI' : (cur === 0 ? '素方' : '墨方'));
    var phaseTxt = s.over ? '对局结束' : (cur === me || G.mode === 'local' ? '' : '（等待）');
    $('turnLabel').textContent = who + ' · 第 ' + Math.floor(s.turn / 2 + 1) + ' 手' + phaseTxt;
    $('manaLabel').textContent = '灵力 ' + s.players[cur].mana;
  }

  function renderSlots() {
    var s = G.state, row = $('slotRow'), cur = s.cur;
    row.innerHTML = '';
    s.players[cur].spirits.forEach(function (id) {
      var sp = window.SPIRIT_MAP[id];
      var left = E.poolLeft(s, cur, id);
      var st = E.skillStatus(s, id);
      var b = document.createElement('div');
      b.className = 'slot';
      if (G.selSpirit === id) b.classList.add('is-aim');
      if (G.aim && G.aim.spirit === id) b.classList.add('is-aim');
      if (left === 0 && st.cells === 0) b.classList.add('is-dead');
      b.innerHTML =
        '<div class="slot__glyph" style="color:' + sp.color + '">' + sp.glyph + '</div>' +
        '<div class="slot__name">' + sp.name + '</div>' +
        '<div class="slot__meta">' + left + ' 枚 · ' + sp.cost + ' 灵</div>';
      b.addEventListener('click', function () { onSlot(id); });
      row.appendChild(b);
    });
  }

  function renderButtons() {
    var s = G.state;
    var canAct = !s.over && !G.busy && (G.mode !== 'ai' || s.cur === G.human);
    $('endBtn').disabled = !canAct;
    $('moveBtn').hidden = !(canAct && s.freeMove);
    $('moveBtn').classList.toggle('is-on', G.moveAim);

    if (!(G.toastTill && Date.now() < G.toastTill)) {
      var msg;
      if (G.aim) {
        var sp = window.SPIRIT_MAP[G.aim.spirit];
        msg = '选择目标：' + sp.active + (pairSkill(G.aim.spirit) ? '（第 ' + (G.aim.chosen.length + 1) + '/2 步）' : '');
      } else if (G.moveAim) {
        msg = '选择相邻空格移动旅人';
      } else if (G.selSpirit) {
        msg = '已选 ' + window.SPIRIT_MAP[G.selSpirit].name + '，点击棋盘落子';
      } else if (s.phase === 'skill') {
        msg = '点下方棋灵发动技能（每回合最多一次），或结束回合';
      } else {
        msg = '点下方棋灵，再点棋盘落子';
      }
      $('hint').textContent = msg;
    }
    var banner = $('banner');
    banner.classList.toggle('hidden', !(G.busy && G.mode === 'ai'));
    if (G.busy && G.mode === 'ai') banner.textContent = '对手落子中';
  }

  /* ---------------- 结算页 ---------------- */

  function showOver() {
    var s = G.state, r = s.result;
    if (!r) return;
    var me = G.human;
    var win = r.winner;
    var won = win === me;

    $('overType').textContent = r.type === 'five' ? '五连成立' : '子库耗尽 · 僵局判定';
    $('overTitle').textContent = (won ? '你胜' : '你败') + ' · ' + (win === 0 ? '素方' : '墨方');
    if (r.type === 'draw' && r.tally) {
      var t = r.tally;
      $('overDetail').textContent =
        '最长连线 ' + Math.floor(t[0] / 100000) + ' : ' + Math.floor(t[1] / 100000) +
        ' · 中心控制 ' + (Math.floor(t[0] / 1000) % 100) + ' : ' + (Math.floor(t[1] / 1000) % 100) +
        ' · 剩余技能 ' + (t[0] % 1000) + ' : ' + (t[1] % 1000);
    } else {
      $('overDetail').textContent = '第 ' + s.turn + ' 手落定，棋盘上五枚连成一线。';
    }

    var logs = s.log.slice(-12).map(function (l) {
      return '<span>' + l.turn + '</span> · ' + l.msg;
    }).join('<br>');
    $('overLog').innerHTML = logs;
    $('over').classList.remove('hidden');
  }

  /* ---------------- 绑定 ---------------- */

  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', function () {
    $('over').classList.add('hidden');
    startGame();
  });
  $('backBtn').addEventListener('click', function () {
    $('over').classList.add('hidden');
    $('setup').classList.remove('hidden');
    G.state = null;
  });

  Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (c) {
    c.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (x) { x.classList.remove('is-on'); });
      c.classList.add('is-on');
      G.mode = c.dataset.mode;
    });
  });

  window.addEventListener('resize', function () { layout(); });
  if (window.ResizeObserver) {
    new ResizeObserver(function () { layout(); }).observe($('stage'));
  }

  buildPicker();
  layout();

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { G.aim = null; G.moveAim = false; render(); }
  });

  // 供调试
  window.Fifth = G;
})();
