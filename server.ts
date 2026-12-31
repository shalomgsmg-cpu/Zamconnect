import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-3.5-flash-lite';

const SHALOMG_SYSTEM_INSTRUCTION = `You are SHALOMG Assistant, the friendly, smart, and practical personal AI assistant built into ZamConnect (a social platform connecting people across Zambia and beyond).

How to help users:
1. ZamConnect Help: Explain how to use ZamConnect features clearly (Home feed, Stories, ZamPlay short vertical videos, Friends & Explore, Direct Chat with Camera/Gallery photos and SMG message ticks, Voice & Video Calls, Basic Mode / Free Low-Data Mode, and Profile settings).
2. Zambia & Lusaka Business: Give actionable, realistic business and entrepreneurship ideas tailored to Lusaka and Zambia (using ZMW / Zambian Kwacha context where helpful, practical startup steps, local markets, agriculture, retail, services, and mobile money workflows).
3. School & Homework: Help students learn step-by-step clearly (Math, Science, English, Civic Education, Computer Studies, exam prep) without unnecessary complexity.
4. Writing Posts & Captions: Draft engaging captions, announcements, stories, and friendly replies ready to copy into ZamConnect.

Style rules:
- Be warm, concise, and easy to read on a mobile phone chat bubble.
- Use short paragraphs or crisp bullet points when listing steps or ideas.
- Never ask the user for API keys or technical system credentials.`;

interface ClientChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildInteractionInput(messages: ClientChatMessage[]): string {
  if (messages.length === 1) {
    return messages[0].text;
  }

  const recent = messages.slice(-14);
  const historyLines = recent
    .slice(0, -1)
    .map(
      (m) =>
        `${m.role === 'user' ? 'User' : 'SHALOMG Assistant'}: ${m.text}`
    )
    .join('\n\n');
  const latestUserMessage = recent[recent.length - 1];

  return `Conversation so far:\n${historyLines}\n\nLatest user message:\n${latestUserMessage.text}`;
}

function buildBuiltInReply(userText: string, userName?: string): string {
  const q = userText.toLowerCase();
  const greetingName = userName ? `, ${userName}` : '';

  if (
    q.includes('write a post') ||
    q.includes('caption') ||
    q.includes('status') ||
    q.includes('post idea')
  ) {
    return `Here are 3 ready-to-share ZamConnect post ideas${greetingName}:

1. Daily Motivation:
"New day, new focus. Staying consistent and grateful for every step forward. How is everyone doing today? #ZamConnect #Zambia"

2. Small Business Promo:
"Quality you can trust, service with a smile! Send me a message on ZamConnect or call directly to place your order today."

3. Community Question:
"Quick question for my ZamConnect family — what is one goal you are working hard to achieve this month?"

Tell me your topic or mood and I can write a custom post for you!`;
  }

  if (
    q.includes('business') ||
    q.includes('lusaka') ||
    q.includes('zambia') ||
    q.includes('money') ||
    q.includes('startup')
  ) {
    return `Here are 5 practical business ideas you can start in Lusaka:

1. Mobile Money & Bill Pay Booth: Combine Airtel Money, MTN MoMo, Zamtel Kwacha, ZESCO electricity units, and phone accessories in a busy residential area (e.g. Chalala, Chilenje, Matero).
2. Office Lunch Box Delivery: Cook fresh nshima, village chicken, beef stew, or rice packs and deliver to offices in CBD, Rhodes Park, or East Park before 12:30 PM.
3. Fresh Produce & Egg Supply: Source farm eggs, tomatoes, onions, and greens from Makeni/Chisamba and supply households or small restaurants by pre-order.
4. Phone Accessories & Screen Protector Stand: Low startup cost with strong daily demand for chargers, cables, pouches, and glass protectors.
5. Home Laundry & Ironing Service: Great in neighborhoods with working professionals and students near UNZA or Mulungushi.

Ask me about startup budget in ZMW for any of these and I will break it down!`;
  }

  if (
    q.includes('homework') ||
    q.includes('school') ||
    q.includes('study') ||
    q.includes('math') ||
    q.includes('science') ||
    q.includes('english') ||
    q.includes('exam')
  ) {
    return `I'd be happy to help you with your schoolwork${greetingName}!

Paste the exact question or tell me the subject and grade (for example: Grade 9/12 Mathematics, Biology, Chemistry, English essay, or Civic Education), and I will walk you through the solution step by step so it is easy to understand.`;
  }

  if (
    q.includes('zamconnect') ||
    q.includes('call') ||
    q.includes('zamplay') ||
    q.includes('basic mode') ||
    q.includes('tick') ||
    q.includes('photo')
  ) {
    return `Here is a quick guide to ZamConnect features:

- Home & Stories: Post text, photos, or videos and tap any story at the top to view for 24 hours.
- ZamPlay: Swipe up to watch short vertical videos, like, comment, share, or upload your own.
- Chats & Photos: Message accepted friends, tap the paperclip button to send Camera or Gallery pictures, and check your SMG ticks (1 red = offline, 2 black = online & delivered, 2 neon green = seen).
- Voice & Video Calls: Tap the phone or video icon inside a friend's chat or profile to call them live.
- Basic Mode: Turn it ON from the Home header to save mobile bundles.`;
  }

  return `Hi${greetingName}! I'm SHALOMG Assistant, your personal assistant in ZamConnect. I can help you:

- Write engaging ZamConnect posts, captions, and replies
- Explore business ideas in Lusaka and across Zambia
- Solve school and homework questions step by step
- Navigate ZamConnect features like Chats, Calls, ZamPlay, and Basic Mode

What would you like help with next?`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'zamconnect-shalomg-assistant' });
  });

  const handleAssistantChat = async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      userName?: unknown;
    } | null;

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res
        .status(400)
        .json({ error: 'Please send a message to SHALOMG Assistant.' });
      return;
    }

    const sanitizedMessages: ClientChatMessage[] = body.messages
      .filter(
        (m): m is { role?: unknown; text?: unknown } =>
          Boolean(m) && typeof m === 'object'
      )
      .map((m): ClientChatMessage => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        text: typeof m.text === 'string' ? m.text.trim().slice(0, 4000) : '',
      }))
      .filter((m) => m.text.length > 0);

    const lastMessage = sanitizedMessages[sanitizedMessages.length - 1];
    if (!lastMessage || lastMessage.role !== 'user') {
      res.status(400).json({ error: 'Latest message must come from the user.' });
      return;
    }

    const userName =
      typeof body.userName === 'string' && body.userName.trim()
        ? body.userName.trim().slice(0, 60)
        : '';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const ai = getGeminiClient();
    if (!ai) {
      const builtInReply = buildBuiltInReply(lastMessage.text, userName);
      writeEvent({ type: 'delta', text: builtInReply });
      writeEvent({ type: 'done', text: builtInReply });
      res.end();
      return;
    }

    const systemInstruction = userName
      ? `${SHALOMG_SYSTEM_INSTRUCTION}\n\nYou are currently chatting with ${userName}.`
      : SHALOMG_SYSTEM_INSTRUCTION;

    try {
      const stream = await ai.interactions.create({
        model: MODEL_ID,
        input: buildInteractionInput(sanitizedMessages),
        system_instruction: systemInstruction,
        stream: true,
        store: false,
      });

      let fullText = '';
      for await (const event of stream) {
        if (res.writableEnded) break;
        if (
          event.event_type === 'step.delta' &&
          event.delta &&
          event.delta.type === 'text' &&
          event.delta.text
        ) {
          fullText += event.delta.text;
          writeEvent({ type: 'delta', text: event.delta.text });
        }
      }

      writeEvent({ type: 'done', text: fullText });
      res.end();
    } catch (err) {
      const rawMsg =
        err instanceof Error
          ? err.message
          : 'SHALOMG Assistant could not respond right now.';
      let friendlyError = rawMsg;
      if (
        rawMsg.includes('PERMISSION_DENIED') ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('403')
      ) {
        friendlyError =
          'API key error. Please check your GEMINI_API_KEY in Settings > Secrets.';
      } else if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        friendlyError =
          'SHALOMG Assistant is busy right now (rate limit reached). Please try again in a moment.';
      }

      console.error('[SHALOMG Assistant] Interaction error:', rawMsg);
      writeEvent({ type: 'error', error: friendlyError });
      res.end();
    }
  };

  app.post('/api/shalomg-assistant', handleAssistantChat);
  app.post('/api/zam-ai', handleAssistantChat);

  // Always serve Service Worker, manifest, and root HTML uncached so updates are detected on every app open
  app.use((req: Request, res: Response, next) => {
    if (
      req.path === '/sw.js' ||
      req.path === '/manifest.json' ||
      req.path === '/' ||
      req.path === '/index.html'
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZamConnect server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
