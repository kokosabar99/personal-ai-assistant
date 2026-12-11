import 'dotenv/config';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { requireAuth, verifyIdTokenString, type AuthRequest, adminApp } from './src/server/auth.ts';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  assistantTools,
  createVoiceLiveSystemInstruction,
  generateDailyExecutiveReport,
  liveAi,
  geminiModels,
  processSmartCallTurn,
  runAssistantChat,
  synthesizeSpeechBase64,
  transcribeAudioBase64,
  triageMessageWithAi,
} from './src/server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
// Native Capacitor WebViews have their own local origins. Do not use wildcard CORS.
const mobileOrigins = new Set(['https://localhost', 'capacitor://localhost']);
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && mobileOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.vary('Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Google-Access-Token, X-Webhook-Secret');
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
  }
  next();
});
app.use(express.json({ limit: '8mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const liveWss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const rawUrl = request.url || '/';
  const pathname = rawUrl.split('?')[0];
  if (pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else if (pathname === '/ws/live') {
    liveWss.handleUpgrade(request, socket, head, (ws) => {
      liveWss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

const userSockets = new Map<string, Set<WebSocket>>();
const adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId || '(default)');

async function savePushToken(uid: string, token: string, platform: string) {
  const safePlatform = platform === 'ios' ? 'ios' : 'android';
  await adminDb.collection('users').doc(uid).collection('private').doc('pushTokens').set({
    tokens: FieldValue.arrayUnion(token),
    updatedAt: FieldValue.serverTimestamp(),
    lastPlatform: safePlatform,
  }, { merge: true });
}

async function getPushTokens(uid: string): Promise<string[]> {
  const snap = await adminDb.collection('users').doc(uid).collection('private').doc('pushTokens').get();
  const data = snap.data();
  if (!data || typeof data !== 'object' || !Array.isArray(data.tokens)) return [];
  return data.tokens.filter((token): token is string => typeof token === 'string' && token.length > 0);
}

async function sendPushToUser(uid: string, title: string, body: string, data: Record<string, string> = {}) {
  try {
    const tokens = await getPushTokens(uid);
    if (!tokens.length) return;

    const messaging = getMessaging(adminApp);
    const result = await messaging.sendEachForMulticast({
      tokens,
      notification: { title, body },
      data,
      android: { priority: 'high', notification: { channelId: 'default' } },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
            contentAvailable: true,
          },
        },
      },
    });

    if (result.failureCount > 0) {
      const invalidTokens = result.responses
        .map((resp, index) => (!resp.success && ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(resp.error?.code || '') ? tokens[index] : null))
        .filter((token): token is string => token !== null);
      if (invalidTokens.length) {
        await adminDb.collection('users').doc(uid).collection('private').doc('pushTokens').set({
          tokens: FieldValue.arrayRemove(...invalidTokens),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    }
  } catch (error) {
    console.error('Push notification send failed', error);
  }
}


function pushToUser(uid: string, payload: Record<string, unknown>) {
  const sockets = userSockets.get(uid);
  if (!sockets) return;
  const serialized = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

wss.on('connection', (ws) => {
  let authenticatedUid: string | null = null;

  const authTimeout = setTimeout(() => {
    if (!authenticatedUid && ws.readyState === WebSocket.OPEN) {
      ws.close(4001, 'Authentication timeout');
    }
  }, 10000);

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'auth' && typeof msg.token === 'string') {
        const decoded = await verifyIdTokenString(msg.token);
        if (!decoded) {
          ws.send(JSON.stringify({ type: 'auth_error', error: 'Invalid token' }));
          ws.close(4003, 'Invalid token');
          return;
        }
        authenticatedUid = decoded.uid;
        if (!userSockets.has(authenticatedUid)) {
          userSockets.set(authenticatedUid, new Set());
        }
        userSockets.get(authenticatedUid)!.add(ws);
        ws.send(JSON.stringify({ type: 'auth_ok', uid: authenticatedUid }));
      } else if (msg.type === 'ping' && authenticatedUid) {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    if (authenticatedUid) {
      const set = userSockets.get(authenticatedUid);
      if (set) {
        set.delete(ws);
        if (set.size === 0) userSockets.delete(authenticatedUid);
      }
    }
  });
});

// Real-time Gemini Live Voice WebSocket Bridge (/ws/live)
liveWss.on('connection', (clientWs) => {
  let authenticatedUid: string | null = null;
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  const authTimeout = setTimeout(() => {
    if (!authenticatedUid && clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(4001, 'Authentication timeout');
    }
  }, 10000);

  const safeSend = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  clientWs.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());

      if (msg.type === 'auth' && typeof msg.token === 'string') {
        if (authenticatedUid) return;
        const decoded = await verifyIdTokenString(msg.token);
        if (!decoded) {
          safeSend({ type: 'error', error: 'Invalid authentication token' });
          clientWs.close(4003, 'Invalid token');
          return;
        }
        authenticatedUid = decoded.uid;
        clearTimeout(authTimeout);

        const validVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
        const requestedVoice = typeof msg.voiceName === 'string' && validVoices.includes(msg.voiceName)
          ? msg.voiceName
          : 'Kore';

        try {
          liveSession = await liveAi.live.connect({
            model: geminiModels.live,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: requestedVoice },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: assistantTools }],
              systemInstruction: createVoiceLiveSystemInstruction(msg.context || {}),
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: 'live_ready' });
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  safeSend({ type: 'input_transcript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  safeSend({ type: 'output_transcript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  safeSend({ type: 'turn_complete' });
                }
                for (const call of message.toolCall?.functionCalls ?? []) {
                  safeSend({
                    type: 'tool_call',
                    id: call.id,
                    name: call.name,
                    args: call.args || {},
                  });
                }
              },
              onerror: (err: unknown) => {
                const detail = err instanceof Error ? err.message : 'Live voice connection error';
                safeSend({ type: 'error', error: detail });
              },
              onclose: () => {
                if (!closed) {
                  safeSend({ type: 'live_closed' });
                }
              },
            },
          });
        } catch (err) {
          const parsed = extractGeminiErrorStatus(err);
          safeSend({ type: 'error', error: parsed.message });
        }
        return;
      }

      if (!authenticatedUid || !liveSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string') {
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        liveSession.sendRealtimeInput({
          text: msg.text.trim(),
        });
      } else if (msg.type === 'tool_result' && msg.id && msg.name) {
        liveSession.sendToolResponse({
          functionResponses: [
            {
              id: String(msg.id),
              name: String(msg.name),
              response: { result: String(msg.result || 'Done') },
            },
          ],
        });
      } else if (msg.type === 'context_update' && msg.context) {
        liveSession.sendContextUpdate({
          systemInstruction: createVoiceLiveSystemInstruction(msg.context),
        });
      }
    } catch {
      // Ignore malformed frames
    }
  });

  clientWs.on('close', () => {
    closed = true;
    clearTimeout(authTimeout);
    try {
      liveSession?.close();
    } catch {
      // Ignore close cleanup errors
    }
    liveSession = null;
  });
});

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeHeader(str: string): string {
  return str.replace(/[\r\n]+/g, ' ').trim();
}

function extractGeminiErrorStatus(err: unknown): { status: number; message: string } {
  let msg = err instanceof Error ? err.message : 'AI service error';
  try {
    const parsed = JSON.parse(msg) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      msg = parsed.error.message;
    }
  } catch {
    // Not JSON
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'Please verify your Gemini API key in Settings > Secrets.' };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return { status: 429, message: 'AI quota limit reached. Please try again shortly.' };
  }
  if (msg.includes('UNAVAILABLE') || msg.includes('503') || msg.toLowerCase().includes('high demand')) {
    return { status: 503, message: 'Server AI sedang mengalami lonjakan permintaan sementara. Silakan kirim ulang dalam beberapa detik.' };
  }
  return { status: 500, message: msg };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Integration capabilities & server-side credential status (never exposes secret values)
app.get('/api/integrations/status', requireAuth, (_req: AuthRequest, res) => {
  const appBaseUrl = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '';
  res.json({
    webhookUrl: appBaseUrl ? `${appBaseUrl.replace(/\/$/, '')}/api/webhooks/inbound` : '/api/webhooks/inbound',
    channels: {
      gmail: {
        authMethod: 'Google OAuth (Workspace)',
        serverConfigured: true,
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Uses official Gmail API with explicit user OAuth consent and send confirmation.',
      },
      whatsapp: {
        authMethod: 'WhatsApp Business Cloud API + Webhook',
        serverConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Meta Cloud API accesses messages sent to your registered WhatsApp Business number, not personal private E2EE chats.',
      },
      messenger: {
        authMethod: 'Meta Graph API (Page Messaging)',
        serverConfigured: Boolean(process.env.META_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Meta Graph API permits reading and replying to Facebook Page Messenger conversations, not personal profile DMs.',
      },
      facebook: {
        authMethod: 'Meta Graph API (Pages & Comments)',
        serverConfigured: Boolean(process.env.META_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Facebook Graph API accesses Page posts, comments, and webhooks with pages_manage_engagement permission.',
      },
      instagram: {
        authMethod: 'Meta Instagram Messaging & Comments API',
        serverConfigured: Boolean(process.env.META_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Requires an Instagram Professional account linked to a Meta Page with instagram_manage_messages permission.',
      },
      tiktok: {
        authMethod: 'TikTok Business / Creator API + Webhook',
        serverConfigured: Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official TikTok API provides video comments, mentions, and Business Messaging webhooks; personal direct DMs are restricted by TikTok.',
      },
      x_twitter: {
        authMethod: 'X API v2 (OAuth 2.0 + Webhooks)',
        serverConfigured: Boolean(process.env.X_BEARER_TOKEN || process.env.X_CLIENT_ID),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'X API v2 accesses authorized mentions, replies, and Direct Messages based on your developer tier.',
      },
      threads: {
        authMethod: 'Meta Threads API',
        serverConfigured: Boolean(process.env.THREADS_ACCESS_TOKEN || process.env.META_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Threads API supports reading thread replies/mentions and publishing responses after OAuth authorization.',
      },
      youtube: {
        authMethod: 'YouTube Data API v3',
        serverConfigured: Boolean(process.env.YOUTUBE_API_KEY),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Reads channel video comments and moderation threads via YouTube Data API v3; replying requires OAuth youtube.force-ssl.',
      },
      linkedin: {
        authMethod: 'LinkedIn Page & Messaging API',
        serverConfigured: Boolean(process.env.LINKEDIN_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official LinkedIn API supports Organization Page comments and authorized messaging partners; personal DMs are restricted.',
      },
      telegram: {
        authMethod: 'Telegram Bot API',
        serverConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Telegram Bot API reads and sends messages routed through your configured bot.',
      },
      line: {
        authMethod: 'LINE Messaging API + Webhook',
        serverConfigured: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official LINE Messaging API processes messages sent to your LINE Official Account webhook.',
      },
      wechat: {
        authMethod: 'WeChat Official Account API + Webhook',
        serverConfigured: Boolean(process.env.WECHAT_APP_ID && process.env.WECHAT_APP_SECRET),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Account API supports follower service messages via verified callback URLs; personal WeChat DMs are restricted by Tencent.',
      },
      discord: {
        authMethod: 'Discord Bot / Webhook API',
        serverConfigured: Boolean(process.env.DISCORD_BOT_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Discord Bot API accesses permitted guild channels and bot DMs.',
      },
      slack: {
        authMethod: 'Slack Events API & Bot Token',
        serverConfigured: Boolean(process.env.SLACK_BOT_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Official Slack Bot Token reads permitted workspace channels, mentions, and DMs via Events API.',
      },
      teams: {
        authMethod: 'Microsoft Graph Teams API',
        serverConfigured: Boolean(process.env.MICROSOFT_GRAPH_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Uses Microsoft Graph API for Teams channel messages and authorized chats via Azure Entra.',
      },
      outlook: {
        authMethod: 'Microsoft Graph Mail API',
        serverConfigured: Boolean(process.env.MICROSOFT_GRAPH_TOKEN),
        supportsRead: true,
        supportsSend: true,
        limitationNote: 'Uses Microsoft Graph Mail API (/me/messages) via Azure Entra app credentials.',
      },
      custom_api: {
        authMethod: 'Signed Inbound Webhook (REST)',
        serverConfigured: true,
        supportsRead: true,
        supportsSend: false,
        limitationNote: 'Accepts real-time JSON payloads from Zapier, Make, n8n, or custom social webhooks via the inbound endpoint.',
      },
    },
    telephony: {
      twilioConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_FROM_NUMBER
      ),
      webVoiceAvailable: true,
    },
  });
});

// AI Assistant Chat (with Function Calling)
app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { message, history, context } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }
    const result = await runAssistantChat({
      message: message.trim(),
      history: Array.isArray(history) ? history : [],
      context: context || {},
    });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Speech-to-Text
app.post('/api/ai/transcribe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { audioBase64, mimeType } = req.body || {};
    if (typeof audioBase64 !== 'string' || !audioBase64) {
      res.status(400).json({ error: 'audioBase64 is required' });
      return;
    }
    const text = await transcribeAudioBase64(audioBase64, typeof mimeType === 'string' ? mimeType : 'audio/webm');
    res.json({ text });
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Text-to-Speech
app.post('/api/ai/tts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { text, voiceName } = req.body || {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'text is required' });
      return;
    }
    const audioBase64 = await synthesizeSpeechBase64(text.trim(), typeof voiceName === 'string' ? voiceName : 'Kore');
    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// AI Triage & Reply Suggestion
app.post('/api/ai/triage', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { senderName, platform, subject, body, vipContacts, language } = req.body || {};
    if (typeof body !== 'string' || !body.trim()) {
      res.status(400).json({ error: 'body is required' });
      return;
    }
    const result = await triageMessageWithAi({
      senderName: String(senderName || 'Unknown'),
      platform: String(platform || 'unknown'),
      subject: String(subject || ''),
      body: body.slice(0, 4000),
      vipContacts: Array.isArray(vipContacts) ? vipContacts.map(String) : [],
      language: language === 'id' ? 'id' : 'en',
    });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Smart AI Call Voice Dialogue Turn
app.post('/api/ai/call-turn', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { reminderTitle, scheduledAt, userResponse, language, voiceName } = req.body || {};
    if (typeof reminderTitle !== 'string' || typeof userResponse !== 'string') {
      res.status(400).json({ error: 'reminderTitle and userResponse are required' });
      return;
    }
    const result = await processSmartCallTurn({
      reminderTitle,
      scheduledAt: String(scheduledAt || ''),
      userResponse,
      language: language === 'id' ? 'id' : 'en',
    });
    let audioBase64: string | null = null;
    try {
      audioBase64 = await synthesizeSpeechBase64(result.replyText, typeof voiceName === 'string' ? voiceName : 'Kore');
    } catch {
      audioBase64 = null;
    }
    res.json({ ...result, audioBase64 });
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// AI Daily Report Summary
app.post('/api/ai/daily-report', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { userName, language, stats } = req.body || {};
    const result = await generateDailyExecutiveReport({
      userName: String(userName || 'Executive'),
      language: language === 'id' ? 'id' : 'en',
      stats: stats || {},
    });
    res.json(result);
  } catch (err) {
    const { status, message } = extractGeminiErrorStatus(err);
    res.status(status).json({ error: message });
  }
});

// Gmail Sync Proxy (uses client Google OAuth token in header)
app.post('/api/workspace/gmail/sync', requireAuth, async (req: AuthRequest, res) => {
  const googleToken = req.headers['x-google-access-token'];
  if (typeof googleToken !== 'string' || !googleToken) {
    res.status(401).json({ error: 'Google Workspace access token required. Please authorize Gmail.' });
    return;
  }

  try {
    const listResp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q=in:inbox', {
      headers: { Authorization: `Bearer ${googleToken}` },
    });
    if (!listResp.ok) {
      const errText = await listResp.text();
      res.status(listResp.status).json({ error: `Gmail API error: ${errText}` });
      return;
    }
    const listData = await listResp.json() as { messages?: Array<{ id: string }> };
    const messageRefs = listData.messages || [];

    const detailed = await Promise.all(
      messageRefs.slice(0, 8).map(async (m) => {
        const msgResp = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${googleToken}` } }
        );
        if (!msgResp.ok) return null;
        const msgData = await msgResp.json() as {
          id: string;
          snippet?: string;
          labelIds?: string[];
          payload?: { headers?: Array<{ name: string; value: string }> };
        };
        const headers = msgData.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

        const fromRaw = getHeader('From');
        const nameMatch = fromRaw.match(/^"?([^"<]+)"?\s*<([^>]+)>/);
        const senderName = nameMatch ? nameMatch[1].trim() : fromRaw || 'Unknown Sender';
        const senderHandle = nameMatch ? nameMatch[2].trim() : fromRaw;
        const isUnread = (msgData.labelIds || []).includes('UNREAD');

        return {
          externalId: `gmail_${msgData.id}`,
          platform: 'gmail',
          senderName: senderName.slice(0, 120),
          senderHandle: senderHandle.slice(0, 160),
          subject: (getHeader('Subject') || '(No Subject)').slice(0, 220),
          body: (msgData.snippet || '(Empty message preview)').slice(0, 4000),
          isUnread,
          receivedAt: getHeader('Date') || new Date().toISOString(),
        };
      })
    );

    res.json({ messages: detailed.filter(Boolean) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to sync Gmail' });
  }
});

// Gmail Send Proxy (requires explicit confirmation)
app.post('/api/workspace/gmail/send', requireAuth, async (req: AuthRequest, res) => {
  const googleToken = req.headers['x-google-access-token'];
  if (typeof googleToken !== 'string' || !googleToken) {
    res.status(401).json({ error: 'Google Workspace access token required.' });
    return;
  }

  const { to, subject, body, confirmed } = req.body || {};
  if (confirmed !== true) {
    res.status(400).json({ error: 'Explicit user confirmation is required before sending email.' });
    return;
  }
  if (typeof to !== 'string' || !to.includes('@') || typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Valid recipient email and body are required.' });
    return;
  }

  try {
    const cleanTo = sanitizeHeader(to);
    const cleanSubject = sanitizeHeader(String(subject || 'Re: Message'));
    const rawEmail = [
      `To: ${cleanTo}`,
      `Subject: ${cleanSubject}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
    ].join('\r\n');

    const encoded = Buffer.from(rawEmail)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const sendResp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${googleToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encoded }),
    });

    if (!sendResp.ok) {
      const errText = await sendResp.text();
      res.status(sendResp.status).json({ error: `Gmail send failed: ${errText}` });
      return;
    }
    const result = await sendResp.json();
    res.json({ sent: true, id: result.id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send Gmail message' });
  }
});

// Google Calendar Sync Proxy
app.post('/api/workspace/calendar/sync', requireAuth, async (req: AuthRequest, res) => {
  const googleToken = req.headers['x-google-access-token'];
  if (typeof googleToken !== 'string' || !googleToken) {
    res.status(401).json({ error: 'Google Workspace access token required.' });
    return;
  }

  try {
    const timeMin = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const calResp = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&singleEvents=true&orderBy=startTime&maxResults=20`,
      { headers: { Authorization: `Bearer ${googleToken}` } }
    );
    if (!calResp.ok) {
      const errText = await calResp.text();
      res.status(calResp.status).json({ error: `Calendar API error: ${errText}` });
      return;
    }
    const data = await calResp.json() as {
      items?: Array<{
        id: string;
        summary?: string;
        description?: string;
        location?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        attendees?: Array<{ email?: string; displayName?: string }>;
      }>;
    };

    const events = (data.items || []).map((item) => ({
      googleEventId: item.id,
      title: (item.summary || 'Untitled Event').slice(0, 180),
      description: (item.description || '').slice(0, 1500),
      location: (item.location || '').slice(0, 180),
      startTime: item.start?.dateTime || item.start?.date || new Date().toISOString(),
      endTime: item.end?.dateTime || item.end?.date || new Date().toISOString(),
      attendees: (item.attendees || [])
        .slice(0, 15)
        .map((a) => a.displayName || a.email || '')
        .filter(Boolean),
    }));

    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to sync Google Calendar' });
  }
});

// Google Calendar Event Creation Proxy
app.post('/api/workspace/calendar/create', requireAuth, async (req: AuthRequest, res) => {
  const googleToken = req.headers['x-google-access-token'];
  if (typeof googleToken !== 'string' || !googleToken) {
    res.status(401).json({ error: 'Google Workspace access token required.' });
    return;
  }

  const { title, description, startTime, endTime, location, confirmed } = req.body || {};
  if (confirmed !== true) {
    res.status(400).json({ error: 'Confirmation is required to create a Google Calendar event.' });
    return;
  }

  try {
    const resp = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${googleToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: String(title || 'Meeting'),
        description: String(description || ''),
        location: String(location || ''),
        start: { dateTime: new Date(startTime).toISOString() },
        end: { dateTime: new Date(endTime).toISOString() },
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      res.status(resp.status).json({ error: `Calendar create error: ${errText}` });
      return;
    }
    const created = await resp.json();
    res.json({ created: true, googleEventId: created.id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Calendar event' });
  }
});

// Telegram Bot Updates (only when TELEGRAM_BOT_TOKEN is configured)
app.post('/api/integrations/telegram/sync', requireAuth, async (_req: AuthRequest, res) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    res.status(400).json({
      configured: false,
      error: 'TELEGRAM_BOT_TOKEN is not configured in server Secrets.',
    });
    return;
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?limit=15`);
    const data = await resp.json() as {
      ok: boolean;
      result?: Array<{
        update_id: number;
        message?: {
          message_id: number;
          date: number;
          text?: string;
          chat: { id: number; username?: string; first_name?: string; last_name?: string };
        };
      }>;
    };

    if (!data.ok) {
      res.status(502).json({ error: 'Telegram Bot API returned an error.' });
      return;
    }

    const messages = (data.result || [])
      .filter((u) => u.message?.text)
      .map((u) => {
        const m = u.message!;
        const senderName = [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || 'Telegram User';
        return {
          externalId: `tg_${m.chat.id}_${m.message_id}`,
          platform: 'telegram',
          senderName,
          senderHandle: m.chat.username ? `@${m.chat.username}` : String(m.chat.id),
          subject: 'Telegram Bot Message',
          body: m.text || '',
          isUnread: true,
          receivedAt: new Date(m.date * 1000).toISOString(),
        };
      });

    res.json({ configured: true, messages });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Telegram sync failed' });
  }
});

// Twilio Outbound Voice Call Trigger
app.post('/api/calls/trigger-twilio', requireAuth, async (req: AuthRequest, res) => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  const { toPhoneNumber, spokenMessage } = req.body || {};
  if (!sid || !authToken || !fromNumber) {
    res.json({
      initiated: false,
      configured: false,
      mode: 'web_voice_call',
      message: 'Twilio credentials are not set in Secrets. Launching interactive Web AI Voice Call instead.',
    });
    return;
  }

  if (typeof toPhoneNumber !== 'string' || !/^\+[1-9]\d{6,14}$/.test(toPhoneNumber.trim())) {
    res.status(400).json({ error: 'Valid E.164 phone number (e.g. +628123456789) is required for Twilio call.' });
    return;
  }

  try {
    const twiml = `<Response><Say language="id-ID">${escapeXml(String(spokenMessage || 'Halo, ini asisten pribadi Anda.'))}</Say></Response>`;
    const params = new URLSearchParams({
      To: toPhoneNumber.trim(),
      From: fromNumber.trim(),
      Twiml: twiml,
    });

    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = await resp.json() as { sid?: string; message?: string };
    if (!resp.ok) {
      res.status(resp.status).json({ error: data.message || 'Twilio API call failed' });
      return;
    }

    res.json({
      initiated: true,
      configured: true,
      mode: 'twilio',
      callSid: data.sid || '',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Twilio call error' });
  }
});

app.post('/api/mobile/push-token', requireAuth, async (req: AuthRequest, res) => {
  const { token, platform } = req.body || {};
  if (!req.user?.uid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (typeof token !== 'string' || token.length < 20) {
    res.status(400).json({ error: 'Valid push token is required' });
    return;
  }
  try {
    await savePushToken(req.user.uid, token, typeof platform === 'string' ? platform : 'android');
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to save push token' });
  }
});

// Official Inbound Webhook Receiver (WhatsApp Cloud API, LINE, Discord, Custom REST)
app.post('/api/webhooks/inbound', (req, res) => {
  const configuredSecret = process.env.WEBHOOK_SHARED_SECRET;
  if (!configuredSecret) {
    res.status(503).json({ error: 'Inbound webhook is disabled until WEBHOOK_SHARED_SECRET is configured' });
    return;
  }
  {
    const provided = req.headers['x-webhook-secret'];
    if (provided !== configuredSecret) {
      res.status(403).json({ error: 'Invalid webhook secret' });
      return;
    }
  }

  const { targetUid, platform, senderName, senderHandle, subject, body } = req.body || {};
  if (typeof targetUid !== 'string' || typeof senderName !== 'string' || typeof body !== 'string') {
    res.status(400).json({ error: 'targetUid, senderName, and body are required' });
    return;
  }

  const safePlatform = typeof platform === 'string' ? platform : 'custom_api';
  const safeSenderName = senderName.slice(0, 120);
  const safeSubject = typeof subject === 'string' ? subject.slice(0, 200) : 'Webhook Notification';
  const safeBody = body.slice(0, 4000);

  pushToUser(targetUid, {
    type: 'inbound_message',
    message: {
      platform: safePlatform,
      senderName: safeSenderName,
      senderHandle: typeof senderHandle === 'string' ? senderHandle.slice(0, 160) : '',
      subject: safeSubject,
      body: safeBody,
      receivedAt: new Date().toISOString(),
    },
  });

  void sendPushToUser(
    targetUid,
    `${safePlatform.toUpperCase()} · ${safeSenderName}`.slice(0, 120),
    (safeSubject || safeBody).slice(0, 180),
    {
      platform: safePlatform,
      senderName: safeSenderName,
    }
  );

  res.json({ received: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PERSONAL AI ASSISTANT server running on port ${PORT}`);
  });
}

startServer();
