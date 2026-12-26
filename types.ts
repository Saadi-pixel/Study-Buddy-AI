
export enum View {
  CHAT = 'CHAT',
  FLASHCARDS = 'FLASHCARDS',
  QUIZ = 'QUIZ',
  VOICE = 'VOICE',
  SIMPLIFY = 'SIMPLIFY',
  SUMMARY = 'SUMMARY',
  TEXT_QUIZ = 'TEXT_QUIZ',
  KEY_POINTS = 'KEY_POINTS',
  TEACH_ME = 'TEACH_ME'
}

export interface Message {
  role: 'user' | 'model';
  text: string;
  timestamp?: number;
  isWelcome?: boolean;
  isError?: boolean;
  failedPrompt?: string;
}

export interface UserProfile {
  name: string;
}

export interface Flashcard {
  question: string;
  answer: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface ChatHistory {
  messages: Message[];
}
