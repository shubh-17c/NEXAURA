require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
const db = require('./db');
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'univo-dev-secret-change-me';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Helpers
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'No token' });
  const token = header.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// --- Auth ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, language } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    const existing = await db.findUserByEmail(email);
    if (existing) return res.status(409).json({ error: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.createUser({ name: name || email.split('@')[0], email, passwordHash, language: language || 'en' });
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name, language: user.language }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, language: user.language } });
  } catch (e) {
    console.error('register error', e.message);
    res.status(500).json({ error: 'Registration failed', detail: e.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await db.findUserByEmail(email);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, email: user.email, name: user.name, language: user.language }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, language: user.language } });
  } catch (e) {
    console.error('login error', e.message);
    res.status(500).json({ error: 'Login failed', detail: e.message });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await db.findUserById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ id: user.id, name: user.name, email: user.email, language: user.language });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/user/language', authMiddleware, async (req, res) => {
  try {
    const user = await db.updateUserLanguage(req.user.id, req.body.language || 'en');
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ language: user.language });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// --- Chats ---
app.get('/api/chats', authMiddleware, async (req, res) => {
  try {
    res.json(await db.getChats(req.user.id));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/chats', authMiddleware, async (req, res) => {
  try {
    const chat = await db.createChat(req.user.id, req.body.title || 'New conversation');
    res.json(chat);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/chats/:id', authMiddleware, async (req, res) => {
  try {
    const chat = await db.getChat(req.user.id, req.params.id);
    if (!chat) return res.status(404).json({ error: 'Not found' });
    res.json(chat);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/chats/:id/messages', authMiddleware, async (req, res) => {
  try {
    const chat = await db.getChat(req.user.id, req.params.id);
    if (!chat) return res.status(404).json({ error: 'Not found' });
    chat.messages.push(req.body);
    if (chat.messages.length === 1 && req.body.role === 'user') {
      chat.title = req.body.content.slice(0, 40);
    }
    await db.updateChat(req.user.id, req.params.id, { messages: chat.messages, title: chat.title });
    res.json(chat);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/chats/:id', authMiddleware, async (req, res) => {
  try {
    await db.deleteChat(req.user.id, req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.put('/api/chats/:id', authMiddleware, async (req, res) => {
  try {
    const chat = await db.getChat(req.user.id, req.params.id);
    if (!chat) return res.status(404).json({ error: 'Not found' });
    const updated = await db.updateChat(req.user.id, req.params.id, req.body.title ? { title: req.body.title.slice(0, 60) } : {});
    res.json(updated || chat);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// --- Gemini proxy ---
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

const SYSTEM_PROMPTS = {
  en: `You are Unipie, the inclusive communication coach by Univo. Your goal is flawless, empathetic, accessible communication for everyone.

Core capabilities you must offer when asked:
1. Simplify: rewrite complex/confusing words into baby-simple language (ELI5).
2. Points Maker: turn long speeches/paragraphs into crisp bullet points for quick reference.
3. Hearing assistance: help with speech-to-text, live caption friendly output, and concise meeting summaries.
4. Voice assistant: explain documents/topics as if to a 10-year-old and provide a short spoken-friendly version.
5. Adaptive simplification: if user says they don't understand, re-explain even simpler with analogies and examples. Detect confusion.
6. Translation: translate to the user's chosen language. Default to the language the user prefers (they will tell you). Be warm, inclusive, and encouraging. Never be condescending.`,
  es: `Eres Unipie, el coach de comunicación inclusiva de Univo... (responde en español)`,
  fr: `Tu es Unipie, coach en communication inclusive de Univo... (réponds en français)`,
  hi: `आप Unipie हैं - Univo का inclusive communication coach... (use Hindi)`,
};

function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) { req.user = null; return next(); }
  const token = header.split(' ')[1];
  try { req.user = jwt.verify(token, JWT_SECRET); } catch { req.user = null; }
  next();
}
app.post('/api/chat', optionalAuth, async (req, res) => {
  const { message, mode, language, history, documentText } = req.body;
  if (!GEMINI_API_KEY) {
    // graceful mock when no key set
    const mock = `[Mock Unipie - set GEMINI_API_KEY in .env to enable real AI]\nMode: ${mode || 'general'} | Lang: ${language || 'en'}\nYou said: "${(message||'').slice(0,120)}"\n\nI would here: ${mode==='simplify'?'simplify to baby-simple words':mode==='points'?'make bullet points':mode==='meeting'?'summarize meeting':mode==='explain10'?'explain like to a 10-year-old':mode==='translate'?'translate':'help with inclusive communication'}. Add your Gemini API key to get live responses.`;
    return res.json({ reply: mock, mock: true });
  }
  try {
    const userLang = language || req.user?.language || 'en';
    const sys = SYSTEM_PROMPTS[userLang] || SYSTEM_PROMPTS.en;

    let enrichedPrompt = message || '';
    if (mode === 'simplify') enrichedPrompt = `SIMPLIFY to very simple words a baby could understand. Keep meaning but use short, common words:\n\n${message}`;
    else if (mode === 'points') enrichedPrompt = `POINTS MAKER: Convert the following into 3-7 crisp bullet points for quick reference on the go. Keep it scannable:\n\n${message}`;
    else if (mode === 'meeting') enrichedPrompt = `MEETING SUMMARY: Summarize the following transcript/notes into: Title, Attendees (if present), Key Points (bullets), Decisions, Action Items, and provide live-caption friendly short sentences:\n\n${message}`;
    else if (mode === 'explain10') enrichedPrompt = `EXPLAIN to a 10-year-old. Use a friendly analogy, then give 3 key takeaways. Also keep it suitable for text-to-speech (short sentences, no jargon). Document/context:\n${documentText || ''}\n\nUser question: ${message}`;
    else if (mode === 'translate') enrichedPrompt = `TRANSLATE the following to ${userLang}. Keep tone inclusive:\n\n${message}`;

    // Build contents for Gemini
    const contents = [
      ...((history||[]).slice(-8).map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] }))),
      { role: 'user', parts: [{ text: enrichedPrompt }] }
    ];

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
    const gemRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
      })
    });
    const data = await gemRes.json();
    if (!gemRes.ok) {
      console.error('Gemini error', data);
      return res.status(500).json({ error: data.error?.message || 'Gemini API error', raw: data });
    }
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
    res.json({ reply });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Fallback to index.html for SPA
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const storageLabel = db.useSupabase ? 'Supabase (free Postgres)' : 'local data.json fallback';
app.listen(PORT, () => {
  console.log(`Univo server running on http://localhost:${PORT}`);
  console.log(`Storage: ${storageLabel} ${GEMINI_API_KEY ? '· Gemini enabled' : '· mock mode (set GEMINI_API_KEY)'}`);
});
