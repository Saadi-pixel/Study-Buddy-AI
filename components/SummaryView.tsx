import React, { useState, useRef } from 'react';
import { summarizeForRevision, type ImageAttachment } from '../geminiService';
import { FormattedText } from './FormattedText';
import { hasUrduScript } from '../utils/language';

const SAMPLE_SUMMARY_TEXT = `Photosynthesis is the process used by plants, algae, and some bacteria to convert light energy into chemical energy stored in glucose. It takes place inside chloroplasts, which contain the green pigment chlorophyll.

The process has two main stages:
1. Light-dependent reactions occur in the thylakoid membranes. Sunlight splits water molecules into oxygen, protons, and electrons. Oxygen is released into the air, and the energy is temporarily stored in ATP and NADPH.
2. The Calvin cycle (light-independent reactions) happens in the stroma. Using ATP and NADPH, the plant converts carbon dioxide from the air into glucose, which serves as food and building material for growth.

Factors affecting photosynthesis include light intensity, carbon dioxide concentration, and temperature. Overall equation: 6CO2 + 6H2O + light energy -> C6H12O6 + 6O2.`;

const SummaryView: React.FC = () => {
  const [input, setInput] = useState('');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runSummarize = async (textOverride?: string) => {
    const textToUse = textOverride ?? input;
    if ((!textToUse.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await summarizeForRevision(
        textToUse || 'Summarize this revision study material.',
        selectedImage || undefined
      );
      setSummary(res);
    } catch (err) {
      console.error(err);
      setSummary('');
      setError(err instanceof Error ? err.message : 'Could not summarize right now. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrySample = async () => {
    setSelectedImage(null);
    setInput(SAMPLE_SUMMARY_TEXT);
    await runSummarize(SAMPLE_SUMMARY_TEXT);
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0 z-10 shadow-sm">
        <div className="flex flex-col min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
            Exam Summary
          </h2>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
            Revision-Ready Condensation
          </p>
        </div>
        <span className="text-xl shrink-0">📋</span>
      </header>

      <div className="flex-1 w-full max-w-5xl mx-auto p-4 sm:p-8 overflow-y-auto space-y-6 sm:space-y-8">
        <div className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-[2.5rem] border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-none">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Textbook Material
            </label>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleTrySample}
                disabled={isLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
              >
                Try a sample
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                type="button"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                title="Attach study screenshot or textbook page"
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
                      setSelectedImage({ data: (reader.result as string).split(',')[1], mimeType: file.type });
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
            placeholder="Paste your dense textbook pages or lecture notes here..."
            className={`w-full h-36 sm:h-40 bg-slate-50 border border-slate-100 rounded-2xl p-4 sm:p-6 focus:outline-none focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500 transition-all shadow-inner resize-none text-sm sm:text-base text-slate-700 font-semibold ${hasUrduScript(input) ? 'urdu-input text-right' : ''}`}
          />

          <div className="flex flex-wrap justify-between items-center gap-3 mt-4">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  if (input.trim()) {
                    navigator.clipboard?.writeText(input);
                    setPromptCopied(true);
                    setTimeout(() => setPromptCopied(false), 1800);
                  }
                }}
                className="px-3.5 py-2 rounded-xl text-[10px] font-black bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 transition-all uppercase tracking-wider cursor-pointer"
              >
                {promptCopied ? '✓ Copied' : '📋 Copy Text'}
              </button>
            </div>

            <button
              onClick={() => runSummarize()}
              disabled={isLoading || (!input.trim() && !selectedImage)}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white px-8 py-3.5 rounded-2xl font-black transition-all shadow-lg uppercase tracking-widest text-xs active:scale-95 cursor-pointer"
            >
              {isLoading ? 'Processing...' : 'Generate Notes 📝'}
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
              onClick={() => runSummarize()}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {summary && !isLoading && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl sm:rounded-[3rem] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 sm:px-10 py-4 sm:py-6 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                Master Revision Guide
              </span>
              <button
                onClick={handleCopy}
                className={`text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                  copied ? 'text-emerald-600' : 'text-indigo-600 hover:text-indigo-800'
                }`}
              >
                {copied ? '✓ Copied' : 'Copy Guide'}
              </button>
            </div>
            <div className="p-5 sm:p-10">
              <FormattedText text={summary} />
            </div>
          </div>
        )}

        {!summary && !isLoading && !error && (
          <div className="py-14 flex flex-col items-center text-center opacity-40">
            <div className="text-7xl mb-6 grayscale">📋</div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-tight">
              Revision starts here
            </h3>
            <p className="text-slate-500 max-w-sm mt-3 font-bold italic text-sm sm:text-base">
              Paste your notes or tap "Try a sample" above to get a study roadmap.
            </p>
          </div>
        )}

        {isLoading && (
          <div className="py-16 flex flex-col items-center space-y-4">
            <div className="w-14 h-14 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
            <p className="text-indigo-600 font-black text-[10px] uppercase tracking-widest animate-pulse">
              Extracting Core Insights...
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default SummaryView;
