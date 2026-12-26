import React, { useState, useEffect } from 'react';
import { View, type UserProfile } from './types';
import Sidebar from './components/Sidebar';
import ChatView from './components/ChatView';
import FlashcardView from './components/FlashcardView';
import QuizView from './components/QuizView';
import VoiceView from './components/VoiceView';
import SimplifyView from './components/SimplifyView';
import SummaryView from './components/SummaryView';
import TextQuizView from './components/TextQuizView';
import KeyPointsView from './components/KeyPointsView';
import TeachMeView from './components/TeachMeView';
import { AuthScreen } from './components/AuthScreen';
import { ProfileModal } from './components/ProfileModal';

const ACTIVE_USER_KEY = 'studybuddy_active_user';
const LEGACY_USERS_KEY = 'studybuddy_registered_users';

const loadActiveUser = (): UserProfile | null => {
  try {
    // Always remove deprecated registered users DB key
    localStorage.removeItem(LEGACY_USERS_KEY);
    const saved = localStorage.getItem(ACTIVE_USER_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as { name?: unknown };
    if (typeof parsed?.name === 'string' && parsed.name.trim()) {
      const normalized: UserProfile = { name: parsed.name.trim() };
      // Normalize stored shape to name-only
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(normalized));
      return normalized;
    }
    return null;
  } catch {
    return null;
  }
};

const VIEW_TITLES: Record<View, string> = {
  [View.CHAT]: 'Chat Assistant',
  [View.TEACH_ME]: 'Teach Me',
  [View.SIMPLIFY]: 'Simple Explainer',
  [View.KEY_POINTS]: 'Revision Pins',
  [View.SUMMARY]: 'Exam Summary',
  [View.TEXT_QUIZ]: 'Text to Quiz',
  [View.FLASHCARDS]: 'Flashcards',
  [View.QUIZ]: 'Quiz Time',
  [View.VOICE]: 'Live Tutor',
};

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>(View.CHAT);
  const [topic, setTopic] = useState<string>('');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(() => loadActiveUser());

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('studybuddy_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_USERS_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('studybuddy_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleAuthenticate = (userData: UserProfile) => {
    const normalized: UserProfile = { name: userData.name.trim() };
    setUser(normalized);
    try {
      localStorage.removeItem(LEGACY_USERS_KEY);
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(normalized));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setUser(null);
    setIsSidebarOpen(false);
    try {
      localStorage.removeItem(ACTIVE_USER_KEY);
    } catch {
      // ignore
    }
  };

  const renderView = () => {
    switch (currentView) {
      case View.CHAT:
        return <ChatView />;
      case View.FLASHCARDS:
        return <FlashcardView initialTopic={topic} onTopicChange={setTopic} />;
      case View.QUIZ:
        return <QuizView initialTopic={topic} onTopicChange={setTopic} />;
      case View.VOICE:
        return <VoiceView />;
      case View.SIMPLIFY:
        return <SimplifyView />;
      case View.SUMMARY:
        return <SummaryView />;
      case View.TEXT_QUIZ:
        return <TextQuizView />;
      case View.KEY_POINTS:
        return <KeyPointsView />;
      case View.TEACH_ME:
        return <TeachMeView />;
      default:
        return <ChatView />;
    }
  };

  if (!user) {
    return <AuthScreen onAuthenticate={handleAuthenticate} />;
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <Sidebar
        currentView={currentView}
        onViewChange={setCurrentView}
        theme={theme}
        onToggleTheme={toggleTheme}
        userName={user.name}
        onLogout={handleLogout}
        onOpenProfile={() => setIsProfileOpen(true)}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0 relative overflow-hidden bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
        {/* Mobile top navigation bar with slide-out menu toggle */}
        <div className="md:hidden h-14 px-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
              aria-label="Open menu"
              title="Open navigation menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="font-black text-sm text-slate-800 dark:text-slate-100 truncate">
              {VIEW_TITLES[currentView]}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-sm cursor-pointer"
              aria-label="Toggle theme"
              title="Toggle theme"
            >
              {theme === 'light' ? '☀️' : '🌙'}
            </button>
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center cursor-pointer"
              aria-label="Edit name"
              title={user.name}
            >
              {user.name.trim().charAt(0).toUpperCase()}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {renderView()}
        </div>
      </main>

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={user}
        onSave={handleAuthenticate}
      />
    </div>
  );
};

export default App;
