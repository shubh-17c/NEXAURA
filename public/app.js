// Univo app.js
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let token = localStorage.getItem('univo_token') || '';
let currentUser = null;
let currentChatId = null;
let currentMode = 'simplify';
let coachLang = localStorage.getItem('univo_lang') || 'en';

$('#langSelect') && ($('#langSelect').value = coachLang);
$('#coachLang') && ($('#coachLang').value = coachLang);
$('#authLang') && ($('#authLang').value = coachLang);
updateLangLabel();

function updateLangLabel(){
  const names = {en:'English', es:'Español', fr:'Français', hi:'हिन्दी', de:'Deutsch', ar:'العربية', ja:'日本語'};
  const el = $('#coachLangLabel'); if(el) el.textContent = names[coachLang] || coachLang;
}

function revealOnScroll(){
  const io = new IntersectionObserver(entries=>{
    entries.forEach(e=>{ if(e.isIntersecting) e.target.classList.add('in') })
  }, {threshold:.12});
  $$('.reveal').forEach(el=>io.observe(el));
}
revealOnScroll();

// Nav
$('#mobileMenu')?.addEventListener('click', ()=> $('#mobileNav').classList.toggle('hidden'));
$('#langSelect')?.addEventListener('change', e=>{ coachLang=e.target.value; localStorage.setItem('univo_lang', coachLang); $('#coachLang').value=coachLang; updateLangLabel(); if(token) saveLang(); });
$('#langSelectM')?.addEventListener('change', e=>{ coachLang=e.target.value; localStorage.setItem('univo_lang', coachLang); updateLangLabel(); });
$('#coachLang')?.addEventListener('change', e=>{ coachLang=e.target.value; localStorage.setItem('univo_lang', coachLang); $('#langSelect').value=coachLang; updateLangLabel(); if(token) saveLang(); });

async function saveLang(){
  try{ await fetch('/api/user/language', {method:'PUT', headers:{'Content-Type':'application/json','Authorization':'Bearer '+token}, body:JSON.stringify({language:coachLang})}); }catch{}
}

// Auth modal
const authModal = $('#authModal');
let authMode = 'login';
function openAuth(mode='login'){ authMode=mode; authModal.classList.remove('hidden'); setAuthTab(); }
function closeAuth(){ authModal.classList.add('hidden'); $('#authMsg').textContent=''; }
function setAuthTab(){
  $('#tabLogin').className = authMode==='login' ? 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-black' : 'px-5 py-2 rounded-full text-sm font-semibold opacity-60';
  $('#tabRegister').className = authMode==='register' ? 'px-5 py-2 rounded-full text-sm font-semibold bg-white text-black' : 'px-5 py-2 rounded-full text-sm font-semibold opacity-60';
  $('#authName').classList.toggle('hidden', authMode==='login');
  $('#authTitle').textContent = authMode==='login' ? 'Welcome back' : 'Create your Univo account';
}
$('#tabLogin')?.addEventListener('click', ()=>{authMode='login'; setAuthTab()});
$('#tabRegister')?.addEventListener('click', ()=>{authMode='register'; setAuthTab()});
$$('.openAuth').forEach(b=> b.addEventListener('click', ()=> openAuth('register')));
$('#signInBtn')?.addEventListener('click', ()=> openAuth('login'));
$('#closeAuth')?.addEventListener('click', closeAuth);
authModal?.addEventListener('click', e=>{ if(e.target===authModal || e.target===authModal.firstElementChild) closeAuth(); });

$('#authForm')?.addEventListener('submit', async e=>{
  e.preventDefault();
  const email = $('#authEmail').value.trim();
  const pass = $('#authPass').value.trim();
  const name = $('#authName').value.trim();
  const lang = $('#authLang').value;
  $('#authMsg').textContent='…';
  const url = authMode==='login' ? '/api/auth/login' : '/api/auth/register';
  const body = authMode==='login' ? {email,password:pass} : {name,email,password:pass,language:lang};
  try{
    const r = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
    const j = await r.json();
    if(!r.ok) throw new Error(j.error||'Failed');
    token=j.token; localStorage.setItem('univo_token', token); currentUser=j.user; coachLang=j.user.language||lang; localStorage.setItem('univo_lang', coachLang); updateLangLabel();
    $('#authMsg').textContent='✓ Success! Opening coach…'; $('#authMsg').className='text-sm text-center text-emerald-400';
    setTimeout(()=>{ closeAuth(); openCoach(); refreshAuthUI(); }, 700);
  }catch(err){ $('#authMsg').textContent=err.message; $('#authMsg').className='text-sm text-center text-red-400'; }
});

async function refreshAuthUI(){
  if(!token){ $('#signInBtn') && ($('#signInBtn').textContent='Sign in'); $('#getStartedBtn') && ($('#getStartedBtn').textContent='Get started free →'); $('#authHint') && ($('#authHint').textContent='Sign in to save history'); return; }
  try{
    const r = await fetch('/api/auth/me', {headers:{Authorization:'Bearer '+token}});
    if(!r.ok) throw new Error();
    currentUser = await r.json(); coachLang=currentUser.language||coachLang; updateLangLabel();
    if($('#signInBtn')) $('#signInBtn').textContent = currentUser.name;
    if($('#getStartedBtn')) $('#getStartedBtn').textContent = 'Open coach →';
    if($('#authHint')) $('#authHint').textContent = `Hi ${currentUser.name} · History saved`;
    // ensure chat exists
    if(!currentChatId) await ensureChat();
  }catch{ token=''; localStorage.removeItem('univo_token'); refreshAuthUI(); }
}
refreshAuthUI();

// Coach drawer
const drawer = $('#coachDrawer');
function openCoach(){ drawer.classList.remove('hidden'); if(token && !currentChatId) ensureChat(); }
function closeCoach(){ drawer.classList.add('hidden'); }
$('#heroStart')?.addEventListener('click', openCoach);
$('#getStartedBtn')?.addEventListener('click', openCoach);
$('#howStart')?.addEventListener('click', openCoach);
$('#ctaCoach')?.addEventListener('click', openCoach);
$('#closeCoach')?.addEventListener('click', closeCoach);
$('#coachBackdrop')?.addEventListener('click', closeCoach);
$$('.tryBtn').forEach(b=> b.addEventListener('click', ()=>{ currentMode=b.dataset.mode; highlightMode(); openCoach(); $('#chatInput').focus(); }));
$$('.cmode').forEach(b=> b.addEventListener('click', ()=>{ currentMode=b.dataset.cmode; highlightMode(); }));
function highlightMode(){ $$('.cmode').forEach(b=>{ const on=b.dataset.cmode===currentMode; b.className = on? 'cmode bg-[#8B7CFF] text-white px-3 py-1.5 rounded-full text-xs font-bold' : 'cmode bg-white/5 border border-white/10 px-3 py-1.5 rounded-full text-xs font-bold'; }); }

$('.demoText')?.addEventListener('click', ()=>{ $('#chatInput').value='Explain quantum computing to a 10 year old and tell important points.'; currentMode='explain10'; highlightMode(); });

let chatsCache=[];
async function loadHistory(){
  if(!token){ const el=$('#historyEmpty'); if(el){ el.style.display=''; el.textContent='Sign in to see history. Guest chats are not saved.'; } const l=$('#historyList'); if(l) l.innerHTML=''; const c=$('#historyCount'); if(c) c.textContent='0'; return; }
  try{
    const r = await fetch('/api/chats', {headers:{Authorization:'Bearer '+token}});
    chatsCache = await r.json();
    renderHistory();
  }catch{}
}
function renderHistory(){
  const listEl=$('#historyList'); const countEl=$('#historyCount'); if(!listEl) return;
  if(countEl) countEl.textContent=String(chatsCache.length||0);
  const emptyEl=$('#historyEmpty');
  if(!token){ if(emptyEl){ emptyEl.style.display=''; emptyEl.textContent='Sign in to see history. Guest chats are not saved.'; } listEl.innerHTML=''; return; }
  if(chatsCache.length===0){ if(emptyEl){ emptyEl.style.display=''; emptyEl.textContent='No chats yet — start a new one!'; } listEl.innerHTML=''; return; }
  if(emptyEl) emptyEl.style.display='none';
  listEl.innerHTML = chatsCache.map(c=> `<div data-id="${c.id}" class="historyItem group flex items-center justify-between gap-2 bg-white/5 hover:bg-white/10 border ${c.id===currentChatId?'border-[#8B7CFF]/50 bg-[#8B7CFF]/10':'border-white/10'} rounded-xl px-3 py-2 cursor-pointer"><div class="flex-1 min-w-0"><div class="text-sm font-semibold truncate">${escapeHtml(c.title)}</div><div class="text-xs opacity-50">${c.messages.length} msgs · ${new Date(c.createdAt).toLocaleDateString()}</div></div><div class="flex gap-1 opacity-0 group-hover:opacity-100"><button class="renameBtn w-7 h-7 grid place-items-center rounded-full bg-white/10 hover:bg-white/20" title="Rename"><i class="ri-edit-line text-xs"></i></button><button class="delBtn w-7 h-7 grid place-items-center rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-300" title="Delete"><i class="ri-delete-bin-line text-xs"></i></button></div></div>`).join('');
  $$('.historyItem').forEach(el=>{
    el.addEventListener('click', async (e)=>{ if(e.target.closest('.renameBtn') || e.target.closest('.delBtn')) return; await openChatById(el.dataset.id); });
    el.querySelector('.delBtn')?.addEventListener('click', async (e)=>{ e.stopPropagation(); if(!confirm('Delete this chat?')) return; await fetch('/api/chats/'+el.dataset.id, {method:'DELETE', headers:{Authorization:'Bearer '+token}}); await loadHistory(); if(currentChatId===el.dataset.id){ currentChatId=null; const log=$('#chatLog'); if(log) log.innerHTML='<div class="bg-white/5 border border-white/10 rounded-2xl p-3 text-sm">Chat deleted. Click + New chat to start.</div>'; renderHistory(); } });
    el.querySelector('.renameBtn')?.addEventListener('click', async (e)=>{ e.stopPropagation(); const cur=chatsCache.find(x=>x.id===el.dataset.id); const nv=prompt('Rename chat:', cur?cur.title:''); if(!nv) return; await fetch('/api/chats/'+el.dataset.id, {method:'PUT', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token}, body:JSON.stringify({title:nv})}); await loadHistory(); });
  });
}
async function openChatById(id){
  try{ const r=await fetch('/api/chats/'+id, {headers:{Authorization:'Bearer '+token}}); const chat=await r.json(); currentChatId=chat.id; renderChat(chat); renderHistory(); }catch{}
}
async function ensureChat(){
  if(!token) { await loadHistory(); return; }
  try{
    const r = await fetch('/api/chats', {headers:{Authorization:'Bearer '+token}});
    const list = await r.json();
    chatsCache=list;
    if(list.length){ currentChatId=list[0].id; renderChat(list[0]); }
    else {
      const cr = await fetch('/api/chats', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token}, body:JSON.stringify({title:'New conversation'})});
      const chat = await cr.json(); currentChatId=chat.id; chatsCache.unshift(chat);
    }
    renderHistory();
  }catch{ await loadHistory(); }
}

function addBubble(role, text){
  const log = $('#chatLog');
  const div = document.createElement('div');
  div.className = role==='user' ? 'bg-white text-[#0B0F1F] rounded-2xl p-3 text-sm ml-8' : 'bg-white/5 border border-white/10 rounded-2xl p-3 text-sm mr-6';
  const label = role==='user' ? '<div class="text-xs opacity-50 font-bold uppercase tracking-widest">You</div>' : '<div class="text-xs opacity-50 font-bold uppercase tracking-widest flex items-center gap-1"><span class="w-5 h-5 rounded-full grid place-items-center text-white text-[10px] font-black" style="background:linear-gradient(135deg,#8B7CFF,#FF7AC1)">U</span> Unipie · '+currentMode+'</div>';
  div.innerHTML = label + '<div class="mt-1 whitespace-pre-wrap leading-relaxed">'+escapeHtml(text)+'</div>';
  if(role==='assistant'){
    const speak = document.createElement('button'); speak.className='mt-2 text-xs bg-white text-black rounded-full px-3 py-1 font-bold'; speak.innerHTML='<i class="ri-volume-up-line"></i> Listen'; speak.onclick=()=> speakText(text);
    div.appendChild(speak);
  }
  log.appendChild(div); log.scrollTop=log.scrollHeight;
}
function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function renderChat(chat){ $('#chatLog').innerHTML=''; (chat.messages||[]).forEach(m=> addBubble(m.role==='assistant'?'assistant':'user', m.content)); }

async function sendMessage(){
  const input = $('#chatInput'); const text = input.value.trim(); if(!text) return;
  if(token && !currentChatId) await ensureChat();
  addBubble('user', text); input.value='';
  // save to chat if authed
  if(token && currentChatId){
    try{ await fetch(`/api/chats/${currentChatId}/messages`, {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token}, body:JSON.stringify({role:'user', content:text, timestamp:new Date().toISOString()})}); if(token) loadHistory(); }catch{}
  }
  // adaptive detection
  const lower=text.toLowerCase();
  const confused = ['dont understand','don\'t understand','huh','confused','simpler','explain again','what?','??'].some(k=> lower.includes(k));
  let modeToUse = currentMode;
  if(confused && currentMode!=='simplify') modeToUse='simplify';

  addBubble('assistant', '… thinking');
  const bubbles = $$('#chatLog > div'); const thinking = bubbles[bubbles.length-1];
  try{
    const history = []; // could pull from chat log
    const r = await fetch('/api/chat', {method:'POST', headers:{'Content-Type':'application/json', Authorization: token? 'Bearer '+token: ''}, body:JSON.stringify({message:text, mode:modeToUse, language:coachLang, history})});
    // if 401 try without auth (mock)
    let j;
    if(r.status===401){
      const r2 = await fetch('/api/chat', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({message:text, mode:modeToUse, language:coachLang})});
      // fallback to mock logic server requires auth, so simulate mock locally
      if(r2.status===401){
        j={reply: "[Demo mode - sign in to enable Gemini]\nMode: " + modeToUse + "\nYou: " + text.slice(0,120) + "\n\nI would here: " + (modeToUse==='simplify'?'make this baby-simple':modeToUse==='points'?'turn this into points':modeToUse==='meeting'?'make a meeting summary':modeToUse==='explain10'?'explain like to a 10-year-old':modeToUse==='translate'?'translate':'help you speak flawlessly') + "."};
      } else { j=await r2.json(); }
    } else j=await r.json();
    thinking.remove();
    const reply = j.reply || j.error || 'No reply';
    addBubble('assistant', reply);
    if(token && currentChatId){
      try{ await fetch(`/api/chats/${currentChatId}/messages`, {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token}, body:JSON.stringify({role:'assistant', content:reply, timestamp:new Date().toISOString()})}); if(token) loadHistory(); }catch{}
    }
    if($('#autoSpeak').checked) speakText(reply);
  }catch(e){ thinking.remove(); addBubble('assistant','Error: '+e.message); }
}

$('#sendBtn')?.addEventListener('click', sendMessage);
$('#chatInput')?.addEventListener('keydown', e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); sendMessage(); } });

// Voice - STT
let recognition=null, isListening=false;
const micBtn = $('#micBtn'); const liveCaption=$('#liveCaption');
function initSTT(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ micBtn && (micBtn.innerHTML='<i class="ri-error-warning-line"></i> Mic not supported'); return; }
  recognition = new SR(); recognition.continuous=true; recognition.interimResults=true; recognition.lang= coachLang==='hi'?'hi-IN': coachLang==='es'?'es-ES': coachLang==='fr'?'fr-FR': coachLang==='de'?'de-DE': coachLang==='ar'?'ar-SA': coachLang==='ja'?'ja-JP':'en-US';
  recognition.onresult = e=>{
    let interim='', final='';
    for(let i=e.resultIndex;i<e.results.length;i++){ const t=e.results[i][0].transcript; if(e.results[i].isFinal) final+=t+' '; else interim+=t; }
    const text = final||interim;
    liveCaption.textContent=text; liveCaption.classList.remove('hidden');
    $('#chatInput').value=text;
  };
  recognition.onend=()=>{ isListening=false; micBtn.innerHTML='<i class="ri-mic-line"></i> Hold to speak'; };
}
initSTT();
$('#coachLang')?.addEventListener('change', ()=>{ if(recognition){ try{recognition.stop()}catch{} initSTT(); } });
function toggleMic(){
  if(!recognition) return;
  if(isListening){ recognition.stop(); isListening=false; micBtn.innerHTML='<i class="ri-mic-line"></i> Hold to speak'; }
  else { liveCaption.textContent='Listening… speak now'; liveCaption.classList.remove('hidden'); recognition.start(); isListening=true; micBtn.innerHTML='<i class="ri-stop-circle-line"></i> Stop · listening…'; micBtn.classList.add('bg-emerald-400'); }
}
micBtn?.addEventListener('click', toggleMic);
$('#captionBtn')?.addEventListener('click', ()=> liveCaption.classList.toggle('hidden'));

// TTS
function speakText(text){
  if(!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 900));
  const langMap = {en:'en-US', es:'es-ES', fr:'fr-FR', hi:'hi-IN', de:'de-DE', ar:'ar-SA', ja:'ja-JP'};
  u.lang = langMap[coachLang]||'en-US'; u.rate=1; u.pitch=1;
  speechSynthesis.speak(u);
}
$('#speakBtn')?.addEventListener('click', ()=>{
  const last = $$('#chatLog > div').slice(-1)[0];
  if(last) speakText(last.textContent||'');
});
$('#voiceDemo')?.addEventListener('click', ()=> speakText('Hello! I am Unipie by Univo. Paste any complex paragraph and I will explain it to a ten year old, make key points, and read it aloud in your language.'));
$('#newChatBtn')?.addEventListener('click', async ()=>{
  if(!token){ openAuth('register'); return; }
  const cr = await fetch('/api/chats', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token}, body:JSON.stringify({title:'New conversation'})});
  const chat = await cr.json(); currentChatId=chat.id; chatsCache.unshift(chat); renderChat(chat); renderHistory();
});
$('#historyToggle')?.addEventListener('click', ()=>{ const l=$('#historyList'); if(l) l.classList.toggle('hidden'); });
$('#heroDemo')?.addEventListener('click', openCoach);

