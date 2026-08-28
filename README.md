# 🌌 NEXAURA — Univo

> **Spoken flawlessly. Understood first time. Inclusive for everyone.**

NexAura (Univo) is an **inclusive communication coach** that turns complex, confusing language into clear, simple, accessible words — so anyone can speak, learn, and connect without barriers.

<p align="center">
  <img src="assets/landing.png" alt="NexAura landing page hero" width="780"/>
</p>

---

## ✨ Why NexAura?

We believe everyone deserves to be understood the **first time**. Whether it's tackling jargon, following a fast meeting, or breaking language barriers, NexAura adapts to *you* — not the other way around.

<p align="center">
  <img src="assets/features.png" alt="NexAura feature tiles" width="400"/>
  <img src="assets/features-2.png" alt="NexAura feature tiles (2)" width="400"/>
</p>

---

## 🧩 Core Modes

| Mode | What it does |
|------|--------------|
| 🪄 **Simplify** | Translates complex/confusing words into baby-simple language — even a child gets it |
| 📌 **Points Maker** | Turns long speeches & paragraphs into crisp, scannable bullet points for on-the-go |
| 🦻 **Hearing Assistance** | Speech-to-text, live captions, and auto meeting summaries |
| 🎙️ **AI Voice Assistant** | "Explain this to a 10-year-old" + reads it aloud (TTS) |
| 🧠 **AI Detection (Adaptive)** | Detects confusion ("huh?") and re-explains *even simpler*, with analogies |
| 🌍 **Language Translation** | Sets your default language and translates speech/paragraphs instantly |
| 👤 **Accounts & History** | Sign up, save chats, personalise your coach |

---

## 🔐 Accounts & Persistence

Create an account to save your chats, set a default language, and personalise your coach. User data is stored in a **free Supabase (Postgres) database** — with a local `data.json` fallback so the demo runs anywhere.

<p align="center">
  <img src="assets/account-screen.png" alt="Create account screen" width="400"/>
  <img src="assets/account-screen-2.png" alt="Create account screen (2)" width="400"/>
</p>

---

## 🚀 Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (.env)
#    GEMINI_API_KEY  — for live AI responses
#    SUPABASE_URL / SUPABASE_ANON_KEY — (optional) for free Postgres storage

# 3. Run
npm start
```

Then open **http://localhost:3000**.

### Storage setup (Supabase)
1. Create a free project at [supabase.com](https://supabase.com).
2. Run `supabase-schema.sql` in the SQL Editor.
3. Add `SUPABASE_URL` + `SUPABASE_ANON_KEY` to `.env`.
4. Restart the server — it logs `Storage: Supabase (free Postgres)`.

---

## 📁 Project Structure

```
├── server.js            # Express server & API routes
├── db.js                # Storage layer (Supabase / data.json fallback)
├── data.json            # Local fallback store (gitignored)
├── supabase-schema.sql  # Supabase table definitions
├── public/
│   ├── index.html       # Frontend UI
│   └── app.js           # Frontend logic
└── assets/              # README screenshots
```

---

## 🛠️ Built With

- **Node.js + Express** — backend API
- **Google Gemini API** — AI coach (with mock fallback)
- **Supabase (Postgres)** — free cloud database
- **Tailwind CSS** — UI
- **JWT + bcrypt** — auth & password hashing

---

<p align="center">Made with 💜 for the hackathon — <b>inclusive life, for everyone</b></p>
