import React, { useState, useEffect } from 'react';
import type { UserProfile } from '../types';

interface AuthScreenProps {
  onAuthenticate: (userData: UserProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticate }) => {
  const [name, setName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Clean up legacy registered users key from localStorage
  useEffect(() => {
    try {
      localStorage.removeItem('studybuddy_registered_users');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter your name to get started.');
      return;
    }
    setErrorMsg('');
    onAuthenticate({ name: trimmedName });
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-slate-900 text-slate-100 flex-col p-4 sm:p-6 overflow-y-auto relative select-none font-sans">
      {/* Subtle grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-[0.2]" />
      <div className="absolute top-0 left-0 right-0 h-96 bg-gradient-to-b from-indigo-900/40 via-purple-900/10 to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-md w-full bg-slate-900/95 border border-slate-800 shadow-2xl rounded-[2rem] sm:rounded-[2.5rem] p-6 sm:p-10 relative z-10">
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-16 h-16 bg-gradient-to-tr from-emerald-500 to-indigo-600 rounded-2xl flex items-center justify-center text-white text-3xl mb-4 border border-indigo-400/20 shadow-lg">
            🧠
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white leading-none tracking-tight">
            StudyBuddy <span className="text-emerald-400">AI</span>
          </h1>
          <p className="text-[10px] font-black text-indigo-300 uppercase tracking-[0.25em] mt-2">
            Interactive Multimodal Study Assistant
          </p>
          <p className="text-xs sm:text-sm font-medium text-slate-400 mt-4 leading-relaxed max-w-xs">
            Simplify tough concepts, build flashcards, take quizzes, and practice with a live voice tutor.
          </p>
        </div>

        {errorMsg && (
          <div className="bg-rose-950/40 text-rose-400 text-xs font-bold p-3.5 rounded-xl mb-4 text-center border border-rose-900/30">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="student-name-input"
              className="block text-[10px] font-black uppercase tracking-widest text-slate-400 pl-1"
            >
              Enter your name
            </label>
            <input
              id="student-name-input"
              type="text"
              autoFocus
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="e.g. Saad"
              className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3.5 text-sm font-semibold placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-white"
            />
          </div>

          <button
            type="submit"
            className="w-full mt-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black py-4 rounded-2xl text-xs uppercase tracking-widest leading-none shadow-xl transition-all cursor-pointer active:scale-[0.98] border border-indigo-500/20"
          >
            Start
          </button>
        </form>

        <p className="text-center text-[10px] font-semibold text-slate-500 mt-6">
          Your name and chat history are saved only in this browser.
        </p>
      </div>
    </div>
  );
};
