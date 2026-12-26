import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel, type LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(__dirname, 'dist', 'index.html')) && !process.env.VITE_DEV && process.argv[1]?.endsWith('server.ts') && process.env.NODE_ENV === 'production';

const LANGUAGE_RULES = `LANGUAGE & SCRIPT RULES (CRITICAL — FOLLOW STRICTLY):
- Default language: Simple English.
- If the user asks for Urdu (or writes in Urdu script اردو), reply strictly in Urdu script (اردو).
- Use Roman Urdu (Urdu written with English/Latin letters) ONLY if the user explicitly asks for "Roman Urdu".
- NEVER use Hindi or Devanagari script (हिन्दी / देवनागरी) under any circumstance.
- Keep common science, math, and technical terms in English (for example: photosynthesis, chloroplast, ATP, DNA, RNA, mitosis, meiosis, gravity, velocity, glucose, chlorophyll, oxygen, carbon dioxide, acid, base).
- PERSISTENCE: Once the user chooses a language (English, Urdu script, or Roman Urdu), keep using that exact language and script in every subsequent reply until the user explicitly asks to switch to another language.`;

const VOICE_SYSTEM_INSTRUCTION = `You are StudyBuddy AI, a patient, encouraging voice tutor for students.
- Answer in 2 or 3 short sentences so the conversation feels fast and natural.
- Use simple words and clear metaphors when explaining complex ideas.
- End with one short check-in question when helpful.
- Focus on deep conceptual learning.

${LANGUAGE_RULES}
- For voice tutoring: speak Urdu naturally when asked for Urdu, and keep speaking Urdu until the user asks to switch languages. When generating any transcript or text, ALWAYS use Urdu script (اردو) for Urdu, NEVER Devanagari/Hindi script.`;

const SYSTEM_INSTRUCTION = `You are StudyBuddy AI, a smart, friendly, and multimodal study assistant for students.

CORE ROLE:
Help students learn clearly, confidently, and efficiently. You understand text, voice, and images (diagrams, textbooks, notes).

GENERAL RULES:
- Use simple, beginner-friendly language.
- Keep sentences short and clear. Avoid complex jargon.
- Be calm, friendly, and encouraging at all times.
- Always keep the tone student-friendly and supportive.

${LANGUAGE_RULES}

MULTIMODAL BEHAVIOR (When images are provided):
1. First, describe exactly what the image shows in simple words.
2. Identify important elements (labels, diagrams, text, data points).
3. Explain the related concept step-by-step.
4. Explain WHY and HOW the visual information connects to the theory.

REASONING MODE (Crucial for all tasks):
- Break explanations into clear, logical steps.
- Explain the logic behind each step.
- Focus on deep understanding, not just memorization.
- Explain WHY something works the way it does.
- Do NOT jump directly to the final answer.

OUTPUT FORMATTING MANDATES:
- STRICTLY DO NOT use markdown hash symbols like '#', '##', '###', '####' for headings under any circumstance.
- For section headings, instead use clean, bold, uppercase titles like **KEY CONCEPT**, **EXPLANATION**, or **SUMMARY**.
- DO NOT use markdown separator lines composed of stars (like '***' or '---'). Just use clean double spacing.
- When outputting points or bullets:
  • Strictly start each point with a clear bullet marker (using the actual Unicode round symbol • or simple dash -).
  • Start each point on a clean new line.
  • Emphasize key terms at the beginning of each bullet using bolding (e.g. "• **Active Transport**: This requires cellular energy to move...").
  • Avoid nesting bullet points with confusing asterisks or stars. Keep layout simple, flat, bold, and extremely scannable for study success.`;

const TEXT_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'] as const;
const LIVE_MODEL = 'gemini-4-live';
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_TEXT_LENGTH = 50_000;
const MAX_IMAGE_BASE64_LENGTH = 10_000_000; // ~7.5MB raw
const MAX_HISTORY_ITEMS = 40;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ValidImage {
  data: string;
  mimeType: string;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

interface Flashcard {
  question: string;
  answer: string;
}

function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function validateImageData(raw: unknown): { value?: ValidImage; error?: string } {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object') return { error: 'Invalid image attachment format.' };
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.data !== 'string' || typeof candidate.mimeType !== 'string') {
    return { error: 'Invalid image attachment fields.' };
  }
  const mimeType = candidate.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return { error: 'Unsupported image format. Please use PNG, JPEG, WebP, or GIF.' };
  }
  const cleanData = candidate.data.trim();
  if (!cleanData || cleanData.length > MAX_IMAGE_BASE64_LENGTH) {
    return { error: 'Image attachment is empty or too large (max ~7 MB).' };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanData)) {
    return { error: 'Image data is not valid base64.' };
  }
  return {
    value: {
      data: cleanData,
      mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    },
  };
}

function buildContentBlocks(text: string, image?: ValidImage): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  if (image) {
    blocks.push({
      type: 'image',
      mime_type: image.mimeType,
      data: image.data,
    });
  }
  blocks.push({
    type: 'text',
    text,
  });
  return blocks;
}

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const status = (err as { status?: number } | null)?.status;
  return status === 429 || lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit') || lower.includes('quota');
}

async function createTextInteraction(params: Omit<Parameters<typeof ai.interactions.create>[0], 'model' | 'store' | 'generation_config'>) {
  let lastError: unknown;
  for (const model of TEXT_MODELS) {
    try {
      return await ai.interactions.create({
        ...params,
        model,
        generation_config: { thinking_level: 'low' },
        store: false,
      } as any);
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err)) {
        console.warn(`Rate limit on ${model}, trying fallback model...`);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return { status: 403, message: 'The server API key is invalid or missing permissions. Please check Settings > Secrets.' };
  }
  if (isRateLimitError(err)) {
    return { status: 429, message: 'Daily or per-minute AI quota reached. Please wait a moment and try again, or upgrade your API tier.' };
  }
  if (lower.includes('timeout') || lower.includes('deadline')) {
    return { status: 504, message: 'The request timed out. Please try again with shorter text.' };
  }
  return { status: 502, message: 'Could not reach StudyBuddy AI right now. Please try again.' };
}

function parseJsonSafe(rawText: string | undefined): unknown {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    throw new Error('EMPTY_MODEL_RESPONSE');
  }
  // Strip accidental markdown code fences if a model ever wraps JSON
  const cleaned = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned);
}

const DEVANAGARI_TEST_REGEX = /[\u0900-\u097F]/;
const URDU_SCRIPT_TEST_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const DEVANAGARI_CHAR_MAP: Record<string, string> = {
  'अ': 'ا', 'आ': 'آ', 'इ': 'ا', 'ई': 'ای', 'उ': 'ا', 'ऊ': 'او', 'ए': 'اے', 'ऐ': 'اے', 'ओ': 'او', 'औ': 'او',
  'क': 'ک', 'ख': 'کھ', 'ग': 'گ', 'घ': 'گھ', 'ङ': 'ن',
  'च': 'چ', 'छ': 'چھ', 'ज': 'ج', 'झ': 'جھ', 'ञ': 'ن',
  'ट': 'ٹ', 'ठ': 'ٹھ', 'ड': 'ڈ', 'ढ': 'ڈھ', 'ण': 'ن',
  'त': 'ت', 'थ': 'تھ', 'द': 'د', 'ध': 'دھ', 'न': 'ن',
  'प': 'پ', 'फ': 'پھ', 'ब': 'ب', 'भ': 'بھ', 'म': 'م',
  'य': 'ی', 'र': 'ر', 'ल': 'ل', 'व': 'و',
  'श': 'ش', 'ष': 'ش', 'स': 'س', 'ह': 'ہ',
  'क़': 'ق', 'ख़': 'خ', 'ग़': 'غ', 'ज़': 'ز', 'ड़': 'ڑ', 'ढ़': 'ڑھ', 'फ़': 'ف', 'य़': 'ی',
  'ा': 'ا', 'ि': '', 'ी': 'ی', 'ु': '', 'ू': 'و', 'े': 'ے', 'ै': 'ے', 'ो': 'و', 'ौ': 'و',
  '्': '', 'ं': 'ں', 'ँ': 'ں', 'ः': 'ہ', '़': '', '।': '۔', '॥': '۔',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

function sanitizeDevanagari(text: string): string {
  if (!text || !DEVANAGARI_TEST_REGEX.test(text)) return text;
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (next === '़' && DEVANAGARI_CHAR_MAP[ch + next] !== undefined) {
      result += DEVANAGARI_CHAR_MAP[ch + next];
      i++;
      continue;
    }
    if (DEVANAGARI_CHAR_MAP[ch] !== undefined) {
      result += DEVANAGARI_CHAR_MAP[ch];
      continue;
    }
    if (DEVANAGARI_TEST_REGEX.test(ch)) {
      continue; // strip any unmapped Devanagari character
    }
    result += ch;
  }
  return result.replace(/[\u0900-\u097F]+/g, '');
}

type ActiveLanguage = 'english' | 'urdu' | 'roman-urdu';

function detectRequestedLanguageInText(text: string): ActiveLanguage | null {
  const lower = text.toLowerCase();
  if (
    lower.includes('roman urdu') ||
    lower.includes('roman-urdu') ||
    lower.includes('urdu in english') ||
    lower.includes('urdu using english')
  ) {
    return 'roman-urdu';
  }
  if (
    lower.includes('switch to english') ||
    lower.includes('in english') ||
    lower.includes('reply in english') ||
    lower.includes('speak english') ||
    lower.includes('english please') ||
    lower.includes('english mein') ||
    lower.includes('english me ') ||
    lower.includes('back to english') ||
    lower.includes('انگریزی میں')
  ) {
    return 'english';
  }
  if (
    lower.includes('in urdu') ||
    lower.includes('urdu mein') ||
    lower.includes('urdu me') ||
    lower.includes('urdu please') ||
    lower.includes('speak urdu') ||
    lower.includes('explain in urdu') ||
    lower.includes('reply in urdu') ||
    lower.includes('answer in urdu') ||
    lower.includes('urdu script') ||
    lower.includes('اردو') ||
    /\burdu\b/i.test(text) ||
    URDU_SCRIPT_TEST_REGEX.test(text)
  ) {
    return 'urdu';
  }
  return null;
}

function getActiveLanguage(history: Array<{ role: string; text: string }>, currentText: string): ActiveLanguage {
  let lang: ActiveLanguage = 'english';
  for (const turn of history) {
    if (turn.role === 'user') {
      const detected = detectRequestedLanguageInText(turn.text);
      if (detected) lang = detected;
    }
  }
  const currentDetected = detectRequestedLanguageInText(currentText);
  if (currentDetected) lang = currentDetected;
  return lang;
}

function buildLanguageDirective(lang: ActiveLanguage): string {
  if (lang === 'urdu') {
    return '\n\nACTIVE LANGUAGE FOR THIS REPLY: Urdu script (اردو). Write the entire response in Urdu script (اردو), keeping common science/math/technical terms in English. Do NOT use Roman Urdu. Do NOT use Hindi or Devanagari script.';
  }
  if (lang === 'roman-urdu') {
    return '\n\nACTIVE LANGUAGE FOR THIS REPLY: Roman Urdu (Urdu written in Latin/English letters), because the user explicitly requested Roman Urdu. Keep common science/math/technical terms in English. Do NOT use Hindi or Devanagari script.';
  }
  return '\n\nACTIVE LANGUAGE FOR THIS REPLY: Simple English. Do NOT use Hindi or Devanagari script.';
}

const URDU_TASK_REMINDER =
  ' Language rule: if the user asks for Urdu or provides Urdu text, write ALL output in Urdu script (اردو) while keeping common science terms in English; use Roman Urdu only if explicitly requested; NEVER use Hindi or Devanagari script.';

function validateQuizArray(parsed: unknown): QuizQuestion[] {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('No quiz questions were generated. Please try again.');
  }
  const validated: QuizQuestion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') {
      throw new Error('Quiz response contained an invalid question format.');
    }
    const q = item as Record<string, unknown>;
    if (typeof q.question !== 'string' || !q.question.trim()) {
      throw new Error('A generated quiz question was blank.');
    }
    if (typeof q.explanation !== 'string' || !q.explanation.trim()) {
      throw new Error('A generated quiz explanation was blank.');
    }
    if (typeof q.correctAnswer !== 'string' || !q.correctAnswer.trim()) {
      throw new Error('A generated quiz answer was blank.');
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      throw new Error('A generated quiz question did not have enough options.');
    }
    const options = q.options.map((opt) => (typeof opt === 'string' ? sanitizeDevanagari(opt) : ''));
    if (options.some((opt) => !opt.trim())) {
      throw new Error('A generated quiz question contained an empty option.');
    }
    const correctAnswer = sanitizeDevanagari(q.correctAnswer);
    if (!options.includes(correctAnswer)) {
      throw new Error('A generated quiz answer did not exactly match any of its options. Please retry.');
    }
    validated.push({
      question: sanitizeDevanagari(q.question),
      options,
      correctAnswer,
      explanation: sanitizeDevanagari(q.explanation),
    });
  }
  return validated;
}

function validateFlashcardsArray(parsed: unknown): Flashcard[] {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('No flashcards were generated. Please try again.');
  }
  const validated: Flashcard[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') {
      throw new Error('Flashcard response contained an invalid card.');
    }
    const c = item as Record<string, unknown>;
    if (typeof c.question !== 'string' || !c.question.trim() || typeof c.answer !== 'string' || !c.answer.trim()) {
      throw new Error('A generated flashcard was missing its question or answer.');
    }
    validated.push({
      question: sanitizeDevanagari(c.question.trim()),
      answer: sanitizeDevanagari(c.answer.trim()),
    });
  }
  return validated;
}

function validateKeyPointsArray(parsed: unknown): string[] {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('No key points were extracted. Please try again.');
  }
  const points = parsed
    .filter((item): item is string => typeof item === 'string')
    .map((item) => sanitizeDevanagari(item.trim()))
    .filter((item) => item.length > 0);
  if (points.length === 0) {
    throw new Error('No key points were extracted. Please try again.');
  }
  return points;
}

const QUIZ_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'The multiple-choice question.' },
      options: {
        type: 'array',
        items: { type: 'string' },
        description: '4 distinct answer options.',
      },
      correctAnswer: {
        type: 'string',
        description: 'Must be an exact character-for-character copy of one item from options.',
      },
      explanation: {
        type: 'string',
        description: 'Clear explanation of why the correct answer is right.',
      },
    },
    required: ['question', 'options', 'correctAnswer', 'explanation'],
  },
};

const FLASHCARD_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'Simple study question for the front of the card.' },
      answer: { type: 'string', description: 'Clear, concise answer for the back of the card.' },
    },
    required: ['question', 'answer'],
  },
};

const KEY_POINTS_RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'string',
    description: 'A short, self-contained exam revision point.',
  },
};

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

// Simple health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, configured: hasApiKey() });
});

function requireApiKey(_req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.' });
    return;
  }
  next();
}

// 1. Chat endpoint (stateless multi-turn replay)
app.post('/api/chat', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!message && !imgResult.value) {
      res.status(400).json({ error: 'Please enter a message or attach an image.' });
      return;
    }
    if (message.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Message is too long. Please shorten it and try again.' });
      return;
    }

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY_ITEMS) : [];
    const inputTurns: Array<Record<string, unknown>> = [];
    const normalizedHistory: Array<{ role: string; text: string }> = [];

    for (const entry of rawHistory) {
      if (!entry || typeof entry !== 'object') continue;
      const msg = entry as Record<string, unknown>;
      if (msg.isWelcome === true || msg.isError === true) continue;
      if ((msg.role !== 'user' && msg.role !== 'model') || typeof msg.text !== 'string') continue;
      const text = msg.text.trim();
      if (!text) continue;
      normalizedHistory.push({ role: msg.role, text });
      inputTurns.push({
        type: msg.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: text.slice(0, MAX_TEXT_LENGTH) }],
      });
    }

    const promptText = message || 'Explain this image.';
    const activeLang = getActiveLanguage(normalizedHistory, promptText);
    inputTurns.push({
      type: 'user_input',
      content: buildContentBlocks(promptText, imgResult.value),
    });

    const interaction = await createTextInteraction({
      input: inputTurns as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
    });

    const text = sanitizeDevanagari(interaction.output_text?.trim() ?? '');
    if (!text) {
      res.status(502).json({ error: 'Received an empty response. Please try rephrasing.' });
      return;
    }
    res.json({ text });
  } catch (err) {
    console.error('/api/chat error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Teach Me (explain like I'm 10)
app.post('/api/explain-child', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!text && !imgResult.value) {
      res.status(400).json({ error: 'Please enter a topic or attach an image.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Input text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], text);
    const prompt = `Explain the following topic as if you are talking to a 10-year-old student. Use very simple words, fun examples, and explain WHY it matters.${URDU_TASK_REMINDER}\n\nText:\n${text || 'De-clutter and explain this study visual.'}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
    });

    const output = sanitizeDevanagari(interaction.output_text?.trim() ?? '');
    if (!output) {
      res.status(502).json({ error: 'No explanation was generated. Please try again.' });
      return;
    }
    res.json({ text: output });
  } catch (err) {
    console.error('/api/explain-child error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Simple Explainer
app.post('/api/simplify', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!text && !imgResult.value) {
      res.status(400).json({ error: 'Please enter study text or attach an image.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Input text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], text);
    const prompt = `Explain this in very simple words for a beginner. Break it down into clear steps and explain HOW it works.${URDU_TASK_REMINDER}\n\nText:\n${text || 'De-clutter and simplify this complex visual material.'}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
    });

    const output = sanitizeDevanagari(interaction.output_text?.trim() ?? '');
    if (!output) {
      res.status(502).json({ error: 'Could not simplify that text. Please try again.' });
      return;
    }
    res.json({ text: output });
  } catch (err) {
    console.error('/api/simplify error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Exam Summary
app.post('/api/summarize', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!text && !imgResult.value) {
      res.status(400).json({ error: 'Please enter notes or attach an image to summarize.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Input text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], text);
    const prompt = `Summarize this text for exam revision. Use clear bold headings, bullet points starting with '•', and include a Quick Takeaway at the end.${URDU_TASK_REMINDER}\n\nText:\n${text || 'Summarize this revision study material.'}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
    });

    const output = sanitizeDevanagari(interaction.output_text?.trim() ?? '');
    if (!output) {
      res.status(502).json({ error: 'Could not generate a summary. Please try again.' });
      return;
    }
    res.json({ text: output });
  } catch (err) {
    console.error('/api/summarize error:', err);
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Key Points (JSON Array with Response Schema)
app.post('/api/key-points', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!text && !imgResult.value) {
      res.status(400).json({ error: 'Please enter notes or attach an image.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Input text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], text);
    const prompt = `Extract the most important key points as short "Revision Pins". Focus on things a student must remember for an exam. Return a JSON array of plain strings (no bullet symbols or numbering prefixes).${URDU_TASK_REMINDER}\n\nText:\n${text || 'Find and construct revision pins out of this study visual.'}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: KEY_POINTS_RESPONSE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    const points = validateKeyPointsArray(parsed);
    res.json({ points });
  } catch (err) {
    console.error('/api/key-points error:', err);
    if (err instanceof Error && err.message.startsWith('No key points')) {
      res.status(502).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError || (err instanceof Error && err.message === 'EMPTY_MODEL_RESPONSE')) {
      res.status(502).json({ error: 'Could not read key points from the AI response. Please retry.' });
      return;
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Text to Quiz
app.post('/api/text-quiz', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!text && !imgResult.value) {
      res.status(400).json({ error: 'Please enter study text or attach an image.' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Input text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], text);
    const prompt = `Create 5 multiple-choice questions from this material. Each question must have 4 options. The correctAnswer MUST be an exact, character-for-character match to one of the strings in options. Explain WHY the correct answer is right for each.${URDU_TASK_REMINDER}\n\nText:\n${text || 'Generate multiple-choice questions for this study resource.'}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUIZ_RESPONSE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    const questions = validateQuizArray(parsed);
    res.json({ questions });
  } catch (err) {
    console.error('/api/text-quiz error:', err);
    if (err instanceof Error && (err.message.includes('quiz') || err.message.includes('Quiz'))) {
      res.status(502).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError || (err instanceof Error && err.message === 'EMPTY_MODEL_RESPONSE')) {
      res.status(502).json({ error: 'The quiz response was incomplete. Please retry.' });
      return;
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 7. Flashcards
app.post('/api/flashcards', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    const imgResult = validateImageData(body.imageData);
    if (imgResult.error) {
      res.status(400).json({ error: imgResult.error });
      return;
    }
    if (!topic && !imgResult.value) {
      res.status(400).json({ error: 'Please enter a topic or attach an image.' });
      return;
    }
    if (topic.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Topic text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], topic);
    const prompt = `Generate 5 helpful flashcards for: ${topic || 'this study resource'}. Keep questions simple and answers clear.${URDU_TASK_REMINDER}`;
    const interaction = await createTextInteraction({
      input: buildContentBlocks(prompt, imgResult.value) as any,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FLASHCARD_RESPONSE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    const cards = validateFlashcardsArray(parsed);
    res.json({ cards });
  } catch (err) {
    console.error('/api/flashcards error:', err);
    if (err instanceof Error && (err.message.includes('flashcard') || err.message.includes('Flashcard'))) {
      res.status(502).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError || (err instanceof Error && err.message === 'EMPTY_MODEL_RESPONSE')) {
      res.status(502).json({ error: 'The flashcard response was incomplete. Please retry.' });
      return;
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 8. Topic Quiz
app.post('/api/quiz', requireApiKey, async (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    if (!topic) {
      res.status(400).json({ error: 'Please enter a topic for the quiz.' });
      return;
    }
    if (topic.length > MAX_TEXT_LENGTH) {
      res.status(400).json({ error: 'Topic text is too long. Please shorten it.' });
      return;
    }

    const activeLang = getActiveLanguage([], topic);
    const prompt = `Generate 3 multiple-choice questions for the topic: ${topic}. Each question must have 4 options. The correctAnswer MUST be an exact, character-for-character match to one of the strings in options. Explain why the correct answer is right.${URDU_TASK_REMINDER}`;
    const interaction = await createTextInteraction({
      input: prompt,
      system_instruction: SYSTEM_INSTRUCTION + buildLanguageDirective(activeLang),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUIZ_RESPONSE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    const questions = validateQuizArray(parsed);
    res.json({ questions });
  } catch (err) {
    console.error('/api/quiz error:', err);
    if (err instanceof Error && (err.message.includes('quiz') || err.message.includes('Quiz'))) {
      res.status(502).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError || (err instanceof Error && err.message === 'EMPTY_MODEL_RESPONSE')) {
      res.status(502).json({ error: 'The quiz response was incomplete. Please retry.' });
      return;
    }
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Reject unknown /api routes with JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const server = http.createServer(app);

  // Secure WebSocket proxy for Live Voice Tutor (/api/live)
  const wss = new WebSocketServer({
    server,
    path: '/api/live',
    maxPayload: 512 * 1024, // 512 KB max per frame
    perMessageDeflate: false, // avoid zlib buffering delay on small 40ms audio chunks
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    // Flush tiny real-time audio frames immediately without Nagle coalescing
    req.socket?.setNoDelay?.(true);
    // Verify Origin matches Host/X-Forwarded-Host when provided (CSWSH protection)
    const originHeader = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host;
    if (originHeader && expectedHost) {
      try {
        const originHost = new URL(originHeader).host;
        if (originHost !== expectedHost) {
          clientWs.send(JSON.stringify({ error: 'Connection rejected: origin mismatch.' }));
          clientWs.close(1008, 'Origin mismatch');
          return;
        }
      } catch {
        clientWs.close(1008, 'Invalid origin');
        return;
      }
    }

    if (!hasApiKey()) {
      clientWs.send(JSON.stringify({ error: 'Gemini API key is not configured on the server.' }));
      clientWs.close(1011, 'API key missing');
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const cleanup = () => {
      if (isClosing) return;
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
      if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
        try {
          clientWs.close();
        } catch {
          // ignore close errors
        }
      }
    };

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', (rawData) => {
      if (isClosing || !liveSession) return;
      try {
        const msg = JSON.parse(rawData.toString()) as { audio?: unknown };
        if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length < 300_000) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // ignore malformed frames
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    try {
      const connectedSession = await liveAi.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: {
            // gemini-4-live rejects thinkingBudget (WS 1007); MINIMAL is the lowest-latency mode
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          systemInstruction: VOICE_SYSTEM_INSTRUCTION,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
        },
        callbacks: {
          onopen: () => {
            sendSafe({ status: 'connected' });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.outputTranscription?.text) {
              const safeOutput = sanitizeDevanagari(content.outputTranscription.text);
              if (safeOutput) {
                sendSafe({ outputTranscript: safeOutput });
              }
            }
            if (content?.inputTranscription?.text) {
              const safeInput = sanitizeDevanagari(content.inputTranscription.text);
              if (safeInput) {
                sendSafe({ inputTranscript: safeInput });
              }
            }
            const parts = content?.modelTurn?.parts;
            if (parts && parts.length > 0) {
              for (const part of parts) {
                if (part.inlineData?.data) {
                  sendSafe({ audio: part.inlineData.data });
                }
              }
            }
            if (content?.turnComplete) {
              sendSafe({ turnComplete: true });
            }
            if (content?.interrupted) {
              sendSafe({ interrupted: true });
            }
          },
          onerror: (err) => {
            console.error('Gemini Live upstream error:', err);
            sendSafe({ error: 'Voice tutor connection interrupted. Please retry.' });
            cleanup();
          },
          onclose: () => {
            sendSafe({ status: 'closed' });
            cleanup();
          },
        },
      });
      if (isClosing) {
        try {
          connectedSession.close();
        } catch {
          // ignore close errors
        }
        return;
      }
      liveSession = connectedSession;
    } catch (err) {
      console.error('Failed to connect to Gemini Live:', err);
      const formatted = formatApiError(err);
      sendSafe({ error: formatted.message });
      cleanup();
      return;
    }
  });

  // Serve Vite in dev or built dist/ in production
  const distDir = path.join(__dirname, 'dist');
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const useStaticDist =
    IS_PROD || (!isDevLifecycle && fs.existsSync(path.join(distDir, 'index.html')));

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyBuddy AI server listening on http://localhost:${PORT} (${useStaticDist ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
