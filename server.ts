import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { createDevPreviewRouter } from './devPreviewApi';

const PORT = Number(process.env.PORT) || 3000;
const MEDIA_DIR = path.resolve(process.cwd(), '.judmi_media');
interface TypingEntry {
  userId: string;
  userName: string;
  expiresAt: number;
}

async function startServer() {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const userSockets = new Map<string, Set<WebSocket>>();
  const socketToUser = new WeakMap<WebSocket, string>();
  const lastSeenByUser = new Map<string, string>();
  const typingByRoom = new Map<string, Map<string, TypingEntry>>();

  const getOnlineUserIds = () =>
    Array.from(userSockets.entries())
      .filter(([, set]) => set.size > 0)
      .map(([uid]) => uid);

  const serializeTypingRooms = () => {
    const now = Date.now();
    const out: Record<string, { userId: string; userName: string }[]> = {};
    for (const [roomId, entries] of typingByRoom.entries()) {
      const active: { userId: string; userName: string }[] = [];
      for (const [uid, entry] of entries.entries()) {
        if (entry.expiresAt > now) {
          active.push({ userId: uid, userName: entry.userName });
        } else {
          entries.delete(uid);
        }
      }
      if (active.length > 0) out[roomId] = active;
    }
    return out;
  };

  const broadcastAll = (payload: unknown, excludeWs?: WebSocket) => {
    const raw = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    });
  };

  const sendToUser = (userId: string, payload: unknown): number => {
    const sockets = userSockets.get(userId);
    if (!sockets || sockets.size === 0) return 0;
    const raw = JSON.stringify(payload);
    let sent = 0;
    sockets.forEach((sock) => {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
        sent += 1;
      }
    });
    return sent;
  };

  // Periodically prune expired typing indicators
  setInterval(() => {
    const now = Date.now();
    for (const [roomId, entries] of typingByRoom.entries()) {
      for (const [uid, entry] of entries.entries()) {
        if (entry.expiresAt <= now) {
          entries.delete(uid);
          broadcastAll({
            type: 'chat:typing',
            roomId,
            userId: uid,
            userName: entry.userName,
            isTyping: false
          });
        }
      }
      if (entries.size === 0) {
        typingByRoom.delete(roomId);
      }
    }
  }, 2500);

  wss.on('connection', (ws) => {
    // Send initial presence snapshot immediately
    ws.send(
      JSON.stringify({
        type: 'presence:snapshot',
        onlineUserIds: getOnlineUserIds(),
        lastSeenByUser: Object.fromEntries(lastSeenByUser.entries()),
        typingByRoom: serializeTypingRooms()
      })
    );

    ws.on('message', (data) => {
      let msg: any;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'auth' && typeof msg.userId === 'string' && msg.userId.trim()) {
        const userId = msg.userId.trim();
        const prevUserId = socketToUser.get(ws);
        if (prevUserId && prevUserId !== userId) {
          const prevSet = userSockets.get(prevUserId);
          prevSet?.delete(ws);
          if (prevSet && prevSet.size === 0) {
            userSockets.delete(prevUserId);
            const ls = new Date().toISOString();
            lastSeenByUser.set(prevUserId, ls);
            broadcastAll({
              type: 'presence:update',
              userId: prevUserId,
              online: false,
              lastSeenAt: ls
            });
          }
        }

        socketToUser.set(ws, userId);
        if (!userSockets.has(userId)) {
          userSockets.set(userId, new Set());
        }
        userSockets.get(userId)!.add(ws);
        const nowIso = new Date().toISOString();
        lastSeenByUser.set(userId, nowIso);

        broadcastAll({
          type: 'presence:update',
          userId,
          online: true,
          lastSeenAt: nowIso
        });

        ws.send(
          JSON.stringify({
            type: 'presence:snapshot',
            onlineUserIds: getOnlineUserIds(),
            lastSeenByUser: Object.fromEntries(lastSeenByUser.entries()),
            typingByRoom: serializeTypingRooms()
          })
        );
        return;
      }

      if (msg.type === 'presence:ping') {
        const uid = socketToUser.get(ws);
        if (uid) {
          lastSeenByUser.set(uid, new Date().toISOString());
        }
        return;
      }

      if (msg.type === 'chat:typing' && typeof msg.roomId === 'string') {
        const uid = socketToUser.get(ws) || msg.userId;
        if (!uid) return;
        const userName = typeof msg.userName === 'string' ? msg.userName : 'User';
        const isTyping = Boolean(msg.isTyping);
        if (!typingByRoom.has(msg.roomId)) {
          typingByRoom.set(msg.roomId, new Map());
        }
        const roomMap = typingByRoom.get(msg.roomId)!;
        if (isTyping) {
          roomMap.set(uid, {
            userId: uid,
            userName,
            expiresAt: Date.now() + 4500
          });
        } else {
          roomMap.delete(uid);
        }

        broadcastAll(
          {
            type: 'chat:typing',
            roomId: msg.roomId,
            userId: uid,
            userName,
            isTyping
          },
          ws
        );
        return;
      }

      if (
        msg.type === 'call:offer' ||
        msg.type === 'call:answer' ||
        msg.type === 'call:ice' ||
        msg.type === 'call:end' ||
        msg.type === 'call:reject'
      ) {
        const fromUserId = socketToUser.get(ws) || msg.fromUserId;
        const toUserId = msg.toUserId;
        if (!fromUserId || !toUserId) return;

        const delivered = sendToUser(toUserId, {
          ...msg,
          fromUserId
        });

        if (msg.type === 'call:offer' && delivered === 0) {
          ws.send(
            JSON.stringify({
              type: 'call:unavailable',
              callId: msg.callId,
              toUserId
            })
          );
        }
        return;
      }

      if (msg.type === 'sync:event') {
        broadcastAll(msg, ws);
      }
    });

    ws.on('close', () => {
      const uid = socketToUser.get(ws);
      if (!uid) return;
      const set = userSockets.get(uid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          userSockets.delete(uid);
          const ls = new Date().toISOString();
          lastSeenByUser.set(uid, ls);

          for (const [roomId, entries] of typingByRoom.entries()) {
            const entry = entries.get(uid);
            if (entry) {
              entries.delete(uid);
              broadcastAll({
                type: 'chat:typing',
                roomId,
                userId: uid,
                userName: entry.userName,
                isTyping: false
              });
            }
          }

          broadcastAll({
            type: 'presence:update',
            userId: uid,
            online: false,
            lastSeenAt: ls
          });
        }
      }
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineCount: getOnlineUserIds().length, realtime: true });
  });

  app.get('/api/presence', (_req, res) => {
    res.json({
      onlineUserIds: getOnlineUserIds(),
      lastSeenByUser: Object.fromEntries(lastSeenByUser.entries())
    });
  });

  const SAFE_INLINE_MIME_RE =
    /^(image\/(jpeg|jpg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|x-m4v)|audio\/(webm|wav|x-wav|mpeg|mp3|ogg|mp4))$/i;

  app.post('/api/media', async (req, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
      if (!match) {
        return res.status(400).json({ error: 'Invalid base64 dataUrl payload' });
      }
      const rawMime = match[1].trim().toLowerCase();
      const base64Body = match[2];
      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
        return res.status(413).json({ error: 'Media exceeds 25MB limit or is empty' });
      }

      const id = `${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
      const isSafeInline = SAFE_INLINE_MIME_RE.test(rawMime);
      const safeMime = isSafeInline ? rawMime : 'application/octet-stream';

      await fs.writeFile(path.join(MEDIA_DIR, `${id}.bin`), buffer);
      await fs.writeFile(
        path.join(MEDIA_DIR, `${id}.meta.json`),
        JSON.stringify({ contentType: safeMime, isAttachment: !isSafeInline, size: buffer.length })
      );

      return res.json({ id, url: `/api/media/${id}` });
    } catch {
      return res.status(500).json({ error: 'Failed to save media' });
    }
  });

  app.get('/api/media/:id', async (req, res) => {
    const id = req.params.id;
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid media ID' });
    }
    try {
      const metaRaw = await fs.readFile(path.join(MEDIA_DIR, `${id}.meta.json`), 'utf8');
      const meta = JSON.parse(metaRaw) as { contentType?: string; isAttachment?: boolean };
      const data = await fs.readFile(path.join(MEDIA_DIR, `${id}.bin`));
      res.setHeader('Content-Type', meta.contentType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      if (meta.isAttachment) {
        res.setHeader('Content-Disposition', 'attachment');
      }
      return res.send(data);
    } catch {
      return res.status(404).json({ error: 'Media not found' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use('/api', createDevPreviewRouter());
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Judmi server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
