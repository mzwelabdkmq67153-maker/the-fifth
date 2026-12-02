/* 第五子 · 对战服（零依赖）
 * node server/server.js [--port 8080]
 * 同时托管静态页面与 WebSocket 房间，局域网内多台设备即可对战。
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const PORT = (() => {
  const i = process.argv.indexOf('--port');
  return i > 0 ? Number(process.argv[i + 1]) : Number(process.env.PORT || 8080);
})();

/* ---------- 载入规则引擎 ---------- */
const sandbox = { console, Math, JSON, Date, setTimeout, requestAnimationFrame() {} };
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/spirits.js'), 'utf8'), ctx, { filename: 'spirits.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/engine.js'), 'utf8'), ctx, { filename: 'engine.js' });
const E = sandbox.Engine;
const ALL_IDS = Array.from(sandbox.SPIRIT_IDS);

/* ---------- 静态服务 ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8'
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p).replace(/^([/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(buf);
  });
});

/* ---------- 极简 WebSocket ---------- */
const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function wsHandshake(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return null; }
  const accept = crypto.createHash('sha1').update(key + MAGIC).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  socket.setNoDelay(true);
  return socket;
}

function wsSend(socket, obj) {
  if (!socket || socket.destroyed) return;
  const payload = Buffer.from(JSON.stringify(obj));
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  try { socket.write(Buffer.concat([head, payload])); } catch (e) { /* 已断开 */ }
}

function wsSession(socket, onText, onClose) {
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (true) {
      if (buf.length < 2) return;
      const b0 = buf[0], b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      let data = buf.subarray(off + maskLen, off + maskLen + len);
      if (masked) {
        const mask = buf.subarray(off, off + 4);
        const out = Buffer.alloc(len);
        for (let i = 0; i < len; i++) out[i] = data[i] ^ mask[i & 3];
        data = out;
      }
      buf = buf.subarray(off + maskLen + len);
      if (opcode === 0x8) { try { socket.end(); } catch (e) {} onClose(); return; }
      if (opcode === 0x9) { /* ping → pong */ try { socket.write(Buffer.from([0x8a, 0])); } catch (e) {} continue; }
      if (opcode === 0x1) {
        let obj = null;
        try { obj = JSON.parse(data.toString('utf8')); } catch (e) { obj = null; }
        if (obj) onText(obj);
      }
    }
  });
  socket.on('close', onClose);
  socket.on('error', onClose);
}

/* ---------- 房间 ---------- */
const rooms = new Map();
const CODE_CHARS = 'ACDEFGHJKLMNPQRTUVWXY34679';

function newCode() {
  for (let k = 0; k < 200; k++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return 'R' + Date.now().toString(36).slice(-3).toUpperCase();
}

function roomOf(ws) {
  for (const r of rooms.values()) if (r.members.some((m) => m.ws === ws)) return r;
  return null;
}

function sendTo(ws, obj) { wsSend(ws, obj); }

function broadcast(room, obj, skip) {
  room.members.forEach((m) => { if (m.ws && m.ws !== skip) wsSend(m.ws, obj); });
}

function seatOf(room, ws) {
  const m = room.members.find((x) => x.ws === ws);
  return m ? m.seat : -1;
}

function opponent(room, seat) { return room.members.find((m) => m.seat !== seat) || null; }

function validPick(list) {
  if (!Array.isArray(list)) return null;
  const clean = list.filter((x) => ALL_IDS.indexOf(x) >= 0);
  const uniq = Array.from(new Set(clean));
  return uniq.length === 5 ? uniq : null;
}

function startGame(room) {
  const host = room.members.find((m) => m.seat === 0);
  const guest = room.members.find((m) => m.seat === 1);
  if (!host || !guest || !host.pick || !guest.pick) return false;
  const first = Math.random() < 0.5 ? 0 : 1;
  room.state = E.newGame({ first: first, p0: host.pick, p1: guest.pick });
  room.state.online = true;
  room.last = null;
  room.members.forEach((m) => {
    wsSend(m.ws, { t: 'start', seat: m.seat, first: first, state: room.state });
  });
  console.log('[room ' + room.code + '] 开局，先手座位 ' + first);
  return true;
}

function pushState(room) {
  room.members.forEach((m) => {
    if (!m.ws) return;
    wsSend(m.ws, { t: 'state', state: room.state, last: room.last, seat: m.seat });
  });
  if (room.state && room.state.over) {
    console.log('[room ' + room.code + '] 结束：' + JSON.stringify(room.state.result));
  }
}

function actErr(ws, msg) {
  console.log('[act err] ' + msg);
  sendTo(ws, { t: 'err', msg: msg });
}

function applyAct(room, ws, msg) {
  const s = room.state;
  if (!s) return actErr(ws, '对局还没开始');
  if (s.over) return actErr(ws, '对局已结束');
  const seat = seatOf(room, ws);
  if (seat !== s.cur) return actErr(ws, '还没轮到你');

  const a = msg.a;
  const after = (last) => {
    room.last = last;
    if (!s.over) E.endTurn(s);
    pushState(room);
  };

  if (a === 'place') {
    if (s.acted === 'place') return actErr(ws, '本回合已落子');
    if (s.acted === 'attack' && !s.extraDrop) return actErr(ws, '本回合已攻击');
    const r = E.place(s, Number(msg.i), msg.spirit);
    if (!r.ok) return actErr(ws, r.msg);
    room.last = { k: 'place', i: Number(msg.i), spirit: msg.spirit, seat: seat };
    if (s.freeMove) { pushState(room); return; }   // 旅人随行：等移动或跳过
    if (!s.over) E.endTurn(s);
    pushState(room);
    return;
  }

  if (a === 'skill') {
    if (s.acted) return actErr(ws, s.acted === 'place' ? '本回合已落子' : '本回合已攻击');
    const r = E.useSkill(s, msg.spirit, Array.isArray(msg.chosen) ? msg.chosen : []);
    if (!r.ok) return actErr(ws, r.msg);
    room.last = { k: 'skill', spirit: msg.spirit, chosen: msg.chosen || [], seat: seat };
    if (s.extraDrop) { pushState(room); return; }  // 双生：等额外落子
    if (!s.over) E.endTurn(s);
    pushState(room);
    return;
  }

  if (a === 'move') {
    const r = E.freeMove(s, Number(msg.i));
    if (!r.ok) return actErr(ws, r.msg);
    room.last = { k: 'move', i: Number(msg.i), seat: seat };
    after(room.last);
    return;
  }

  if (a === 'end') {
    const r = E.endTurn(s);
    if (!r.ok) return actErr(ws, r.msg);
    room.last = { k: 'end', seat: seat };
    pushState(room);
    return;
  }

  actErr(ws, '未知动作');
}

/* ---------- 连接处理 ---------- */
server.on('upgrade', (req, socket) => {
  if (!req.url || !req.url.startsWith('/ws')) { socket.destroy(); return; }
  const s = wsHandshake(req, socket);
  if (!s) return;

  let room = null;
  let seat = -1;

  const leave = () => {
    if (!room) return;
    const m = room.members.find((x) => x.ws === s);
    if (!m) return;
    m.ws = null;
    if (room.state && !room.state.over) {
      broadcast(room, { t: 'peer', online: false }, s);
      broadcast(room, { t: 'sys', msg: '对手断线了，等你重新连回' });
    }
    const alive = room.members.filter((x) => x.ws);
    if (!alive.length) {
      room.dieAt = Date.now() + 90000;
    }
  };

  wsSession(s, (msg) => {
    if (!msg || typeof msg.t !== 'string') return;

    if (msg.t === 'new') {
      if (room) { wsSend(s, { t: 'err', msg: '你已在房间中' }); return; }
      const code = newCode();
      room = { code, members: [{ ws: s, seat: 0, pick: null }], state: null, createdAt: Date.now() };
      rooms.set(code, room);
      seat = 0;
      wsSend(s, { t: 'joined', code: code, seat: 0 });
      console.log('[room ' + code + '] 创建');
      return;
    }

    if (msg.t === 'join') {
      if (room) { wsSend(s, { t: 'err', msg: '你已在房间中' }); return; }
      const code = String(msg.code || '').trim().toUpperCase();
      const r = rooms.get(code);
      if (!r) { wsSend(s, { t: 'err', msg: '房间不存在或已解散' }); return; }
      if (r.members.length >= 2) {
        const dead = r.members.find((m) => !m.ws);
        if (!dead) { wsSend(s, { t: 'err', msg: '房间已满' }); return; }
        dead.ws = s;
        room = r; seat = dead.seat;
        wsSend(s, { t: 'joined', code: code, seat: seat });
        broadcast(r, { t: 'peer', online: true });
        if (r.state) wsSend(s, { t: 'start', seat: seat, first: r.state.first, state: r.state });
        return;
      }
      r.members.push({ ws: s, seat: 1, pick: null });
      room = r; seat = 1;
      wsSend(s, { t: 'joined', code: code, seat: 1 });
      broadcast(r, { t: 'peer', online: true });
      console.log('[room ' + code + '] 加入');
      return;
    }

    if (!room) { wsSend(s, { t: 'err', msg: '请先建房或加入房间' }); return; }

    if (msg.t === 'pick') {
      const p = validPick(msg.spirits);
      if (!p) { wsSend(s, { t: 'err', msg: '需要正好 5 种不同的棋灵' }); return; }
      const me = room.members.find((m) => m.ws === s);
      me.pick = p;
      wsSend(s, { t: 'picked', seat: seat });
      const opp = opponent(room, seat);
      if (opp) wsSend(opp.ws, { t: 'peerPicked' });
      broadcast(room, { t: 'ready', picked: room.members.filter((m) => m.pick).length });
      if (room.members.filter((m) => m.pick).length === 2 && room.members.length === 2) startGame(room);
      return;
    }

    if (msg.t === 'act') { applyAct(room, s, msg); return; }
    if (msg.t === 'ping') { wsSend(s, { t: 'pong' }); return; }

    if (msg.t === 'leave') {
      if (room) {
        room.members = room.members.filter((m) => m.ws !== s);
        broadcast(room, { t: 'peer', online: false });
        rooms.delete(room.code);
        room = null; seat = -1;
      }
      wsSend(s, { t: 'left' });
      return;
    }
  }, () => {
    leave();
    // 如果房间已经空了一段时间，就回收
    setTimeout(() => {
      rooms.forEach((r) => {
        if (r.dieAt && Date.now() >= r.dieAt && !r.members.some((m) => m.ws)) rooms.delete(r.code);
      });
    }, 1000);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ifaces = require('os').networkInterfaces();
  const ips = [];
  Object.keys(ifaces).forEach((k) => ifaces[k].forEach((a) => { if (a.family === 'IPv4' && !a.internal) ips.push(a.address); }));
  console.log('第五子 对战服已启动');
  console.log('  本机： http://127.0.0.1:' + PORT + '/');
  ips.forEach((ip) => console.log('  局域： http://' + ip + ':' + PORT + '/  （同一 WiFi 的平板/手机可打开）'));
  console.log('  房间码 4 位，双方各选 5 种棋灵后自动开局');
});
