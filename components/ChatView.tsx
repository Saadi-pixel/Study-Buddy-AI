import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { Message } from '../types';
import { chatWithGemini, type ImageAttachment } from '../geminiService';
import { FormattedText } from './FormattedText';
import { getTextDir, hasUrduScript } from '../utils/language';

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
}

const WELCOME_TEXT =
  "Hi! I'm StudyBuddy AI. 🎓\n\nI can help you understand tough topics, summarize notes, or even explain diagrams. What are we studying today?";

const LEGACY_ERROR_TEXT = 'Error syncing with Gemini API. Please retry.';

const createWelcomeMessage = (): Message => ({
  role: 'model',
  text: WELCOME_TEXT,
  timestamp: Date.now(),
  isWelcome: true,
});

const isWelcomeOrError = (msg: Message): boolean => {
  if (msg.isWelcome || msg.isError) return true;
  if (msg.role === 'model' && msg.text.trim() === WELCOME_TEXT.trim()) return true;
  if (msg.role === 'model' && msg.text.trim() === LEGACY_ERROR_TEXT) return true;
  return false;
};

const createNewSession = (title: string = 'New Study Session'): ChatSession => ({
  id: 'session_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9),
  title,
  messages: [createWelcomeMessage()],
  createdAt: Date.now(),
});

const SESSIONS_STORAGE_KEY = 'studybuddy_chat_sessions_v1';
const CURRENT_SESSION_ID_KEY = 'studybuddy_current_session_id_v1';
const LEGACY_STORAGE_KEY = 'studybuddy_chat_history_v3';

const loadSessionsAndMigrate = (): { sessions: ChatSession[]; activeId: string } => {
  let sessionsList: ChatSession[] = [];
  let activeId = '';

  try {
    const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        sessionsList = parsed;
      }
    }
  } catch (e) {
    console.warn('Error reading chat sessions', e);
  }

  if (sessionsList.length === 0) {
    try {
      const legacySaved = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacySaved) {
        const parsedLegacy = JSON.parse(legacySaved);
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          const firstUserMsg = parsedLegacy.find((m: Message) => m.role === 'user');
          const legacyTitle = firstUserMsg
            ? firstUserMsg.text.length > 25
              ? firstUserMsg.text.substring(0, 25) + '...'
              : firstUserMsg.text
            : 'Migrated Session';
          sessionsList = [
            {
              id: 'session_legacy',
              title: legacyTitle,
              messages: parsedLegacy,
              createdAt: Date.now(),
            },
          ];
          localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessionsList));
        }
      }
    } catch (e) {
      console.warn('Error reading legacy chat', e);
    }
  }

  if (sessionsList.length === 0) {
    const defaultSession = createNewSession();
    sessionsList = [defaultSession];
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessionsList));
    } catch {
      // ignore storage quota errors
    }
  }

  try {
    const savedActiveId = localStorage.getItem(CURRENT_SESSION_ID_KEY);
    if (savedActiveId && sessionsList.some((s) => s.id === savedActiveId)) {
      activeId = savedActiveId;
    } else {
      activeId = sessionsList[0].id;
    }
  } catch {
    activeId = sessionsList[0].id;
  }

  return { sessions: sessionsList, activeId };
};

interface PendingRetry {
  sessionId: string;
  history: Message[];
  prompt: string;
  image?: ImageAttachment;
}

const ChatView: React.FC = () => {
  const [data] = useState(() => loadSessionsAndMigrate());
  const [sessions, setSessions] = useState<ChatSession[]>(data.sessions);
  const [currentSessionId, setCurrentSessionId] = useState<string>(data.activeId);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState<PendingRetry | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // History panel starts closed on phones (< 768px)
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 768;
  });

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Always save chat history for this user
  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
    } catch (e) {
      console.error('Failed saving sessions', e);
    }
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(CURRENT_SESSION_ID_KEY, currentSessionId);
    } catch (e) {
      console.error('Failed saving active id', e);
    }
  }, [currentSessionId]);

  const activeSession = sessions.find((s) => s.id === currentSessionId) || sessions[0] || createNewSession();
  const messages = activeSession.messages;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isLoading, chatError]);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';
      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput((prev) => (prev ? prev + ' ' + transcript : transcript));
      };
      recognitionRef.current = recognition;
    }
    return () => {
      if (recognitionRef.current) recognitionRef.current.abort();
    };
  }, []);

  const toggleListening = useCallback(() => {
    if (!recognitionRef.current) return;
    if (isListening) recognitionRef.current.stop();
    else recognitionRef.current.start();
  }, [isListening]);

  const showNotice = (msg: string) => {
    setCopyNotice(msg);
    setTimeout(() => setCopyNotice(null), 1800);
  };

  const handleNewChat = () => {
    const freshSession = createNewSession();
    setSessions((prev) => [freshSession, ...prev]);
    setCurrentSessionId(freshSession.id);
    setInput('');
    setSelectedImage(null);
    setChatError(null);
    setPendingRetry(null);
  };

  const handleClearHistory = () => {
    handleNewChat();
  };

  const handleStartRename = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSessionId(id);
    setEditTitle(title);
  };

  const handleSaveRename = (id: string) => {
    if (!editTitle.trim()) {
      setEditingSessionId(null);
      return;
    }
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: editTitle.trim() } : s)));
    setEditingSessionId(null);
  };

  const handleDeleteSession = (idToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sessions.length <= 1) {
      const fresh = createNewSession();
      setSessions([fresh]);
      setCurrentSessionId(fresh.id);
      setChatError(null);
      setPendingRetry(null);
      return;
    }

    const updated = sessions.filter((s) => s.id !== idToDelete);
    setSessions(updated);

    if (currentSessionId === idToDelete) {
      setCurrentSessionId(updated[0].id);
      setChatError(null);
      setPendingRetry(null);
    }
  };

  const handleClearAllSessions = () => {
    if (!confirmResetAll) {
      setConfirmResetAll(true);
      setTimeout(() => setConfirmResetAll(false), 3500);
      return;
    }
    const fresh = createNewSession();
    setSessions([fresh]);
    setCurrentSessionId(fresh.id);
    setChatError(null);
    setPendingRetry(null);
    setConfirmResetAll(false);
    if (window.innerWidth < 768) setIsHistoryOpen(false);
  };

  const executeChatRequest = async (
    targetSessionId: string,
    historyBeforeCurrentTurn: Message[],
    promptText: string,
    imageToSend?: ImageAttachment,
    messagesToAppendTo?: Message[]
  ) => {
    setIsLoading(true);
    setChatError(null);

    try {
      const cleanHistory = historyBeforeCurrentTurn.filter((msg) => !isWelcomeOrError(msg));
      const response = await chatWithGemini(promptText, cleanHistory, imageToSend);
      const botMsg: Message = { role: 'model', text: response, timestamp: Date.now() };

      setPendingRetry(null);
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== targetSessionId) return s;
          const base = messagesToAppendTo ?? s.messages.filter((m) => !m.isError);
          return { ...s, messages: [...base, botMsg] };
        })
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach StudyBuddy AI. Please retry.';
      setChatError(message);
      setPendingRetry({
        sessionId: targetSessionId,
        history: historyBeforeCurrentTurn,
        prompt: promptText,
        image: imageToSend,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async () => {
    const trimmedInput = input.trim();
    if ((!trimmedInput && !selectedImage) || isLoading) return;

    const imageToSend = selectedImage ?? undefined;
    const promptText = trimmedInput || 'Explain this image.';
    const userMsg: Message = {
      role: 'user',
      text: trimmedInput || '[Image Attachment]',
      timestamp: Date.now(),
    };

    let updatedTitle = activeSession.title;
    if (activeSession.title === 'New Study Session' || activeSession.title === 'Untitled Session') {
      const contentExcerpt = trimmedInput || 'Diagram Study';
      updatedTitle = contentExcerpt.length > 25 ? contentExcerpt.slice(0, 25) + '...' : contentExcerpt;
    }

    // Build history from existing messages BEFORE appending userMsg so it is sent only ONCE
    const historyBeforeTurn = messages.filter((msg) => !isWelcomeOrError(msg));
    const updatedMessages = [...messages, userMsg];

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id === currentSessionId) {
          return { ...s, title: updatedTitle, messages: updatedMessages };
        }
        return s;
      })
    );

    setInput('');
    setSelectedImage(null);
    setChatError(null);
    setPendingRetry(null);

    await executeChatRequest(currentSessionId, historyBeforeTurn, promptText, imageToSend, updatedMessages);
  };

  const handleRetry = async () => {
    if (!pendingRetry || isLoading) return;
    await executeChatRequest(
      pendingRetry.sessionId,
      pendingRetry.history,
      pendingRetry.prompt,
      pendingRetry.image
    );
  };

  return (
    <div className="flex h-full w-full min-w-0 bg-[#F8FAFC] dark:bg-slate-950 transition-colors duration-300 overflow-hidden relative">
      {/* Slide-in History Sidebar panel */}
      <div
        className={`${
          isHistoryOpen
            ? 'translate-x-0 w-72 max-w-[85vw] lg:w-80'
            : '-translate-x-full w-0 pointer-events-none md:pointer-events-auto md:hidden'
        } absolute md:static inset-y-0 left-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full z-30 transition-all duration-300 ease-in-out shadow-xl md:shadow-none shrink-0 overflow-hidden`}
      >
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
            Saved Sessions
          </span>
          <button
            onClick={() => setIsHistoryOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Close history"
            aria-label="Close chat history"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {sessions.map((sess) => {
            const isActive = sess.id === currentSessionId;
            const isEditing = sess.id === editingSessionId;
            return (
              <div
                key={sess.id}
                onClick={() => {
                  setCurrentSessionId(sess.id);
                  setChatError(null);
                  setPendingRetry(null);
                  if (window.innerWidth < 768) {
                    setIsHistoryOpen(false);
                  }
                }}
                className={`group relative flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition-all ${
                  isActive
                    ? 'bg-indigo-50/50 dark:bg-indigo-950/25 border-indigo-200 dark:border-indigo-900/60 shadow-sm'
                    : 'bg-white/40 dark:bg-slate-900/40 border-slate-100/60 dark:border-slate-800/40 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 hover:border-slate-200 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <span className="text-sm shrink-0">{isActive ? '🧠' : '📖'}</span>
                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(sess.id);
                          if (e.key === 'Escape') setEditingSessionId(null);
                        }}
                        onBlur={() => handleSaveRename(sess.id)}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        className="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    ) : (
                      <h4
                        dir={getTextDir(sess.title)}
                        className={`text-xs font-bold truncate ${
                          hasUrduScript(sess.title) ? 'urdu-text text-right' : ''
                        } ${
                          isActive ? 'text-indigo-900 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sess.title}
                      </h4>
                    )}
                    <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5 block">
                      {new Date(sess.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity ml-1.5 shrink-0">
                    <button
                      onClick={(e) => handleStartRename(sess.id, sess.title, e)}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors text-[10px] cursor-pointer"
                      title="Rename this conversation"
                    >
                      ✏️
                    </button>
                    <button
                      onClick={(e) => handleDeleteSession(sess.id, e)}
                      className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-400 hover:text-rose-500 transition-colors text-[10px] cursor-pointer"
                      title="Delete this conversation"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30">
          <button
            onClick={handleClearAllSessions}
            className={`w-full py-2.5 rounded-xl text-[9px] font-extrabold uppercase tracking-widest border transition-all text-center cursor-pointer ${
              confirmResetAll
                ? 'bg-rose-600 text-white border-rose-600'
                : 'text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 hover:bg-rose-50/50 dark:hover:bg-rose-950/10 border-slate-200 dark:border-slate-800'
            }`}
          >
            {confirmResetAll ? 'Click Again to Delete All' : '🗑️ Reset All History'}
          </button>
        </div>
      </div>

      {/* Backdrop overlay for mobile history drawer */}
      {isHistoryOpen && (
        <div
          onClick={() => setIsHistoryOpen(false)}
          className="md:hidden fixed inset-0 bg-black/30 dark:bg-black/60 z-20 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Chat Feed */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        <header className="h-16 md:h-20 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center gap-2 shrink-0 z-10 shadow-sm transition-colors duration-300">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer flex items-center justify-center shrink-0"
              title="Toggle chat history"
              aria-label="Toggle chat history"
            >
              📜
            </button>
            <div className="flex flex-col min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
                Chat Assistant
              </h2>
              <div className="hidden sm:flex items-center gap-2 mt-1.5">
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                  Active Study Session
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={handleNewChat}
              className="flex items-center gap-1 px-2.5 sm:px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
              title="Start new chat"
            >
              <span>💬</span>
              <span className="hidden xs:inline sm:inline">New</span>
            </button>
            <button
              onClick={handleClearHistory}
              className="flex items-center gap-1 px-2.5 sm:px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 border border-slate-100 dark:border-slate-800 cursor-pointer whitespace-nowrap"
              title="Clear current view into a fresh chat"
            >
              <span>🗑️</span>
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        </header>

        {/* Messages Stream */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto px-3 py-5 sm:px-6 md:px-12 space-y-5 scroll-smooth"
        >
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[82%] md:max-w-[70%] rounded-3xl px-4 sm:px-6 py-3 shadow-sm border break-words ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white border-indigo-500 rounded-br-none'
                    : msg.isError
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 rounded-bl-none'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-bl-none'
                }`}
              >
                {msg.role === 'user' ? (
                  <p
                    dir={getTextDir(msg.text)}
                    className={`leading-relaxed font-semibold whitespace-pre-wrap ${
                      hasUrduScript(msg.text) ? 'urdu-text text-base text-right' : 'text-sm'
                    }`}
                  >
                    {msg.text}
                  </p>
                ) : (
                  <FormattedText text={msg.text} />
                )}
              </div>
              <span className="mt-1 text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2">
                {msg.role === 'user' ? 'You' : 'StudyBuddy AI'}
              </span>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-2 ml-2 py-3">
              <div className="w-2 h-2 bg-indigo-300 dark:bg-indigo-600 rounded-full animate-bounce"></div>
              <div className="w-2 h-2 bg-indigo-400 dark:bg-indigo-500 rounded-full animate-bounce delay-150"></div>
              <div className="w-2 h-2 bg-indigo-500 dark:bg-indigo-400 rounded-full animate-bounce delay-300"></div>
            </div>
          )}

          {chatError && !isLoading && (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-xl">
              <div className="flex items-start gap-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
                <span className="shrink-0">⚠️</span>
                <span>{chatError}</span>
              </div>
              {pendingRetry && (
                <button
                  onClick={handleRetry}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="p-3 sm:p-4 md:p-6 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 transition-colors duration-300 shrink-0">
          <div className="max-w-4xl mx-auto">
            {selectedImage && (
              <div className="mb-3 relative inline-block">
                <img
                  src={`data:${selectedImage.mimeType};base64,${selectedImage.data}`}
                  alt="Attached study resource"
                  className="h-16 w-16 sm:h-20 sm:w-20 object-cover rounded-2xl border-2 border-indigo-100 dark:border-slate-700 shadow-md"
                />
                <button
                  onClick={() => setSelectedImage(null)}
                  className="absolute -top-2 -right-2 bg-rose-500 text-white rounded-full w-6 h-6 flex items-center justify-center shadow-md hover:bg-rose-600 transition-colors font-bold text-xs cursor-pointer"
                  aria-label="Remove attachment"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="flex gap-2 sm:gap-3 items-end">
              <div className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl sm:rounded-[1.5rem] p-1 flex items-center gap-0.5 sm:gap-1 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-inner">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 sm:p-3 rounded-xl text-slate-400 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700 transition-all cursor-pointer shrink-0"
                  title="Attach screenshot or diagram"
                  aria-label="Attach image"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    ></path>
                  </svg>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        const result = reader.result as string;
                        setSelectedImage({ data: result.split(',')[1], mimeType: file.type });
                      };
                      reader.readAsDataURL(file);
                    }
                    e.target.value = '';
                  }}
                  accept="image/*"
                  className="hidden"
                />

                <input
                  type="text"
                  dir="auto"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Ask Buddy anything..."
                  className={`flex-1 min-w-0 bg-transparent border-none focus:ring-0 px-2 sm:px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none ${
                    hasUrduScript(input) ? 'urdu-input text-right' : ''
                  }`}
                />

                <button
                  onClick={toggleListening}
                  className={`p-2.5 sm:p-3 rounded-xl transition-all shrink-0 cursor-pointer ${
                    isListening
                      ? 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 animate-pulse'
                      : 'text-slate-400 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700'
                  }`}
                  title="Dictate with microphone"
                  aria-label="Dictate message"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                    ></path>
                  </svg>
                </button>
              </div>

              <button
                onClick={handleSend}
                disabled={isLoading || (!input.trim() && !selectedImage)}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-white w-11 h-11 sm:w-12 sm:h-12 rounded-2xl shadow-lg transition-all active:scale-95 shrink-0 flex items-center justify-center cursor-pointer"
                aria-label="Send message"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"></path>
                </svg>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mt-2.5">
              <button
                onClick={() => {
                  if (input.trim()) {
                    navigator.clipboard?.writeText(input);
                    showNotice('Copied!');
                  } else {
                    showNotice('Type something first');
                  }
                }}
                className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition-all cursor-pointer"
              >
                {copyNotice || '📋 Copy Prompt'}
              </button>
              <button
                onClick={() => {
                  const presets = [
                    'Explain photosynthesis step-by-step with a simple analogy.',
                    'Highlight the key formulas and definitions for Newton’s three laws of motion.',
                    'Summarize how mitosis differs from meiosis in simple bullet points.',
                    'Help me understand how supply and demand determine market prices.',
                  ];
                  setInput(presets[Math.floor(Math.random() * presets.length)]);
                }}
                className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition-all cursor-pointer"
              >
                ✨ Sample Prompt
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatView;
