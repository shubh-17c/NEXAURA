require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const fs = require('fs');
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'univo-dev-secret-change-me';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const DATA_FILE = path.join(__dirname, 'data.json');
function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return { users: d.users || [], chats: d.chats || {}, userIdCounter: d.userIdCounter || 1 };
    }
  } catch(e){ console.error('loadData error', e.message); }
  return { users: [], chats: {}, userIdCounter: 1 };
}
function saveData() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify({ users, chats, userIdCounter }, null, 2)); } catch(e){ console.error('saveData error', e.message); }
}
const _loaded = loadData();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// --- Persistent stores (JSON file - survives restarts) ---
const users = _loaded.users; // { id, name, email, passwordHash, language, createdAt }
const chats = _loaded.chats; // userId -> [{ id, title, messages: [{role, content, timestamp}], createdAt }]
let userIdCounter = _loaded.userIdCounter;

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
  const { name, email, password, language } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  if (users.find(u => u.email === email)) return res.status(409).json({ error: 'Email already registered' });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: String(userIdCounter++), name: name || email.split('@')[0], email, passwordHash, language: language || 'en', createdAt: new Date().toISOString() };
  users.push(user);
  chats[user.id] = [];
  saveData();
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name, language: user.language }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, language: user.language } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name, language: user.language }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, language: user.language } });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json({ id: user.id, name: user.name, email: user.email, language: user.language });
});

app.put('/api/user/language', authMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  user.language = req.body.language || 'en';
  saveData();
  res.json({ language: user.language });
});

// --- Chats ---
app.get('/api/chats', authMiddleware, (req, res) => {
  res.json(chats[req.user.id] || []);
});

app.post('/api/chats', authMiddleware, (req, res) => {
  const list = chats[req.user.id] || (chats[req.user.id] = []);
  const chat = { id: Date.now().toString(), title: req.body.title || 'New conversation', messages: [], createdAt: new Date().toISOString() };
  list.unshift(chat);
  saveData();
  res.json(chat);
});

app.get('/api/chats/:id', authMiddleware, (req, res) => {
  const chat = (chats[req.user.id] || []).find(c => c.id === req.params.id);
  if (!chat) return res.status(404).json({ error: 'Not found' });
  res.json(chat);
});

app.post('/api/chats/:id/messages', authMiddleware, (req, res) => {
  const chat = (chats[req.user.id] || []).find(c => c.id === req.params.id);
  if (!chat) return res.status(404).json({ error: 'Not found' });
  chat.messages.push(req.body);
  if (chat.messages.length === 1 && req.body.role === 'user') {
    chat.title = req.body.content.slice(0, 40);
  }
  saveData();
  res.json(chat);
});

app.delete('/api/chats/:id', authMiddleware, (req, res) => {
  chats[req.user.id] = (chats[req.user.id] || []).filter(c => c.id !== req.params.id);
  saveData();
  res.json({ ok: true });
});
app.put('/api/chats/:id', authMiddleware, (req, res) => {
  const chat = (chats[req.user.id] || []).find(c => c.id === req.params.id);
  if (!chat) return res.status(404).json({ error: 'Not found' });
  if (req.body.title) chat.title = req.body.title.slice(0,60);
  saveData();
  res.json(chat);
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

app.listen(PORT, () => console.log(`Univo server running on http://localhost:${PORT} ${GEMINI_API_KEY ? '(Gemini enabled)' : '(mock mode - set GEMINI_API_KEY)'}`));
