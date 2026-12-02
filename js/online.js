/* 第五子 · 在线对战客户端
 * 由 server/server.js 提供房间与权威状态；本文件只负责连接、收发、房间 UI 回调。
 */
(function () {
  'use strict';

  var H = {};          // 事件回调
  var ws = null;
  var url = '';
  var seat = -1;
  var code = '';
  var online = false;
  var pending = null;

  function defaultUrl() {
    if (location.protocol === 'file:') return 'ws://127.0.0.1:8080/ws';
    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + location.host + '/ws';
  }

  function status(text, kind) {
    if (H.onStatus) H.onStatus(text, kind || 'info');
  }

  function fail(msg) {
    if (H.onErr) H.onErr(msg);
  }

  function send(obj) {
    if (!ws || ws.readyState !== 1) { fail('连接已断开'); return false; }
    try { ws.send(JSON.stringify(obj)); return true; } catch (e) { fail('发送失败'); return false; }
  }

  function close() {
    if (ws) {
      try { ws.close(); } catch (e) {}
      ws = null;
    }
    seat = -1; code = ''; online = false; pending = null;
  }

  function connect(target, onOpen) {
    close();
    url = target || defaultUrl();
    status('连接 ' + url + ' …');
    var sock;
    try { sock = new WebSocket(url); } catch (e) { fail('地址无效：' + url); return; }
    ws = sock;

    sock.onopen = function () {
      status('已连上对战服');
      if (onOpen) onOpen();
    };

    sock.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      switch (m.t) {
        case 'joined':
          seat = m.seat; code = m.code; online = true;
          status('房间 ' + code + '（你是' + (seat === 0 ? '房主' : '挑战者') + '）', 'ok');
          if (H.onJoined) H.onJoined(m);
          break;
        case 'peer':
          if (H.onPeer) H.onPeer(!!m.online);
          break;
        case 'ready':
          if (H.onReady) H.onReady(m.picked);
          break;
        case 'peerPicked':
          status('对手已就绪', 'ok');
          if (H.onPeerPicked) H.onPeerPicked();
          break;
        case 'picked':
          status('你已就绪，等待对手…', 'ok');
          break;
        case 'start':
          seat = m.seat;
          status('开局！', 'ok');
          if (H.onStart) H.onStart(m);
          break;
        case 'state':
          if (H.onState) H.onState(m);
          break;
        case 'err':
          fail(m.msg || '操作失败');
          break;
        case 'sys':
          status(m.msg || '');
          break;
        case 'pong':
          break;
        default:
          break;
      }
    };

    sock.onclose = function () {
      var was = online;
      online = false;
      status('连接已断开');
      if (H.onClosed) H.onClosed(was);
    };

    sock.onerror = function () {
      fail('连不上对战服：' + url + '（需要先启动 server/server.js，或用同一个局域网 IP 打开页面）');
    };
  }

  window.Online = {
    setHandlers: function (h) { H = h || {}; },
    url: function () { return url || defaultUrl(); },
    defaultUrl: defaultUrl,
    isOnline: function () { return online; },
    seat: function () { return seat; },
    code: function () { return code; },

    create: function (target) {
      connect(target, function () { send({ t: 'new' }); });
    },

    join: function (target, roomCode) {
      var c = String(roomCode || '').trim().toUpperCase();
      if (c.length < 4) { fail('请输入 4 位房间码'); return; }
      connect(target, function () { send({ t: 'join', code: c }); });
    },

    pick: function (spirits) {
      send({ t: 'pick', spirits: spirits });
    },

    act: function (obj) {
      if (!obj) return;
      obj.t = 'act';
      send(obj);
    },

    leave: function () {
      if (ws && ws.readyState === 1) send({ t: 'leave' });
      close();
    },

    disconnect: close
  };
})();
