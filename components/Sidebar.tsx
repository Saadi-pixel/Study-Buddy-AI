import React from 'react';
import { View } from '../types';

interface SidebarProps {
  currentView: View;
  onViewChange: (view: View) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  userName?: string;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  theme,
  onToggleTheme,
  userName,
  onLogout,
  onOpenProfile,
  isOpen = false,
  onClose,
}) => {
  const navItems = [
    { id: View.CHAT, label: 'Chat Assistant', icon: '💬' },
    { id: View.TEACH_ME, label: 'Teach Me', icon: '🏫' },
    { id: View.SIMPLIFY, label: 'Simple Explainer', icon: '✨' },
    { id: View.KEY_POINTS, label: 'Revision Pins', icon: '📌' },
    { id: View.SUMMARY, label: 'Exam Summary', icon: '📋' },
    { id: View.TEXT_QUIZ, label: 'Text to Quiz', icon: '🧪' },
    { id: View.FLASHCARDS, label: 'Flashcards', icon: '📇' },
    { id: View.QUIZ, label: 'Quiz Time', icon: '📝' },
    { id: View.VOICE, label: 'Real-time Tutor', icon: '🎙️' },
  ];

  const getInitials = (nameStr?: string) => {
    if (!nameStr) return 'S';
    return nameStr.trim().charAt(0).toUpperCase();
  };

  const handleNavClick = (view: View) => {
    onViewChange(view);
    if (onClose) onClose();
  };

  return (
    <>
      {/* Mobile backdrop overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] z-40 md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 w-72 max-w-[85vw] md:w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full shadow-2xl md:shadow-sm z-50 md:z-20 transition-transform duration-300 ease-in-out shrink-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        aria-label="Main navigation"
      >
        <div className="p-5 sm:p-6 flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between gap-3 mb-6 md:mb-8">
            <div className="flex items-center gap-3 cursor-default min-w-0">
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white text-2xl shadow-lg shadow-indigo-100 dark:shadow-none shrink-0">
                🎓
              </div>
              <div className="min-w-0">
                <h1 className="text-xl font-black tracking-tight text-slate-800 dark:text-slate-100 leading-none">
                  Study<span className="text-indigo-600">Buddy</span>
                </h1>
                <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mt-1">
                  AI Assistant
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="md:hidden w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center text-sm font-black hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0"
              aria-label="Close menu"
            >
              ✕
            </button>
          </div>

          <nav className="space-y-1 overflow-y-auto flex-1 pr-1 -mr-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                  currentView === item.id
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100 dark:shadow-none'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="text-lg opacity-90 shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto shrink-0">
          {/* Theme Switcher */}
          <div className="px-5 sm:px-6 mb-2">
            <button
              onClick={onToggleTheme}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all font-bold text-xs text-slate-600 dark:text-slate-300 group cursor-pointer"
              title="Toggle Light/Dark Mode"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-base group-hover:rotate-12 transition-transform duration-300">
                  {theme === 'light' ? '☀️' : '🌙'}
                </span>
                <span>{theme === 'light' ? 'Light Mode' : 'Dark Mode'}</span>
              </div>
              <div className="w-8 h-5 bg-slate-200 dark:bg-indigo-600 rounded-full p-0.5 transition-colors relative flex items-center">
                <div
                  className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform duration-300 ${
                    theme === 'dark' ? 'translate-x-3' : 'translate-x-0'
                  }`}
                ></div>
              </div>
            </button>
          </div>

          {/* User Identity Profile Block with Log Out */}
          {userName && (
            <div className="px-5 sm:px-6 pb-5 pt-1">
              <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50/45 dark:bg-indigo-950/20 border border-indigo-100/40 dark:border-indigo-900/40">
                <button
                  onClick={() => {
                    if (onOpenProfile) onOpenProfile();
                    if (onClose) onClose();
                  }}
                  className="flex items-center gap-2.5 text-left group/profile focus:outline-none cursor-pointer transition-all hover:opacity-90 active:scale-95 flex-1 min-w-0"
                  title="Edit Name"
                >
                  <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-sm select-none shrink-0">
                    {getInitials(userName)}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className="text-xs font-black text-slate-800 dark:text-slate-200 leading-none truncate"
                      title={userName}
                    >
                      {userName}
                    </span>
                    <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-1">
                      Edit Name
                    </span>
                  </div>
                </button>
                {onLogout && (
                  <button
                    onClick={onLogout}
                    className="p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-400 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                    title="Change user / Sign out"
                    aria-label="Sign out"
                  >
                    🚪
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
