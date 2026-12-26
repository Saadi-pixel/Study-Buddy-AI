import type { Message, Flashcard, QuizQuestion } from './types';

export interface ImageAttachment {
  data: string;
  mimeType: string;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Network error. Please check your connection and try again.');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    if (!response.ok) {
      throw new Error(`Request failed (HTTP ${response.status}). Please try again.`);
    }
    throw new Error('Received an invalid response from the server.');
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (HTTP ${response.status}). Please try again.`;
    throw new Error(message);
  }

  return data as T;
}

function validateQuizQuestionsClient(raw: unknown): QuizQuestion[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('The quiz came back empty. Please try again.');
  }

  const validated: QuizQuestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      throw new Error('Quiz question format was invalid. Please retry.');
    }
    const q = item as Record<string, unknown>;
    if (typeof q.question !== 'string' || !q.question.trim()) {
      throw new Error('A quiz question was blank. Please retry.');
    }
    if (typeof q.explanation !== 'string' || !q.explanation.trim()) {
      throw new Error('A quiz explanation was blank. Please retry.');
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      throw new Error('A quiz question had too few options. Please retry.');
    }
    const options = q.options.map((opt) => (typeof opt === 'string' ? opt : ''));
    if (options.some((opt) => !opt.trim())) {
      throw new Error('A quiz question contained an empty option. Please retry.');
    }
    if (typeof q.correctAnswer !== 'string' || !options.includes(q.correctAnswer)) {
      throw new Error('A quiz answer did not match any of its options. Please retry.');
    }
    validated.push({
      question: q.question,
      options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
    });
  }

  return validated;
}

function validateFlashcardsClient(raw: unknown): Flashcard[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('No flashcards were generated. Please try again.');
  }
  const cards: Flashcard[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      throw new Error('A flashcard was malformed. Please retry.');
    }
    const c = item as Record<string, unknown>;
    if (typeof c.question !== 'string' || !c.question.trim() || typeof c.answer !== 'string' || !c.answer.trim()) {
      throw new Error('A flashcard was missing its question or answer. Please retry.');
    }
    cards.push({ question: c.question.trim(), answer: c.answer.trim() });
  }
  return cards;
}

export const chatWithGemini = async (
  message: string,
  history: Message[],
  imageData?: ImageAttachment
): Promise<string> => {
  const sanitizedHistory = history
    .filter((msg) => !msg.isWelcome && !msg.isError)
    .map((msg) => ({ role: msg.role, text: msg.text }));

  const data = await postJson<{ text?: string }>('/api/chat', {
    message,
    history: sanitizedHistory,
    imageData,
  });

  if (!data.text || !data.text.trim()) {
    throw new Error("I received an empty reply. Please try again.");
  }
  return data.text;
};

export const explainToChild = async (
  text: string,
  imageData?: ImageAttachment
): Promise<string> => {
  const data = await postJson<{ text?: string }>('/api/explain-child', {
    text,
    imageData,
  });
  if (!data.text || !data.text.trim()) {
    throw new Error('No explanation was returned. Please try again.');
  }
  return data.text;
};

export const simplifyText = async (
  text: string,
  imageData?: ImageAttachment
): Promise<string> => {
  const data = await postJson<{ text?: string }>('/api/simplify', {
    text,
    imageData,
  });
  if (!data.text || !data.text.trim()) {
    throw new Error('No simplified explanation was returned. Please try again.');
  }
  return data.text;
};

export const summarizeForRevision = async (
  text: string,
  imageData?: ImageAttachment
): Promise<string> => {
  const data = await postJson<{ text?: string }>('/api/summarize', {
    text,
    imageData,
  });
  if (!data.text || !data.text.trim()) {
    throw new Error('No summary was returned. Please try again.');
  }
  return data.text;
};

export const extractKeyPoints = async (
  text: string,
  imageData?: ImageAttachment
): Promise<string[]> => {
  const data = await postJson<{ points?: unknown }>('/api/key-points', {
    text,
    imageData,
  });
  if (!Array.isArray(data.points) || data.points.length === 0) {
    throw new Error('No key points were extracted. Please try again.');
  }
  const points = data.points
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (points.length === 0) {
    throw new Error('No key points were extracted. Please try again.');
  }
  return points;
};

export const generateQuizFromText = async (
  text: string,
  imageData?: ImageAttachment
): Promise<QuizQuestion[]> => {
  const data = await postJson<{ questions?: unknown }>('/api/text-quiz', {
    text,
    imageData,
  });
  return validateQuizQuestionsClient(data.questions);
};

export const generateFlashcards = async (
  topic: string,
  imageData?: ImageAttachment
): Promise<Flashcard[]> => {
  const data = await postJson<{ cards?: unknown }>('/api/flashcards', {
    topic,
    imageData,
  });
  return validateFlashcardsClient(data.cards);
};

export const generateQuiz = async (topic: string): Promise<QuizQuestion[]> => {
  const data = await postJson<{ questions?: unknown }>('/api/quiz', {
    topic,
  });
  return validateQuizQuestionsClient(data.questions);
};

// Audio PCM utilities for Live Voice Tutor (no SDK or API key required)
export function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function encode(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 2));
  const frameCount = Math.floor(dataInt16.length / numChannels);
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
