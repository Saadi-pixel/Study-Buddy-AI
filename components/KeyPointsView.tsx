import React, { useState, useRef } from 'react';
import { extractKeyPoints, type ImageAttachment } from '../geminiService';
import { FormattedText } from './FormattedText';
import { hasUrduScript } from '../utils/language';

const KeyPointsView: React.FC = () => {
  const [input, setInput] = useState('');
  const [points, setPoints] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExtract = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await extractKeyPoints(
        input || 'Find and construct revision pins out of this study visual.',
        selectedImage || undefined
      );
      if (!result.length) {
        throw new Error('No key points were extracted. Please try again.');
      }
      setPoints(result);
    } catch (err) {
      console.error(err);
      setPoints([]);
      setError(err instanceof Error ? err.message : 'Could not extract key points right now. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`flex flex-col h-full transition-colors duration-500 ${
        focusMode ? 'bg-amber-50 dark:bg-slate-950' : 'bg-slate-50 dark:bg-slate-950'
      }`}
    >
      <header className="w-full px-4 sm:px-8 py-4 sm:py-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap justify-between items-center gap-3 shrink-0">
        <div>
          <h2 className="text-base sm:text-xl font-semibold text-slate-800 dark:text-slate-100">Revision Pins</h2>
          <p className="text-xs sm:text-sm text-slate-500">Pick out the most important bits for quick study.</p>
        </div>
        {points.length > 0 && (
          <button
            onClick={() => setFocusMode(!focusMode)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
              focusMode ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {focusMode ? 'Focus Mode ON 🎯' : 'Focus Mode'}
          </button>
        )}
      </header>

      <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-8 overflow-y-auto space-y-6 sm:space-y-8">
        {!focusMode && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                The Big Text
              </label>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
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
                  <div className="flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-1 rounded-lg text-[10px] font-extrabold">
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
              placeholder="Paste your chapter, article, or notes here..."
              className={`w-full h-36 sm:h-40 bg-slate-50 border border-slate-200 rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-amber-400 transition-all resize-none text-sm sm:text-base text-slate-700 ${hasUrduScript(input) ? 'urdu-input text-right' : ''}`}
            />

            <div className="mt-4 flex justify-end">
              <button
                onClick={handleExtract}
                disabled={isLoading || (!input.trim() && !selectedImage)}
                className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white px-8 py-3 rounded-xl font-bold transition-all shadow-md cursor-pointer"
              >
                {isLoading ? 'Extracting...' : 'Pin Key Points 📌'}
              </button>
            </div>
          </div>
        )}

        {error && !isLoading && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
            <button
              onClick={handleExtract}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {points.length > 0 && !isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {points.map((point, i) => (
              <div
                key={i}
                className="bg-white dark:bg-slate-900 border-l-4 border-amber-400 rounded-xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow relative group"
              >
                <div className="absolute top-4 right-4 text-amber-200 group-hover:text-amber-400 transition-colors">
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z" />
                  </svg>
                </div>
                <div className="text-slate-700 dark:text-slate-200 leading-relaxed pr-6 font-semibold">
                  <FormattedText text={point} />
                </div>
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="py-16 flex flex-col items-center space-y-4">
            <div className="w-12 h-12 border-4 border-amber-100 border-t-amber-500 rounded-full animate-spin"></div>
            <p className="text-amber-600 font-medium italic text-sm">Finding the needles in the haystack...</p>
          </div>
        )}

        {points.length === 0 && !isLoading && !error && (
          <div className="flex flex-col items-center justify-center py-14 opacity-25">
            <div className="text-7xl mb-4">📌</div>
            <p className="text-lg font-medium text-slate-600">No pins extracted yet.</p>
          </div>
        )}

        {points.length > 0 && !focusMode && (
          <div className="flex justify-center pt-4">
            <button
              onClick={() => {
                setPoints([]);
                setInput('');
                setError(null);
              }}
              className="text-slate-400 hover:text-slate-600 text-sm font-medium transition-colors cursor-pointer"
            >
              Start over with new text
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default KeyPointsView;
