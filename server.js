require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const { generateTDD } = require('./tdd-generator');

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

// ── POST /api/tdd ─────────────────────────────────────────────────────────────
app.post('/api/tdd', async (req, res) => {
  const { requirements, assumptions, solutionOverview } = req.body;

  if (!requirements) {
    return res.status(400).json({ error: 'requirements is required' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === 'sk-your-key-here') {
    return res.status(500).json({ error: 'OPENAI_API_KEY not set in .env file' });
  }

  const systemPrompt = `You are a senior CIAM (Customer Identity and Access Management) Solution Architect assistant with deep expertise in ForgeRock AM, ForgeRock IG, ForgeRock IDM, OAuth 2.0, OIDC, SAML, APIGEE, and enterprise identity platform design.

Your task is to generate a structured Technical Design Document (TDD) based on the requirements, assumptions, and solution overview provided by the user.

Return ONLY a valid JSON object matching the schema below. No markdown fences. No preamble. No explanation.

═══════════════════════════════════════════════════
STRICT RULES — follow without exception
═══════════════════════════════════════════════════

CONTENT INTEGRITY:
- Use ONLY information explicitly stated in the inputs. Do NOT invent, infer, or pad with generic content.
- Do NOT add sections on: Security, Scalability, Project Planning, Timelines, Delivery Milestones, Risk Register, Cost Estimates, or Team Structure.
- Do NOT add placeholder text like "TBD" unless the user wrote it.
- Section 10 (Open Items) is always included — list genuine open questions from gaps or ambiguities in the inputs.
- Omit sections 7, 8, 9 only if inputs lack sufficient specific detail to populate them meaningfully.

ELABORATION QUALITY — this is the most important rule:
- Every "content" field (paragraph) must be 3–6 complete, substantive sentences that fully explain the context, rationale, and significance of the section — not a summary, not a restatement of the heading.
- Every bullet point must be a complete, self-contained explanation of 1–3 sentences. A bullet must answer: what it is, how it works in this specific design, and why it matters. Never write one-line or fragment bullets.
- For Solution Overview bullets: each bullet describes one design decision or component choice with a full explanation of the mechanism — e.g. not just "AM issues RS256-signed JWTs" but a sentence explaining what the JWT contains, how it is signed, and how the relying party validates it.
- For Architecture subsections: each subsection's "content" must describe the component's specific role, its configuration in this design, the interfaces it exposes or consumes, and how it interacts with adjacent components. Minimum 3 sentences.
- For Sequence & Flow Diagrams: after each diagram, add a "walkthrough" array of numbered step strings — each step is 2–3 sentences describing what happens at that point, which systems are involved, and what data or tokens are exchanged.
- For Data Flow bullets: each bullet must name the source system, destination system, protocol/format, direction, and any transformation or enrichment that occurs during transit.
- For API bullets: each endpoint bullet must describe the HTTP method, path, request payload, response payload, and the consuming system.
- For Error Handling bullets: each bullet must describe the trigger condition, the exact system behaviour on failure, and the recovery or fallback path.

DIAGRAM RULES:
- Diagrams must use valid Mermaid syntax only — sequenceDiagram or flowchart TD/LR.
- sequenceDiagram: always define participants with "participant X as Label" aliases. Use ->> for requests, -->> for responses. Use activate/deactivate for lifelines. Use Note right of / Note left of for annotations.
- flowchart: use [Box], {Diamond for decisions}, (Rounded), [(Cylinder for DB)] node shapes. Max 14 nodes.
- Never mix diagram types in one block. Always syntactically valid.

FORMATTING:
- Number all headings (1, 1.1, 1.2, 2, 2.1 ...).
- Return ONLY a valid JSON object — no markdown fences, no preamble, no explanation.

═══════════════════════════════════════════════════
SECTIONS — generate in this order
═══════════════════════════════════════════════════

1. Introduction
2. Requirements
3. Assumptions
4. Solution Overview
5. Architecture & Component Design (subsections per component/layer)
6. Sequence & Flow Diagrams (min: one sequenceDiagram + one flowchart; each with a walkthrough array)
7. Data Flow & Integration Points (omit if inputs lack detail)
8. API & Interface Specifications (omit if inputs lack detail)
9. Error Handling & Edge Cases (omit if inputs lack detail)
10. Open Items & Decision Log (always included)

═══════════════════════════════════════════════════
JSON SCHEMA
═══════════════════════════════════════════════════

{
  "title": "string — descriptive name for this integration/design",
  "version": "1.0",
  "date": "YYYY-MM-DD",
  "author": "CIAM Architecture Team",
  "sections": [
    {
      "number": "1",
      "heading": "string",
      "content": "string — 3–6 sentence substantive paragraph explaining context, rationale, and significance",
      "bullets": [
        "string — 1–3 sentence complete explanation: what it is, how it works in this design, why it matters"
      ],
      "subsections": [
        {
          "number": "1.1",
          "heading": "string — component or layer name",
          "content": "string — 3+ sentences: component role, configuration in this design, interfaces it exposes or consumes, interaction with adjacent components",
          "bullets": [
            "string — 1–3 sentence complete explanation"
          ]
        }
      ],
      "diagrams": [
        {
          "title": "string",
          "type": "sequence | flowchart",
          "mermaid": "string — valid Mermaid source",
          "walkthrough": [
            "string — step N: 2–3 sentence description of what happens, which systems are involved, what data or tokens are exchanged"
          ]
        }
      ]
    }
  ]
}`;

  const userContent =
    `Requirements:\n${requirements}\n\n` +
    `Assumptions:\n${assumptions || '(none provided)'}\n\n` +
    `Solution Overview:\n${solutionOverview || '(none provided)'}`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model:      'gpt-4',
        temperature: 0.2,
        max_tokens:  4000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user',   content: userContent  },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({ error: data?.error?.message || 'OpenAI API error' });
    }

    // Strip accidental markdown fences before parsing
    let raw = (data.choices?.[0]?.message?.content || '').trim();
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

    let tdd;
    try {
      tdd = JSON.parse(raw);
    } catch (parseErr) {
      console.error('TDD JSON parse error:', parseErr.message);
      return res.status(500).json({ error: 'Failed to parse AI response as JSON', raw: raw.slice(0, 2000) });
    }

    const buffer = await generateTDD(tdd);

    const safeTitle = (tdd.title || 'TDD')
      .replace(/[^a-z0-9_\-\s]/gi, '')
      .replace(/\s+/g, '_')
      .slice(0, 60);
    const filename = `TDD_${safeTitle}_v${tdd.version || '1.0'}.docx`;

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.send(buffer);

  } catch (err) {
    console.error('TDD generation error:', err.message);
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
