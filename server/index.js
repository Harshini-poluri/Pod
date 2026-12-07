// Signaling server for the pod. It only introduces peers to each other and
// relays small JSON messages (WebRTC offers/answers, reactions, hand raises);
// audio and video travel peer-to-peer and never touch this process.
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 3001;
// A full mesh means every guest uploads to every other guest, so cap the room.
const MAX_PEERS = 8;
const ROOM_RE = /^[a-z0-9-]{3,48}$/;

const app = express();
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  // SPA fallback so /r/<room> links work on refresh.
  app.use((_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

/** @type {Map<string, Map<string, {ws: import('ws').WebSocket, name: string}>>} */
const rooms = new Map();

const send = (ws, msg) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
};

wss.on('connection', (ws) => {
  let room = null;
  let id = null;
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  // Without this listener an oversized or malformed frame would throw and take
  // the whole server (and every room) down with it.
  ws.on('error', () => ws.terminate());
  // A socket that connects but never joins a room is just holding a slot.
  const joinTimer = setTimeout(() => !room && ws.terminate(), 10_000);
  // Call setup sends a short burst of messages; anything far beyond that is abuse.
  let windowStart = Date.now();
  let count = 0;

  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - windowStart > 5000) {
      windowStart = now;
      count = 0;
    }
    if (++count > 400) return;
    let m;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;

    if (m.t === 'join' && !room) {
      if (typeof m.room !== 'string' || !ROOM_RE.test(m.room)) return ws.close();
      // Strip control and text-direction characters so a name can't disguise itself.
      const name = (typeof m.name === 'string' ? m.name.replace(/[\p{Cc}\p{Cf}]/gu, '').trim() : '').slice(0, 24) || 'Mystery bestie';
      const peers = rooms.get(m.room) ?? new Map();
      if (peers.size >= MAX_PEERS) {
        send(ws, { t: 'full' });
        return ws.close();
      }
      room = m.room;
      id = randomUUID();
      send(ws, { t: 'welcome', id, peers: [...peers].map(([pid, p]) => ({ id: pid, name: p.name })) });
      for (const p of peers.values()) send(p.ws, { t: 'joined', id, name });
      peers.set(id, { ws, name });
      rooms.set(room, peers);
      return;
    }

    if (m.t === 'msg' && room) {
      const peers = rooms.get(room);
      if (!peers) return;
      const out = { t: 'msg', from: id, d: m.d };
      if (typeof m.to === 'string') {
        const target = peers.get(m.to);
        if (target) send(target.ws, out);
      } else {
        for (const [pid, p] of peers) if (pid !== id) send(p.ws, out);
      }
    }
  });

  ws.on('close', () => {
    clearTimeout(joinTimer);
    if (!room) return;
    const peers = rooms.get(room);
    if (!peers) return;
    peers.delete(id);
    if (peers.size === 0) rooms.delete(room);
    else for (const p of peers.values()) send(p.ws, { t: 'left', id });
  });
});

// Drop connections that vanished without a close frame (laptop lid, wifi drop).
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on('error', (err) => console.error('[ws]', err.message));

server.listen(PORT, () => console.log(`the pod is listening on http://localhost:${PORT}`));
