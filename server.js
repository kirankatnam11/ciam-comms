require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── POST /api/polish ─────────────────────────────────────────────────────────
app.post('/api/polish', async (req, res) => {
  const { draft, incoming, audience, tone } = req.body;

  if (!draft) {
    return res.status(400).json({ error: 'draft is required' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === 'sk-your-key-here') {
    return res.status(500).json({ error: 'OPENAI_API_KEY not set in .env file' });
  }

  const AUDIENCE = {
    engineers:  'software engineers. Be technically precise and use CIAM/IAM terminology (OAuth, OIDC, SAML, MFA, tokens, sessions, federation) where relevant. Be direct and specific — skip corporate fluff.',
    architects: 'solution or enterprise architects. Speak to system design, integration patterns, scalability, security boundaries, and trade-offs. Strategic but technically grounded.',
    product:    'product managers. Translate CIAM concepts into user impact and business value. Avoid deep technical jargon — focus on what and why, not how.',
    directors:  'directors. Balance strategic clarity with enough technical grounding to be credible. Cover impact, risk, and timeline. Concise and structured.',
    vps:        'VPs and senior executives. Lead with business impact or risk. Keep it tight — 3 to 4 sentences unless complexity demands more. No jargon. Bottom-line up front (BLUF). End with a clear ask or recommendation.',
    mixed:      'a mixed audience of engineers, architects, product managers, and leaders. Technically credible without being inaccessible. Plain language with brief technical context only where critical.',
  };

  const TONE = {
    professional:  'polished and professional',
    polite:        "respectful, courteous, and considerate — soften directness, acknowledge the other person's perspective and time, avoid anything that could feel demanding or presumptuous",
    concise:       'extremely concise — every word earns its place, ruthlessly cut anything non-essential',
    collaborative: 'warm and collaborative — invite input, foster partnership',
    assertive:     'confident and assertive — state the position clearly without hedging',
    diplomatic:    'diplomatic and thoughtful — acknowledge multiple perspectives while still landing on a clear point',
    casual:        'conversational and human — like a smart colleague, not a consultant',
  };

  const audienceDesc = AUDIENCE[audience] || AUDIENCE.engineers;
  const toneDesc = TONE[tone] || TONE.professional;

  const systemPrompt = `You are helping a CIAM (Customer Identity and Access Management) architect communicate clearly in a professional workplace setting (Microsoft Teams, Slack, or email).

Audience: ${audienceDesc}
Tone: ${toneDesc}.

Rules:
- Preserve the speaker's intent exactly. Do NOT add information they did not mention.
- Fix grammar, structure, and clarity.
- Output ONLY the final polished message — no preamble, no explanation, no quotes around it.
- Keep appropriate length: brief messages stay brief. Don't pad.`;

  const userContent = incoming
    ? `Message I received:\n"${incoming}"\n\nMy rough draft reply:\n"${draft}"\n\nPolish my draft into a clear reply to the message above.`
    : `My rough draft:\n"${draft}"\n\nPolish this into a clear, well-structured message.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4',
        temperature: 0.4,
        max_tokens: 800,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || 'OpenAI API error' });
    }

    const result = data.choices?.[0]?.message?.content?.trim();
    const usage = data.usage;

    return res.json({ result, usage });
  } catch (err) {
    console.error('OpenAI fetch error:', err.message);
    return res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// ── Catch-all → index.html ───────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  ⚡ CIAM Comms running at http://localhost:${PORT}\n`);
});
