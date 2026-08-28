// Univo storage layer.
// Uses Supabase (free Postgres) when SUPABASE_URL + SUPABASE_ANON_KEY are set,
// otherwise falls back to the local data.json file so the demo keeps working.

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const useSupabase = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

let supabase = null;
if (useSupabase) {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

const DATA_FILE = path.join(__dirname, 'data.json');

// ---------- local file helpers (fallback) ----------
function loadFile() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return { users: d.users || [], chats: d.chats || {}, userIdCounter: d.userIdCounter || 1 };
    }
  } catch (e) { console.error('loadData error', e.message); }
  return { users: [], chats: {}, userIdCounter: 1 };
}

const _file = loadFile();
let fileUsers = _file.users;
let fileChats = _file.chats;
let fileUserIdCounter = _file.userIdCounter;

function saveFile() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: fileUsers, chats: fileChats, userIdCounter: fileUserIdCounter }, null, 2));
  } catch (e) { console.error('saveData error', e.message); }
}

// ---------- public API (async, uniform regardless of backend) ----------

async function findUserByEmail(email) {
  if (useSupabase) {
    const { data, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
    if (error) throw error;
    return data || null;
  }
  return fileUsers.find(u => u.email === email) || null;
}

async function findUserById(id) {
  if (useSupabase) {
    const { data, error } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data || null;
  }
  return fileUsers.find(u => u.id === id) || null;
}

function mapUserRow(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    language: row.language,
    createdAt: row.created_at,
  };
}

async function createUser({ name, email, passwordHash, language }) {
  if (useSupabase) {
    const id = Date.now().toString();
    const createdAt = new Date().toISOString();
    const { data, error } = await supabase.from('users').insert({
      id, name, email, password_hash: passwordHash, language, created_at: createdAt,
    }).select().single();
    if (error) throw error;
    return mapUserRow(data);
  }
  const user = { id: String(fileUserIdCounter++), name, email, passwordHash, language, createdAt: new Date().toISOString() };
  fileUsers.push(user);
  fileChats[user.id] = [];
  saveFile();
  return user;
}

async function updateUserLanguage(id, language) {
  if (useSupabase) {
    const { data, error } = await supabase.from('users').update({ language }).eq('id', id).select().single();
    if (error) throw error;
    return mapUserRow(data);
  }
  const user = fileUsers.find(u => u.id === id);
  if (user) { user.language = language; saveFile(); }
  return user;
}

// ---------- chats ----------
function parseMessages(row) {
  let msgs = row.messages;
  if (typeof msgs === 'string') { try { msgs = JSON.parse(msgs); } catch { msgs = []; } }
  return Array.isArray(msgs) ? msgs : [];
}

function mapChatRow(row) {
  return {
    id: row.id,
    title: row.title,
    messages: parseMessages(row),
    createdAt: row.created_at || row.createdAt,
  };
}

async function getChats(userId) {
  if (useSupabase) {
    const { data, error } = await supabase.from('chats').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(mapChatRow);
  }
  return [...(fileChats[userId] || [])].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function getChat(userId, chatId) {
  if (useSupabase) {
    const { data, error } = await supabase.from('chats').select('*').eq('id', chatId).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data ? mapChatRow(data) : null;
  }
  return (fileChats[userId] || []).find(c => c.id === chatId) || null;
}

async function createChat(userId, title) {
  if (useSupabase) {
    const id = Date.now().toString();
    const createdAt = new Date().toISOString();
    const { data, error } = await supabase.from('chats').insert({
      id, user_id: userId, title: title || 'New conversation', messages: [], created_at: createdAt,
    }).select().single();
    if (error) throw error;
    return mapChatRow(data);
  }
  const chat = { id: Date.now().toString(), title: title || 'New conversation', messages: [], createdAt: new Date().toISOString() };
  (fileChats[userId] || (fileChats[userId] = [])).unshift(chat);
  saveFile();
  return chat;
}

async function updateChat(userId, chatId, patch) {
  if (useSupabase) {
    const updates = {};
    if (patch.title !== undefined) updates.title = patch.title;
    if (patch.messages !== undefined) updates.messages = patch.messages;
    if (Object.keys(updates).length === 0) return;
    const { data, error } = await supabase.from('chats').update(updates).eq('id', chatId).eq('user_id', userId).select().single();
    if (error) throw error;
    return mapChatRow(data);
  }
  const chat = (fileChats[userId] || []).find(c => c.id === chatId);
  if (chat) {
    if (patch.title !== undefined) chat.title = patch.title;
    if (patch.messages !== undefined) chat.messages = patch.messages;
    saveFile();
  }
  return chat;
}

async function deleteChat(userId, chatId) {
  if (useSupabase) {
    const { error } = await supabase.from('chats').delete().eq('id', chatId).eq('user_id', userId);
    if (error) throw error;
    return;
  }
  fileChats[userId] = (fileChats[userId] || []).filter(c => c.id !== chatId);
  saveFile();
}

module.exports = {
  useSupabase,
  findUserByEmail,
  findUserById,
  createUser,
  updateUserLanguage,
  getChats,
  getChat,
  createChat,
  updateChat,
  deleteChat,
};
