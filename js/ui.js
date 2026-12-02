/* 第五子 · 界面 v0.2
 * 行动栏二选一 + 攻击指导面板 + 技能特效层
 */
(function () {
  'use strict';

  var G = {
    state: null,
    mode: 'idle',      // idle | place | attack | move
    sel: null,         // 落子选中的棋灵
    skill: null,       // 攻击选中的棋灵
    aim: [],           // 已选目标
    last: -1,
    busy: false,
    vsAI: true,
    pick: [],
    dpr: 1,
    size: 0,
    pad: 0,
    step: 0,
    toastTill: 0,
    tip: ''
  };

  var canvas, ctx, stage;
  var el = {};

  function art(id) { return 'assets/spirits/' + id + '.webp'; }

  /* ---------- 特效 ---------- */
  var FX = { parts: [], rings: [], beams: [], on: false, last: 0 };

  function fxRing(i, color) {
    FX.rings.push({ i: i, r: 0.18, life: 1, color: color });
    kick();
  }
  function fxBeam(a, b, color) {
    FX.beams.push({ a: a, b: b, life: 1, color: color });
    kick();
  }
  function fxSpark(i, color, n) {
    var cx = sx(Engine.px(i)), cy = sy(Engine.py(i));
    for (var k = 0; k < (n || 18); k++) {
      var ang = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 2.2;
      FX.parts.push({
        x: cx, y: cy, vx: Math.cos(ang) * sp * G.step * 0.16, vy: Math.sin(ang) * sp * G.step * 0.16,
        life: 1, size: G.step * (0.06 + Math.random() * 0.1), color: color
      });
    }
    kick();
  }
  function fxMist(i, color) {
    var cx = sx(Engine.px(i)), cy = sy(Engine.py(i));
    for (var k = 0; k < 22; k++) {
      FX.parts.push({
        x: cx + (Math.random() - 0.5) * G.step, y: cy + (Math.random() - 0.5) * G.step,
        vx: (Math.random() - 0.5) * G.step * 0.05, vy: -G.step * (0.05 + Math.random() * 0.12),
        life: 1, size: G.step * (0.08 + Math.random() * 0.14), color: color
      });
    }
    kick();
  }
  function fxShatter(i, color) {
    fxSpark(i, color, 26);
    FX.rings.push({ i: i, r: 0.1, life: 1, color: color, thin: true });
    kick();
  }
  function kick() { if (!FX.on) { FX.on = true; FX.last = 0; requestAnimationFrame(loop); } }
  function anyFx() { return FX.parts.length || FX.rings.length || FX.beams.length; }
  function loop(ts) {
    if (!FX.on) return;
    var dt = FX.last ? Math.min(40, ts - FX.last) : 16;
    FX.last = ts;
    draw();
    step(dt);
    if (anyFx()) requestAnimationFrame(loop);
    else { FX.on = false; draw(); }
  }
  function step(dt) {
    var k = dt / 900;
    for (var i = FX.rings.length - 1; i >= 0; i--) {
      FX.rings[i].r += k * 1.5;
      FX.rings[i].life -= k * 1.4;
      if (FX.rings[i].life <= 0) FX.rings.splice(i, 1);
    }
    for (var b = FX.beams.length - 1; b >= 0; b--) {
      FX.beams[b].life -= k * 1.6;
      if (FX.beams[b].life <= 0) FX.beams.splice(b, 1);
    }
    for (var p = FX.parts.length - 1; p >= 0; p--) {
      var q = FX.parts[p];
      q.x += q.vx * dt * 0.06; q.y += q.vy * dt * 0.06;
      q.vy += G.step * 0.006 * dt * 0.06;
      q.life -= k * 1.6;
      if (q.life <= 0) FX.parts.splice(p, 1);
    }
  }

  /* ---------- 坐标 ---------- */
  function sx(x) { return G.pad + x * G.step; }
  function sy(y) { return G.pad + y * G.step; }

  function layout() {
    if (!canvas) return;
    var w = stage.clientWidth, h = stage.clientHeight;
    var size = Math.floor(Math.min(w, h));
    if (size <= 0) return;
    G.size = size;
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * G.dpr;
    canvas.height = size * G.dpr;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    G.pad = size * 0.075;
    G.step = (size - G.pad * 2) / 14;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    draw();
  }

  /* ---------- 绘制 ---------- */
  function draw() {
    if (!ctx || !G.size) return;
    var s = G.state, n = 15, size = G.size;
    ctx.clearRect(0, 0, size, size);

    var g = ctx.createRadialGradient(size / 2, size * 0.4, size * 0.1, size / 2, size / 2, size * 0.8);
    g.addColorStop(0, '#1a1512');
    g.addColorStop(1, '#0b0908');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(200,164,92,0.22)';
    ctx.lineWidth = 1;
    for (var i = 0; i < n; i++) {
      var p = G.pad + i * G.step;
      ctx.beginPath(); ctx.moveTo(G.pad, p); ctx.lineTo(size - G.pad, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, G.pad); ctx.lineTo(p, size - G.pad); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(200,164,92,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(G.pad, G.pad, size - G.pad * 2, size - G.pad * 2);

    [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]].forEach(function (pt) {
      ctx.fillStyle = 'rgba(200,164,92,0.55)';
      ctx.beginPath(); ctx.arc(sx(pt[0]), sy(pt[1]), G.step * 0.09, 0, 7); ctx.fill();
    });

    if (!s) return;

    for (var k in s.seals) {
      if (s.seals[k].life <= 0) continue;
      var q = +k, x0 = sx(Engine.px(q)), y0 = sy(Engine.py(q)), half = G.step * 0.45;
      ctx.fillStyle = 'rgba(150,40,40,0.28)';
      ctx.fillRect(x0 - half, y0 - half, half * 2, half * 2);
      ctx.strokeStyle = 'rgba(220,90,80,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0 - half, y0 - half); ctx.lineTo(x0 + half, y0 + half);
      ctx.moveTo(x0 + half, y0 - half); ctx.lineTo(x0 - half, y0 + half);
      ctx.stroke();
    }

    for (var m in s.marks) {
      if (s.marks[m].life <= 0) continue;
      var mi = +m;
      ctx.strokeStyle = 'rgba(224,138,60,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(sx(Engine.px(mi)), sy(Engine.py(mi)), G.step * 0.24, 0, 7); ctx.stroke();
    }

    for (var pk in s.preloads) {
      var pi = +pk;
      ctx.strokeStyle = 'rgba(200,164,92,0.5)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(sx(Engine.px(pi)), sy(Engine.py(pi)), G.step * 0.3, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }

    s.bridges.forEach(function (b) {
      ctx.strokeStyle = 'rgba(217,180,92,0.45)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx(Engine.px(b.a)), sy(Engine.py(b.a)));
      ctx.lineTo(sx(Engine.px(b.b)), sy(Engine.py(b.b)));
      ctx.stroke();
      ctx.setLineDash([]);
    });

    for (var t = 0; t < s.board.length; t++) {
      var c = s.board[t];
      if (!c) continue;
      drawStone(t, c);
    }

    if (G.last >= 0 && s.board[G.last]) {
      var lc = s.board[G.last];
      ctx.strokeStyle = 'rgba(255,225,160,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(sx(Engine.px(G.last)), sy(Engine.py(G.last)), G.step * 0.46, 0, 7); ctx.stroke();
    }

    if (s.result && s.result.cells) {
      s.result.cells.forEach(function (i2) {
        ctx.strokeStyle = 'rgba(255,215,130,0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx(Engine.px(i2)), sy(Engine.py(i2)), G.step * 0.44, 0, 7); ctx.stroke();
      });
    }

    drawHints(s);
    drawFx();
  }

  function drawStone(i, c) {
    var x = sx(Engine.px(i)), y = sy(Engine.py(i)), r = G.step * 0.42;
    var owner = c.owner;
    ctx.save();
    if (c.shadow) ctx.globalAlpha = 0.5;
    var grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    if (owner === 0) {
      grad.addColorStop(0, '#4a4238');
      grad.addColorStop(1, '#131009');
    } else {
      grad.addColorStop(0, '#fffdf5');
      grad.addColorStop(1, '#d9cdb0');
    }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();

    ctx.strokeStyle = owner === 0 ? 'rgba(200,164,92,0.75)' : 'rgba(140,115,70,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();

    var d = SPIRIT_MAP[c.spirit];
    if (d) {
      ctx.fillStyle = owner === 0 ? 'rgba(232,212,160,0.95)' : 'rgba(70,55,35,0.9)';
      ctx.font = '600 ' + (r * 0.82).toFixed(0) + 'px "Songti SC","Noto Serif SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.name[0], x, y + r * 0.04);
    }

    if (c.shield > 0) {
      ctx.strokeStyle = 'rgba(110,180,235,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, 7); ctx.stroke();
    }
    if (c.stone > 0) {
      ctx.strokeStyle = 'rgba(180,180,190,0.9)';
      ctx.lineWidth = 1.6;
      for (var a = 0; a < 4; a++) {
        var ang = Math.PI / 4 + a * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(ang) * r * 0.7, y - Math.sin(ang) * r * 0.7);
        ctx.lineTo(x + Math.cos(ang) * r * 0.7, y + Math.sin(ang) * r * 0.7);
        ctx.stroke();
      }
    }
    if (c.rot > 0) {
      ctx.fillStyle = 'rgba(110,190,120,0.9)';
      ctx.beginPath(); ctx.arc(x + r * 0.6, y - r * 0.6, r * 0.22, 0, 7); ctx.fill();
    }
    if (c.muted > 0) {
      ctx.fillStyle = 'rgba(120,120,120,0.9)';
      ctx.beginPath(); ctx.arc(x - r * 0.6, y + r * 0.6, r * 0.2, 0, 7); ctx.fill();
    }
    if (c.used) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#0b0908';
      ctx.beginPath(); ctx.arc(x, y, r * 0.5, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawHints(s) {
    if (!s || s.over) return;
    var list = [];
    if (G.mode === 'place' && G.sel) {
      for (var i = 0; i < s.board.length; i++) if (Engine.canPlace(s, i)) list.push(i);
    } else if (G.mode === 'attack' && G.skill) {
      list = Engine.targetList(s, G.skill, G.aim.length, G.aim);
    } else if (G.mode === 'move' && s.freeMove && s.freeMove.from >= 0) {
      Engine.neighbors(s.freeMove.from).forEach(function (j) { if (Engine.canPlace(s, j)) list.push(j); });
    }
    list.forEach(function (i3) {
      var x = sx(Engine.px(i3)), y = sy(Engine.py(i3));
      ctx.strokeStyle = G.mode === 'attack' ? 'rgba(230,110,95,0.9)' : 'rgba(232,205,140,0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(x, y, G.step * 0.26, 0, 7); ctx.stroke();
      ctx.fillStyle = G.mode === 'attack' ? 'rgba(230,110,95,0.18)' : 'rgba(232,205,140,0.12)';
      ctx.beginPath(); ctx.arc(x, y, G.step * 0.26, 0, 7); ctx.fill();
    });
    G.aim.forEach(function (i4) {
      var x = sx(Engine.px(i4)), y = sy(Engine.py(i4));
      ctx.strokeStyle = 'rgba(255,120,100,0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - G.step * 0.3, y - G.step * 0.3); ctx.lineTo(x + G.step * 0.3, y + G.step * 0.3);
      ctx.moveTo(x + G.step * 0.3, y - G.step * 0.3); ctx.lineTo(x - G.step * 0.3, y + G.step * 0.3);
      ctx.stroke();
    });
  }

  function drawFx() {
    var k;
    for (k = 0; k < FX.beams.length; k++) {
      var b = FX.beams[k];
      if (!b.color) continue;
      var a1 = b.life * b.life;
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = a1 * 0.9;
      ctx.lineWidth = 2 + 3 * a1;
      ctx.beginPath();
      ctx.moveTo(sx(Engine.px(b.a)), sy(Engine.py(b.a)));
      ctx.lineTo(sx(Engine.px(b.b)), sy(Engine.py(b.b)));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (k = 0; k < FX.rings.length; k++) {
      var r = FX.rings[k];
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life) * 0.85;
      ctx.lineWidth = r.thin ? 1.2 : 2.4;
      ctx.beginPath();
      ctx.arc(sx(Engine.px(r.i)), sy(Engine.py(r.i)), G.step * r.r, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (k = 0; k < FX.parts.length; k++) {
      var p = FX.parts[k];
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function fxFor(sp, chosen) {
    if (!chosen || !chosen.length) return;
    var color = G.state && G.state.cur === 0 ? '#dcc07a' : '#8fc7e8';
    switch (sp) {
      case 'lishi': case 'shushi': case 'lvren': case 'huanxing': case 'jingling': case 'yingxing':
        fxBeam(chosen[0], chosen[chosen.length - 1], color);
        fxRing(chosen[chosen.length - 1], color);
        fxSpark(chosen[chosen.length - 1], color, 10);
        break;
      case 'cike':
        fxShatter(chosen[0], '#e05c4a');
        break;
      case 'shoujiang':
        fxRing(chosen[0], '#9e3a34');
        fxMist(chosen[0], '#8a2f2f');
        break;
      case 'dushi':
        fxMist(chosen[0], '#6fae5a');
        fxRing(chosen[0], '#4f8a3a');
        break;
      case 'gongshou':
        fxBeam(chosen[0], chosen[1] || chosen[0], '#d9b45c');
        fxSpark(chosen[chosen.length - 1], '#f0dc9a', 14);
        break;
      case 'lieshou':
        fxRing(chosen[0], '#e08a3c');
        break;
      case 'shixiang':
        fxRing(chosen[0], '#8f9aa8');
        break;
      case 'tiewei': case 'shuling': case 'yishi':
        fxRing(chosen[0], '#5aa0d0');
        break;
      default:
        fxRing(chosen[chosen.length - 1], color);
        fxSpark(chosen[chosen.length - 1], color, 8);
    }
  }

  /* ---------- 界面 ---------- */
  function init() {
    canvas = document.getElementById('board');
    stage = document.getElementById('stage');
    ctx = canvas.getContext('2d');
    el.foeName = document.getElementById('foeName');
    el.foeSub = document.getElementById('foeSub');
    el.foeSkills = document.getElementById('foeSkills');
    el.banner = document.getElementById('banner');
    el.turnLabel = document.getElementById('turnLabel');
    el.manaLabel = document.getElementById('manaLabel');
    el.slotRow = document.getElementById('slotRow');
    el.hint = document.getElementById('hint');
    el.actPlace = document.getElementById('actPlace');
    el.actAttack = document.getElementById('actAttack');
    el.moveBtn = document.getElementById('moveBtn');
    el.skipBtn = document.getElementById('skipBtn');
    el.panel = document.getElementById('panel');
    el.panelName = document.getElementById('panelName');
    el.panelCost = document.getElementById('panelCost');
    el.panelDesc = document.getElementById('panelDesc');
    el.panelGuide = document.getElementById('panelGuide');
    el.panelStep = document.getElementById('panelStep');
    el.panelCancel = document.getElementById('panelCancel');
    el.panelGo = document.getElementById('panelGo');
    el.panelFace = document.getElementById('panelFace');
    el.draftSlots = document.getElementById('draftSlots');
    el.dock = document.querySelector('.dock');
    el.setup = document.getElementById('setup');
    el.picker = document.getElementById('picker');
    el.pickCount = document.getElementById('pickCount');
    el.startBtn = document.getElementById('startBtn');
    el.foeRandom = document.getElementById('foeRandom');
    el.over = document.getElementById('over');
    el.overTitle = document.getElementById('overTitle');
    el.overType = document.getElementById('overType');
    el.overDetail = document.getElementById('overDetail');
    el.overLog = document.getElementById('overLog');
    el.againBtn = document.getElementById('againBtn');
    el.backBtn = document.getElementById('backBtn');

    AI.init(Engine);
    buildPicker();
    bind();
    layout();
  }

  function bind() {
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      tapCell(cellAt(e));
    });
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () { setTimeout(layout, 260); });

    el.actPlace.onclick = function () { setMode('place'); };
    el.actAttack.onclick = function () { setMode('attack'); };
    el.moveBtn.onclick = function () { G.mode = 'move'; G.tip = '点相邻空点移动旅人'; render(); };
    el.skipBtn.onclick = function () { finishTurn(); };
    el.panelCancel.onclick = function () { G.skill = null; G.aim = []; G.mode = 'attack'; render(); };
    el.panelGo.onclick = function () { if (G.skill) fireSkill(); };

    el.startBtn.onclick = startGame;
    el.againBtn.onclick = function () { el.over.classList.add('hidden'); startGame(); };
    el.backBtn.onclick = function () { el.over.classList.add('hidden'); el.setup.classList.remove('hidden'); };

    document.querySelectorAll('.setup__mode .chip').forEach(function (c) {
      c.onclick = function () {
        document.querySelectorAll('.setup__mode .chip').forEach(function (x) { x.classList.remove('is-on'); });
        c.classList.add('is-on');
        G.vsAI = c.dataset.mode === 'ai';
      };
    });
  }

  function cellAt(e) {
    var r = canvas.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var col = Math.round((x - G.pad) / G.step), row = Math.round((y - G.pad) / G.step);
    if (col < 0 || col > 14 || row < 0 || row > 14) return -1;
    var dx = x - (G.pad + col * G.step), dy = y - (G.pad + row * G.step);
    if (Math.sqrt(dx * dx + dy * dy) > G.step * 0.62) return -1;
    return Engine.ix(col, row);
  }

  function buildPicker() {
    el.picker.innerHTML = '';
    SPIRITS.forEach(function (d) {
      var b = document.createElement('button');
      b.className = 'pcard';
      b.dataset.id = d.id;
      b.innerHTML =
        '<span class="pcard__pic"><img src="' + art(d.id) + '" alt="' + d.name + '" loading="lazy" decoding="async"></span>' +
        '<span class="pcard__body">' +
          '<span class="pcard__name">' + d.name + '</span>' +
          '<span class="pcard__role">' + d.role + '</span>' +
          '<span class="pcard__skill">' + d.active + ' · ' + d.cost + ' 灵</span>' +
        '</span>' +
        '<span class="pcard__no"></span>';
      b.onclick = function () { togglePick(d.id, b); };
      el.picker.appendChild(b);
    });
    renderDraft();
  }

  function renderDraft() {
    if (!el.draftSlots) return;
    el.draftSlots.innerHTML = '';
    for (var k = 0; k < 5; k++) {
      var id = G.pick[k];
      var box = document.createElement('span');
      box.className = 'draft__slot' + (id ? ' is-on' : '');
      if (id) {
        box.innerHTML = '<img src="' + art(id) + '" alt="' + SPIRIT_MAP[id].name + '">';
        box.title = SPIRIT_MAP[id].name;
      }
      el.draftSlots.appendChild(box);
    }
  }

  function togglePick(id, node) {
    var k = G.pick.indexOf(id);
    if (k >= 0) G.pick.splice(k, 1);
    else if (G.pick.length < 5) G.pick.push(id);
    else { toast('最多选 5 种'); return; }
    Array.prototype.forEach.call(el.picker.children, function (c) {
      var idx = G.pick.indexOf(c.dataset.id);
      c.classList.toggle('is-on', idx >= 0);
      var no = c.querySelector('.pcard__no');
      if (no) no.textContent = idx >= 0 ? (idx + 1) : '';
    });
    el.pickCount.textContent = G.pick.length + ' / 5';
    el.startBtn.disabled = G.pick.length !== 5;
    renderDraft();
  }

  function randomPick() {
    var pool = SPIRIT_IDS.slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 5);
  }

  function startGame() {
    var foe = el.foeRandom.checked ? randomPick() : ['shushi','shuling','gongshou','cike','lishi'];
    var first = Math.random() < 0.5 ? 0 : 1;
    G.state = Engine.newGame({ first: first, p0: G.pick.slice(), p1: foe });
    G.mode = 'idle';
    G.sel = null; G.skill = null; G.aim = []; G.last = -1; G.busy = false;
    G.toastTill = 0;
    el.setup.classList.add('hidden');
    el.over.classList.add('hidden');
    window.scrollTo(0, 0);
    setTimeout(layout, 60);
    render();
    pump();
  }

  function setMode(mode) {
    var s = G.state;
    if (!s || s.over || G.busy) return;
    if (s.acted) { toast(s.acted === 'place' ? '本回合已落子' : '本回合已攻击'); return; }
    if (mode === 'attack' && s.turn === 0 && s.cur === s.first) { toast('先手首回合不可攻击'); return; }
    if (mode === 'place' && Engine.totalLeft(s, s.cur) <= 0) { toast('子库已空，只能攻击或结束回合'); return; }
    G.mode = mode;
    G.sel = null;
    G.skill = null;
    G.aim = [];
    G.tip = mode === 'place' ? '选一枚棋灵，再点棋盘' : '选一条技能，再选目标';
    render();
  }

  function tapCell(i) {
    var s = G.state;
    if (!s || s.over || G.busy || i < 0) return;
    if (G.mode === 'place') {
      if (!G.sel) { toast('先在下方选一枚棋灵，再点棋盘落子'); return; }
      var r = Engine.place(s, i, G.sel);
      if (!r.ok) { toast(r.msg); return; }
      G.last = i;
      fxRing(i, s.cur === 0 ? '#dcc07a' : '#8fc7e8');
      G.sel = null;
      afterAction();
    } else if (G.mode === 'attack') {
      if (!G.skill) { toast('先在下方选一条技能'); return; }
      var list = Engine.targetList(s, G.skill, G.aim.length, G.aim);
      if (list.indexOf(i) < 0) { toast('这里不是合法目标'); return; }
      G.aim.push(i);
      if (G.aim.length >= stepsOf(G.skill)) fireSkill();
      else render();
    } else if (G.mode === 'move') {
      var m = Engine.freeMove(s, i);
      if (!m.ok) { toast(m.msg); return; }
      G.mode = 'idle';
      G.tip = '';
      afterAction();
    } else {
      toast('先选「落子」或「攻击」');
    }
  }

  function stepsOf(sp) {
    return ['lishi', 'shushi', 'gongshou', 'lvren', 'huanxing', 'jingling'].indexOf(sp) >= 0 ? 2 : 1;
  }

  function fireSkill() {
    var s = G.state, sp = G.skill, aim = G.aim;
    var r = Engine.useSkill(s, sp, aim);
    if (!r.ok) { toast(r.msg); G.aim = []; render(); return; }
    fxFor(sp, aim);
    G.skill = null; G.aim = [];
    afterAction();
  }

  function afterAction() {
    var s = G.state;
    if (s.over) { finishTurn(); return; }
    if (s.acted === 'attack' && s.extraDrop) {
      G.mode = 'place';
      G.sel = null;
      G.tip = '双生：再落一子';
      render();
      return;
    }
    if (s.acted === 'place' && s.freeMove) {
      G.mode = 'move';
      G.tip = '旅人随行：可移动刚才落下的子，或跳过';
      render();
      return;
    }
    finishTurn();
  }

  function finishTurn() {
    var s = G.state;
    if (!s || s.over) { if (s && s.over) showOver(); return; }
    var r = Engine.endTurn(s);
    if (!r.ok) { toast(r.msg); return; }
    G.mode = 'idle'; G.sel = null; G.skill = null; G.aim = []; G.tip = '';
    G.last = -1;
    render();
    if (s.over) { showOver(); return; }
    pump();
  }

  function pump() {
    var s = G.state;
    if (!s || s.over) return;
    if (G.vsAI && s.cur === 1) {
      G.busy = true;
      el.banner.textContent = '对手思考中…';
      el.banner.classList.remove('hidden');
      render();
      setTimeout(aiStep, 560);
    }
  }

  function aiStep() {
    var s = G.state;
    if (!s || s.over) { G.busy = false; return; }
    var d = AI.decide(s);
    var done = false, sp = null, chosen = null;

    if (d.type === 'attack' && d.skill) {
      var r = Engine.useSkill(s, d.skill.spirit, d.skill.chosen);
      if (r.ok) { done = true; sp = d.skill.spirit; chosen = d.skill.chosen; }
    }
    if (!done) {
      var spirit = d.spirit || AI.bestSpirit(s, 1);
      var cell = d.place != null ? d.place : AI.bestPlace(s, 1);
      var r2 = Engine.place(s, cell, spirit);
      if (r2.ok) { done = true; G.last = cell; fxRing(cell, '#8fc7e8'); }
    }
    if (!done) {
      var fb = AI.bestPlace(s, 1);
      if (fb != null) Engine.place(s, fb, AI.bestSpirit(s, 1));
    }
    if (sp) fxFor(sp, chosen);
    render();
    setTimeout(aiFinish, 520);
  }

  function aiFinish() {
    var s = G.state;
    el.banner.classList.add('hidden');
    if (!s) { G.busy = false; return; }
    if (!s.over) Engine.endTurn(s);
    G.busy = false;
    G.last = -1;
    render();
    if (s.over) { showOver(); return; }
    pump();
  }

  /* ---------- 渲染 ---------- */
  function render() {
    var s = G.state;
    if (!s) return;
    draw();

    var foe = 1 - s.cur;
    el.foeName.textContent = s.cur === 1 && G.vsAI ? '对手（' + Engine.name(foe) + '）' : Engine.name(foe);
    el.foeSub.textContent = '子 ' + Engine.totalLeft(s, foe) + ' · 灵 ' + s.players[foe].mana;
    el.foeSkills.innerHTML = '';
    s.players[foe].spirits.forEach(function (sp) {
      var tag = document.createElement('span');
      var known = s.players[0].revealed[sp] || s.players[s.cur].revealed[sp];
      tag.className = 'tag' + (known ? ' is-known' : '');
      tag.textContent = known ? SPIRIT_MAP[sp].name : '？';
      el.foeSkills.appendChild(tag);
    });

    var side = G.vsAI ? (s.cur === 0 ? '你' : '对手') : Engine.name(s.cur) + '方';
    el.turnLabel.textContent = G.busy ? '对手正在行动' : (s.cur === s.first && s.turn === 0 ? side + '先行 · 首回合不可攻击' : side + '第 ' + (Math.floor(s.turn / 2) + 1) + ' 回合');
    var viewP = G.vsAI ? 0 : s.cur;
    el.manaLabel.textContent = '灵力 ' + s.players[viewP].mana + (G.vsAI && s.cur === 1 ? ' · 对手 ' + s.players[1].mana : '');

    var canPlace = (!s.acted || (s.acted === 'attack' && s.extraDrop)) && Engine.totalLeft(s, s.cur) > 0;
    var canAtk = !s.acted && !(s.turn === 0 && s.cur === s.first);
    el.actPlace.classList.toggle('is-on', G.mode === 'place');
    el.actAttack.classList.toggle('is-on', G.mode === 'attack');
    el.actPlace.disabled = G.busy || !canPlace;
    el.actAttack.disabled = G.busy || !canAtk;

    el.moveBtn.classList.toggle('hidden', !(G.mode === 'move' && s.freeMove));
    el.skipBtn.classList.toggle('hidden', !(G.mode === 'move' || (Engine.totalLeft(s, s.cur) <= 0 && !s.acted)));

    renderSlots(s, viewP);
    renderPanel(s);

    if (Date.now() > G.toastTill) {
      el.hint.textContent = G.busy ? '对手正在行动' : (G.tip || defaultTip(s));
    }
    el.hint.classList.toggle('is-warn', Date.now() <= G.toastTill);
  }

  function defaultTip(s) {
    if (s.acted === 'place') return '本回合已落子';
    if (s.acted === 'attack') return '本回合已攻击';
    return '选择落子或攻击 —— 二者只能选一个';
  }

  function renderSlots(s, viewP) {
    el.slotRow.innerHTML = '';
    s.players[viewP].spirits.forEach(function (sp) {
      var d = SPIRIT_MAP[sp];
      var st = Engine.skillStatus(s, sp);
      var pool = s.players[viewP].pool[sp] || 0;
      var b = document.createElement('button');
      b.className = 'slot';
      if ((G.mode === 'place' && G.sel === sp) || (G.mode === 'attack' && G.skill === sp)) b.classList.add('is-on');
      if (G.mode === 'place' && pool <= 0) b.classList.add('is-off');
      if (G.mode === 'attack' && !st.usable) b.classList.add('is-off');
      b.innerHTML =
        '<span class="slot__ch"><img src="' + art(sp) + '" alt="' + d.name + '"></span>' +
        '<span class="slot__name">' + d.name + '</span>' +
        '<span class="slot__meta">' + pool + ' 枚 · ' + (G.mode === 'attack' ? st.cost : d.cost) + ' 灵</span>';
      b.onclick = function () { pickSlot(sp, pool, st); };
      el.slotRow.appendChild(b);
    });
  }

  function pickSlot(sp, pool, st) {
    var s = G.state;
    if (!s || s.over || G.busy) return;
    if (G.mode === 'idle') { toast('先选「落子」或「攻击」'); return; }
    if (G.mode === 'place') {
      if (pool <= 0) { toast('这枚棋灵的子已用完'); return; }
      G.sel = sp;
      G.tip = '点棋盘落「' + SPIRIT_MAP[sp].name + '」';
      render();
      return;
    }
    if (G.mode === 'attack') {
      if (!st.usable) {
        toast(st.locked ? (s.acted === 'place' ? '本回合已落子，不能再攻击' : '本回合不能再攻击') : (st.cells === 0 ? '场上没有可发动的棋子' : '灵力不足或棋子被封技'));
        return;
      }
      G.skill = sp;
      G.aim = [];
      G.tip = '选目标发动「' + SPIRIT_MAP[sp].active + '」';
      render();
    }
  }

  function renderPanel(s) {
    var show = G.mode === 'attack' && G.skill;
    el.panel.classList.toggle('hidden', !show);
    if (!show) return;
    var d = SPIRIT_MAP[G.skill];
    var st = Engine.skillStatus(s, G.skill);
    if (el.dock) el.panel.style.bottom = (window.innerHeight - el.dock.getBoundingClientRect().top + 8) + 'px';
    el.panelName.textContent = d.name + ' · ' + d.active;
    el.panelCost.textContent = st.cost + ' 灵';
    el.panelDesc.textContent = d.activeText + '。' + d.passiveText;
    if (el.panelFace) { el.panelFace.src = art(G.skill); el.panelFace.alt = d.name; }
    el.panelGuide.textContent = d.guide || '';

    var noTarget = d.target === 'none';
    el.panelGo.classList.toggle('hidden', !noTarget);
    if (noTarget) {
      el.panelStep.textContent = '无需选目标 · 点「发动」';
      return;
    }
    var step = G.aim.length, need = stepsOf(G.skill);
    var list = Engine.targetList(s, G.skill, step, G.aim);
    var needTxt = need === 2
      ? (step === 0 ? '第 1 / 2 步：选目标' : '第 2 / 2 步：选第二个目标')
      : '选目标';
    el.panelStep.textContent = needTxt + ' · 可选 ' + list.length + ' 处';
  }

  function toast(msg) {
    G.toastTill = Date.now() + 2400;
    el.hint.textContent = msg;
    el.hint.classList.add('is-warn');
  }

  function showOver() {
    var s = G.state;
    if (!s || !s.result) return;
    var res = s.result;
    var meWin = res.winner === 0;
    el.overType.textContent = res.type === 'five' ? '五连成立' : '子库耗尽 · 僵局判定';
    el.overTitle.textContent = (G.vsAI ? (meWin ? '你胜' : '对手胜') : Engine.name(res.winner) + '方胜');
    if (res.type === 'five') {
      el.overDetail.textContent = Engine.name(res.winner) + '方先连成五子，共 ' + (s.turn + 1) + ' 手。';
    } else {
      el.overDetail.textContent = '双方子库耗尽：最长连 ' + Engine.bestLine(s, 0).len + ' : ' + Engine.bestLine(s, 1).len;
    }
    el.overLog.innerHTML = '';
    s.log.slice(-8).forEach(function (l) {
      var p = document.createElement('p');
      p.textContent = l.msg;
      el.overLog.appendChild(p);
    });
    el.over.classList.remove('hidden');
  }

  window.Fifth = {
    G: G,
    newState: function (o) { G.state = Engine.newGame(o); G.mode = 'idle'; return G.state; },
    render: render, tap: tapCell, fxFor: fxFor, draw: draw
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
