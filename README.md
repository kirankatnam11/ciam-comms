# ⚡ CIAM Comms Agent

AI-powered message polisher for CIAM architects. Paste your rough draft, pick your audience and tone, get a polished message ready to send in Teams, Slack, or email.

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure your API key
```bash
cp .env.example .env
```
Open `.env` and replace `sk-your-key-here` with your actual OpenAI API key:
```
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxx
```

### 3. Run
```bash
npm start
```

Open **http://localhost:3000** in your browser.

---

## Features
- 🎯 6 audience profiles (Engineers, Architects, PMs, Directors, VPs, Mixed)
- 🎨 7 tone options including Polite (safe for VPs/execs)
- 🖌️ 6 themes (Midnight, Slate, Forest, Ember, Arctic, Rose)
- 📥 Incoming message context — paste what you're replying to
- 📋 One-click copy + quick links to ChatGPT / Copilot / Claude
- 🕓 Session history with reload
- ⌨️ Ctrl+Enter shortcut

## How it works
The Node.js backend proxies your request to the OpenAI API — no CORS issues, your API key stays on the server and never touches the browser.
