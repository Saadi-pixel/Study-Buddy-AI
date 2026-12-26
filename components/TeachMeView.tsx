import React, { useState, useRef } from 'react';
import { explainToChild, type ImageAttachment } from '../geminiService';
import { FormattedText } from './FormattedText';
import { hasUrduScript } from '../utils/language';

const TeachMeView: React.FC = () => {
  const [input, setInput] = useState('');
  const [explanation, setExplanation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleTeach = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await explainToChild(
        input || 'De-clutter and explain this study visual.',
        selectedImage || undefined
      );
      setExplanation(result);
    } catch (err) {
      console.error(err);
      setExplanation('');
      setError(err instanceof Error ? err.message : 'Could not generate explanation. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0 z-10 shadow-sm">
        <div className="flex flex-col min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
            Deep Explainer
          </h2>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
            Simplified Learning Mode
          </p>
        </div>
        <div className="w-9 h-9 sm:w-10 sm:h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-lg sm:text-xl shrink-0">
          🏫
        </div>
      </header>

      <div className="flex-1 w-full max-w-4xl mx-auto p-4 sm:p-8 overflow-y-auto space-y-6 sm:space-y-8">
        <div className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-[2.5rem] border border-indigo-100 dark:border-slate-800 p-5 sm:p-8 shadow-xl shadow-indigo-50/50 dark:shadow-none">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <label className="block text-[10px] font-black text-indigo-500 uppercase tracking-[0.2em]">
              Topic to Demystify
            </label>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                type="button"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
              >
                📸 Attach Image
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setSelectedImage({
                        data: (reader.result as string).split(',')[1],
                        mimeType: file.type,
                      });
                    };
                    reader.readAsDataURL(file);
                  }
                  e.target.value = '';
                }}
                accept="image/*"
                className="hidden"
              />
              {selectedImage && (
                <div className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-1 rounded-lg text-[10px] font-extrabold">
                  <span>Attached ✓</span>
                  <button
                    onClick={() => setSelectedImage(null)}
                    className="text-rose-500 font-black hover:text-rose-700 ml-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>

          <textarea
            dir="auto"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What's confusing? (e.g. 'Photosynthesis', 'Inflation', 'Black Holes')..."
            className={`w-full h-32 sm:h-36 bg-slate-50 border border-slate-100 rounded-2xl sm:rounded-3xl p-4 sm:p-6 focus:outline-none focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500 transition-all resize-none text-slate-700 leading-relaxed text-base sm:text-xl font-bold placeholder:text-slate-400 ${hasUrduScript(input) ? 'urdu-input text-right' : ''}`}
          />

          <div className="mt-5 flex justify-center">
            <button
              onClick={handleTeach}
              disabled={isLoading || (!input.trim() && !selectedImage)}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white px-8 sm:px-12 py-4 rounded-2xl sm:rounded-[2rem] font-black text-xs sm:text-sm uppercase tracking-[0.15em] transition-all shadow-xl active:scale-95 cursor-pointer"
            >
              {isLoading ? 'Thinking...' : 'Explain it simply! 🚀'}
            </button>
          </div>
        </div>

        {error && !isLoading && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
            <button
              onClick={handleTeach}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {explanation && !isLoading && (
          <div>
            <div className="flex items-start gap-3 sm:gap-5">
              <div className="hidden sm:flex w-12 h-12 bg-indigo-600 rounded-2xl shadow-xl items-center justify-center text-2xl shrink-0">
                💡
              </div>
              <div className="flex-1 min-w-0 bg-white dark:bg-slate-900 rounded-3xl sm:rounded-tl-none border border-indigo-50 dark:border-slate-800 p-5 sm:p-8 shadow-2xl">
                <p className="text-lg sm:text-2xl text-slate-800 dark:text-white leading-tight mb-5 font-black italic">
                  "Here's the simple idea..."
                </p>
                <FormattedText text={explanation} />
              </div>
            </div>
            <div className="flex justify-center mt-8 mb-6">
              <button
                onClick={() => {
                  setExplanation('');
                  setInput('');
                  setError(null);
                }}
                className="flex items-center gap-2 px-6 py-3 rounded-full hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <span className="text-indigo-600 font-black text-xs uppercase tracking-widest">
                  New Topic
                </span>
                <span>➡️</span>
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <div className="py-16 flex flex-col items-center space-y-5">
            <div className="relative">
              <div className="w-16 h-16 border-8 border-indigo-50 border-t-indigo-600 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center text-xl">⚡</div>
            </div>
            <p className="text-indigo-600 font-black text-[10px] uppercase tracking-[0.25em] animate-pulse">
              Filtering through the noise...
            </p>
          </div>
        )}

        {!explanation && !isLoading && !error && (
          <div className="py-14 flex flex-col items-center text-center opacity-40">
            <div className="text-7xl mb-5 grayscale opacity-60">🧩</div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-tight">
              Complexity Ends Here.
            </h3>
            <p className="text-slate-500 max-w-sm mt-3 font-bold italic text-sm sm:text-base">
              I'll strip away the jargon and explain things as they should be: simple.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TeachMeView;
