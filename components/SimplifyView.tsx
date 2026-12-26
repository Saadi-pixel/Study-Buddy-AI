import React, { useState, useRef } from 'react';
import { simplifyText, type ImageAttachment } from '../geminiService';
import { FormattedText } from './FormattedText';
import { hasUrduScript } from '../utils/language';

const SimplifyView: React.FC = () => {
  const [input, setInput] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSimplify = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const simplified = await simplifyText(
        input || 'De-clutter and simplify this complex visual material.',
        selectedImage || undefined
      );
      setResult(simplified);
    } catch (err) {
      console.error(err);
      setResult('');
      setError(err instanceof Error ? err.message : 'Could not simplify right now. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950 transition-colors duration-300">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0 z-10 shadow-sm">
        <div className="flex flex-col min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
            Simple Explainer
          </h2>
          <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">
            Beginner-Friendly Summaries
          </p>
        </div>
        <span className="text-xl shrink-0">✨</span>
      </header>

      <div className="flex-1 w-full max-w-4xl mx-auto p-4 sm:p-8 space-y-6 sm:space-y-8 overflow-y-auto">
        <div className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-xl dark:shadow-none">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <label className="block text-[10px] font-black text-indigo-500 uppercase tracking-widest">
              Complex Study Material
            </label>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                type="button"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 dark:bg-indigo-950/40 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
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
                <div className="flex items-center gap-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/25 dark:text-emerald-400 px-2 py-1 rounded-lg text-[10px] font-extrabold">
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
            placeholder="Paste your difficult textbook paragraph or complex concept here..."
            className={`w-full h-40 sm:h-48 bg-slate-50 dark:bg-slate-800 border border-slate-150 dark:border-slate-700 rounded-2xl p-4 sm:p-6 focus:outline-none focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500 transition-all shadow-inner resize-none text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed font-semibold ${hasUrduScript(input) ? 'urdu-input text-right' : ''}`}
          />

          <div className="mt-5 flex justify-end">
            <button
              onClick={handleSimplify}
              disabled={isLoading || (!input.trim() && !selectedImage)}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white px-8 py-3.5 rounded-2xl font-black transition-all shadow-lg uppercase tracking-widest text-xs active:scale-95 cursor-pointer"
            >
              {isLoading ? 'Simplifying...' : 'Simplify it ✨'}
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
              onClick={handleSimplify}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading && (
          <div className="py-16 flex flex-col items-center space-y-4">
            <div className="w-14 h-14 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
            <p className="text-indigo-600 font-black text-[10px] uppercase tracking-widest animate-pulse">
              Making it easy to understand...
            </p>
          </div>
        )}

        {result && !isLoading && (
          <div>
            <div className="flex items-start gap-3 sm:gap-5">
              <div className="hidden sm:flex w-12 h-12 bg-indigo-600 rounded-2xl shadow-xl items-center justify-center text-2xl shrink-0">
                💡
              </div>
              <div className="flex-1 min-w-0 bg-white dark:bg-slate-900 rounded-3xl sm:rounded-tl-none border border-indigo-50 dark:border-slate-800 p-5 sm:p-8 shadow-2xl dark:shadow-none">
                <FormattedText text={result} />
              </div>
            </div>
            <div className="flex justify-center mt-8">
              <button
                onClick={() => {
                  setInput('');
                  setResult('');
                  setError(null);
                }}
                className="text-[10px] font-black text-slate-400 hover:text-indigo-600 uppercase tracking-widest transition-colors cursor-pointer"
              >
                Clear Results
              </button>
            </div>
          </div>
        )}

        {!result && !isLoading && !error && (
          <div className="py-14 text-center opacity-30">
            <div className="text-7xl mb-5 grayscale">📖</div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-200 uppercase tracking-tight">
              Ready to de-clutter
            </h3>
            <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-3 font-bold italic text-sm sm:text-base">
              Drop some knowledge above and I'll make it digestible.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default SimplifyView;
