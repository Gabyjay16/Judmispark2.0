import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const MEDIA_DIR = path.resolve(process.cwd(), '.judmi_media');
const FAPSHI_ORDERS_FILE = path.join(MEDIA_DIR, 'fapshi_orders.json');
const ALLOWED_FAPSHI_BASES = new Set(['https://live.fapshi.com', 'https://sandbox.fapshi.com']);

interface FapshiOrderRecord {
  transId: string;
  externalId: string;
  userId: string;
  walletId: string;
  amountCfa: number;
  medium?: string;
  mode: 'direct_pay' | 'hosted_checkout';
  link?: string;
  status: string;
  credited: boolean;
  financialTransId?: string;
  createdAt: string;
  confirmedAt?: string;
}

function getFapshiBaseUrl(): string {
  const raw = (process.env.FAPSHI_BASE_URL || 'https://live.fapshi.com').trim().replace(/\/+$/, '');
  return ALLOWED_FAPSHI_BASES.has(raw) ? raw : 'https://live.fapshi.com';
}

function getFapshiCredentials(): { apiuser: string; apikey: string } | null {
  const apiuser = (process.env.FAPSHI_API_USER || '').trim();
  const apikey = (process.env.FAPSHI_API_KEY || '').trim();
  if (!apiuser || !apikey) return null;
  return { apiuser, apikey };
}

function sanitizeCameroonPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length === 12) digits = digits.slice(3);
  if (!/^6\d{8}$/.test(digits)) return null;
  return digits;
}

function isSafeFapshiCheckoutLink(link: unknown): link is string {
  if (typeof link !== 'string') return false;
  try {
    const parsed = new URL(link);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'fapshi.com' || parsed.hostname.endsWith('.fapshi.com'))
    );
  } catch {
    return false;
  }
}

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

  // ======================== FAPSHI COLLECTION PROXY ========================
  const fapshiOrders = new Map<string, FapshiOrderRecord>();
  try {
    const rawOrders = await fs.readFile(FAPSHI_ORDERS_FILE, 'utf8');
    const parsedOrders = JSON.parse(rawOrders) as FapshiOrderRecord[];
    if (Array.isArray(parsedOrders)) {
      parsedOrders.forEach((o) => {
        if (o && typeof o.transId === 'string') {
          fapshiOrders.set(o.transId, o);
        }
      });
    }
  } catch {
    // No existing orders file yet
  }

  const persistFapshiOrders = async () => {
    try {
      const list = Array.from(fapshiOrders.values()).slice(-500);
      await fs.writeFile(FAPSHI_ORDERS_FILE, JSON.stringify(list, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist Fapshi orders:', err);
    }
  };

  const TRANS_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

  app.get('/api/fapshi/config', (_req, res) => {
    const creds = getFapshiCredentials();
    const base = getFapshiBaseUrl();
    res.json({
      configured: Boolean(creds),
      environment: base.includes('sandbox') ? 'sandbox' : 'live'
    });
  });

  app.post('/api/fapshi/direct-pay', async (req, res) => {
    const creds = getFapshiCredentials();
    if (!creds) {
      return res.status(503).json({
        error:
          'Fapshi live credentials are not configured on the server. Add FAPSHI_API_USER and FAPSHI_API_KEY in Settings -> Secrets.'
      });
    }

    const rawAmount = Number(req.body?.amount);
    const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) : 0;
    if (amount < 500 || amount > 5_000_000) {
      return res.status(400).json({ error: 'Amount must be between 500 and 5,000,000 CFA.' });
    }

    const phone = sanitizeCameroonPhone(req.body?.phone);
    if (!phone) {
      return res.status(400).json({
        error: 'Enter a valid 9-digit Cameroon Mobile Money number starting with 6 (e.g. 671234567).'
      });
    }

    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim().slice(0, 80) : '';
    const walletId = typeof req.body?.walletId === 'string' ? req.body.walletId.trim().slice(0, 80) : '';
    if (!userId || !walletId) {
      return res.status(400).json({ error: 'Missing userId or walletId.' });
    }

    const mediumRaw = typeof req.body?.medium === 'string' ? req.body.medium.trim().toLowerCase() : '';
    const medium =
      mediumRaw === 'mobile money' || mediumRaw === 'orange money' ? mediumRaw : undefined;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : undefined;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : undefined;
    const externalId = `judmi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    try {
      const fapshiRes = await fetch(`${getFapshiBaseUrl()}/direct-pay`, {
        method: 'POST',
        headers: {
          apiuser: creds.apiuser,
          apikey: creds.apikey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount,
          phone,
          ...(medium ? { medium } : {}),
          ...(name ? { name } : {}),
          ...(email ? { email } : {}),
          userId,
          externalId,
          message: `Judmi Wallet Topup (${walletId})`
        })
      });

      const data = (await fapshiRes.json().catch(() => ({}))) as Record<string, any>;
      if (!fapshiRes.ok || !data?.transId) {
        return res.status(fapshiRes.status >= 400 ? fapshiRes.status : 502).json({
          error: data?.message || 'Fapshi Direct Pay request could not be completed.',
          canFallbackToCheckout: true
        });
      }

      const transId = String(data.transId);
      fapshiOrders.set(transId, {
        transId,
        externalId,
        userId,
        walletId,
        amountCfa: amount,
        medium,
        mode: 'direct_pay',
        status: String(data.status || 'CREATED'),
        credited: false,
        createdAt: new Date().toISOString()
      });
      await persistFapshiOrders();

      return res.json({
        ok: true,
        transId,
        status: String(data.status || 'CREATED'),
        message: data.message || 'Payment prompt sent to your phone.',
        dateInitiated: data.dateInitiated
      });
    } catch (err) {
      console.error('Fapshi direct-pay error:', err);
      return res.status(502).json({
        error: 'Unable to reach Fapshi servers right now. Please try again.',
        canFallbackToCheckout: true
      });
    }
  });

  app.post('/api/fapshi/initiate-pay', async (req, res) => {
    const creds = getFapshiCredentials();
    if (!creds) {
      return res.status(503).json({
        error:
          'Fapshi live credentials are not configured on the server. Add FAPSHI_API_USER and FAPSHI_API_KEY in Settings -> Secrets.'
      });
    }

    const rawAmount = Number(req.body?.amount);
    const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) : 0;
    if (amount < 500 || amount > 5_000_000) {
      return res.status(400).json({ error: 'Amount must be between 500 and 5,000,000 CFA.' });
    }

    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim().slice(0, 80) : '';
    const walletId = typeof req.body?.walletId === 'string' ? req.body.walletId.trim().slice(0, 80) : '';
    if (!userId || !walletId) {
      return res.status(400).json({ error: 'Missing userId or walletId.' });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : undefined;
    const externalId = `judmi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const appOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    const safeHost = req.get('host');
    const baseRedirect =
      appOrigin && /^https?:\/\//i.test(appOrigin)
        ? appOrigin
        : safeHost
          ? `${req.protocol}://${safeHost}`
          : '';
    const redirectUrl = baseRedirect ? `${baseRedirect}/?tab=wallet&fapshi_ref=${externalId}` : undefined;

    try {
      const fapshiRes = await fetch(`${getFapshiBaseUrl()}/initiate-pay`, {
        method: 'POST',
        headers: {
          apiuser: creds.apiuser,
          apikey: creds.apikey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount,
          ...(email ? { email } : {}),
          ...(redirectUrl ? { redirectUrl } : {}),
          userId,
          externalId,
          message: `Judmi Wallet Topup (${walletId})`
        })
      });

      const data = (await fapshiRes.json().catch(() => ({}))) as Record<string, any>;
      if (!fapshiRes.ok || !data?.transId || !isSafeFapshiCheckoutLink(data?.link)) {
        return res.status(fapshiRes.status >= 400 ? fapshiRes.status : 502).json({
          error: data?.message || 'Unable to generate Fapshi checkout link.'
        });
      }

      const transId = String(data.transId);
      fapshiOrders.set(transId, {
        transId,
        externalId,
        userId,
        walletId,
        amountCfa: amount,
        mode: 'hosted_checkout',
        link: data.link,
        status: String(data.status || 'CREATED'),
        credited: false,
        createdAt: new Date().toISOString()
      });
      await persistFapshiOrders();

      return res.json({
        ok: true,
        transId,
        link: data.link,
        status: String(data.status || 'CREATED'),
        message: data.message || 'Fapshi checkout link created.'
      });
    } catch (err) {
      console.error('Fapshi initiate-pay error:', err);
      return res.status(502).json({
        error: 'Unable to reach Fapshi servers right now. Please try again.'
      });
    }
  });

  const verifyAndReconcileFapshiTransaction = async (
    transId: string,
    callerUserId?: string
  ): Promise<{
    httpStatus: number;
    body: Record<string, unknown>;
  }> => {
    const creds = getFapshiCredentials();
    if (!creds) {
      return {
        httpStatus: 503,
        body: { error: 'Fapshi live credentials are not configured on the server.' }
      };
    }

    if (!TRANS_ID_RE.test(transId)) {
      return { httpStatus: 400, body: { error: 'Invalid transaction ID.' } };
    }

    const order = fapshiOrders.get(transId);
    if (callerUserId && order && order.userId !== callerUserId) {
      return { httpStatus: 403, body: { error: 'Transaction does not belong to this user.' } };
    }

    try {
      const fapshiRes = await fetch(
        `${getFapshiBaseUrl()}/payment-status/${encodeURIComponent(transId)}`,
        {
          method: 'GET',
          headers: {
            apiuser: creds.apiuser,
            apikey: creds.apikey
          }
        }
      );
      const data = (await fapshiRes.json().catch(() => ({}))) as Record<string, any>;
      if (!fapshiRes.ok) {
        return {
          httpStatus: fapshiRes.status >= 400 ? fapshiRes.status : 502,
          body: { error: data?.message || 'Unable to verify Fapshi transaction status.' }
        };
      }

      const status = String(data.status || 'PENDING').toUpperCase();
      const confirmedAmount = Number(data.amount) || order?.amountCfa || 0;
      const financialTransId =
        typeof data.financialTransId === 'string' ? data.financialTransId : undefined;
      const medium = typeof data.medium === 'string' ? data.medium : order?.medium;
      const fapshiOwnerId = typeof data.userId === 'string' ? data.userId.trim() : '';

      if (callerUserId && !order && fapshiOwnerId && fapshiOwnerId !== callerUserId) {
        return {
          httpStatus: 403,
          body: { error: 'Transaction does not belong to this user.' }
        };
      }

      if (status === 'SUCCESSFUL' && confirmedAmount >= 500) {
        if (order && !order.credited) {
          order.credited = true;
          order.status = 'SUCCESSFUL';
          order.financialTransId = financialTransId;
          order.confirmedAt = new Date().toISOString();
          fapshiOrders.set(transId, order);
          await persistFapshiOrders();
          sendToUser(order.userId, {
            type: 'fapshi:payment_confirmed',
            transId,
            amountCfa: confirmedAmount,
            medium,
            financialTransId
          });
          return {
            httpStatus: 200,
            body: {
              ok: true,
              transId,
              status,
              shouldCredit: true,
              alreadyCredited: false,
              amountCfa: confirmedAmount,
              medium,
              financialTransId
            }
          };
        }

        if (!order) {
          // Record unknown transId as credited to prevent future replay
          fapshiOrders.set(transId, {
            transId,
            externalId: typeof data.externalId === 'string' ? data.externalId : transId,
            userId: fapshiOwnerId || callerUserId || '',
            walletId: '',
            amountCfa: confirmedAmount,
            medium,
            mode: 'hosted_checkout',
            status: 'SUCCESSFUL',
            credited: true,
            financialTransId,
            createdAt: new Date().toISOString(),
            confirmedAt: new Date().toISOString()
          });
          await persistFapshiOrders();
          return {
            httpStatus: 200,
            body: {
              ok: true,
              transId,
              status,
              shouldCredit: true,
              alreadyCredited: false,
              amountCfa: confirmedAmount,
              medium,
              financialTransId
            }
          };
        }

        return {
          httpStatus: 200,
          body: {
            ok: true,
            transId,
            status,
            shouldCredit: false,
            alreadyCredited: true,
            amountCfa: confirmedAmount,
            medium,
            financialTransId
          }
        };
      }

      if (order) {
        order.status = status;
        fapshiOrders.set(transId, order);
        await persistFapshiOrders();
      }

      return {
        httpStatus: 200,
        body: {
          ok: true,
          transId,
          status,
          shouldCredit: false,
          amountCfa: confirmedAmount,
          medium
        }
      };
    } catch (err) {
      console.error('Fapshi payment-status error:', err);
      return {
        httpStatus: 502,
        body: { error: 'Unable to check payment status with Fapshi.' }
      };
    }
  };

  app.get('/api/fapshi/status/:transId', async (req, res) => {
    const transId = String(req.params.transId || '').trim();
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : undefined;
    const result = await verifyAndReconcileFapshiTransaction(transId, userId);
    return res.status(result.httpStatus).json(result.body);
  });

  app.post('/api/fapshi/webhook', async (req, res) => {
    const transId = typeof req.body?.transId === 'string' ? req.body.transId.trim() : '';
    if (!TRANS_ID_RE.test(transId)) {
      return res.status(400).json({ error: 'Invalid transId in webhook payload.' });
    }
    const result = await verifyAndReconcileFapshiTransaction(transId);
    return res.status(result.httpStatus === 503 ? 503 : 200).json({ received: true });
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
