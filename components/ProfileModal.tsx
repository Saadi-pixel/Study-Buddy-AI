import React, { useState, useEffect } from 'react';
import type { UserProfile } from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onSave: (newUserData: UserProfile) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, currentUser, onSave }) => {
  const [name, setName] = useState(currentUser.name);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName(currentUser.name);
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter your name.');
      return;
    }

    onSave({ name: trimmedName });
    setSuccessMsg('Name updated!');
    setTimeout(() => {
      onClose();
    }, 600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 overflow-y-auto"
      id="profile-modal-overlay"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        id="profile-modal-container"
      >
        <div className="h-20 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 text-white flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
            title="Close Settings"
            aria-label="Close profile modal"
          >
            ✕
          </button>
        </div>

        <div className="px-6 pb-6 relative">
          <div className="flex justify-between items-end -mt-10 mb-4">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 border-4 border-white dark:border-slate-900 shadow-lg text-white font-black text-2xl flex items-center justify-center">
              {name ? name.trim().charAt(0).toUpperCase() : 'S'}
            </div>
            <div className="flex gap-1.5 items-center bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-full border border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Student
            </div>
          </div>

          <h2 className="text-lg font-black text-slate-800 dark:text-white leading-none">
            Edit Name
          </h2>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Update the name shown in your StudyBuddy workspace.
          </p>

          {errorMsg && (
            <div className="mt-4 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 text-xs font-bold p-3 rounded-xl border border-rose-200 dark:border-rose-900/40">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="mt-4 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/40">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4 mt-5">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-name-input"
                className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Your Name
              </label>
              <input
                id="profile-name-input"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter your name"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
              />
            </div>

            <div className="flex gap-3 justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 font-black text-xs uppercase tracking-widest transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-widest rounded-xl shadow-lg transition-all cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
