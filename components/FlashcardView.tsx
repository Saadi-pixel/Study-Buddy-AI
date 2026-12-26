import React, { useState, useRef } from 'react';
import type { Flashcard } from '../types';
import { generateFlashcards, type ImageAttachment } from '../geminiService';
import { getTextDir, hasUrduScript, stripDevanagari } from '../utils/language';

interface FlashcardViewProps {
  initialTopic: string;
  onTopicChange: (topic: string) => void;
}

const SAMPLE_FLASHCARD_TOPIC = 'Cellular Respiration and ATP';

const FlashcardView: React.FC<FlashcardViewProps> = ({ initialTopic, onTopicChange }) => {
  const [topic, setTopic] = useState(initialTopic);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runGenerate = async (topicOverride?: string) => {
    const activeTopic = topicOverride ?? topic;
    if ((!activeTopic.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    onTopicChange(activeTopic || 'Study Resource Deck');
    try {
      const res = await generateFlashcards(
        activeTopic || 'Create flashcards for this study resource image material.',
        selectedImage || undefined
      );
      if (!res.length) {
        throw new Error('No flashcards were generated. Please try again.');
      }
      setCards(res);
      setCurrentIndex(0);
      setIsFlipped(false);
    } catch (err) {
      console.error(err);
      setCards([]);
      setError(err instanceof Error ? err.message : 'Could not create flashcards. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrySample = async () => {
    setSelectedImage(null);
    setTopic(SAMPLE_FLASHCARD_TOPIC);
    await runGenerate(SAMPLE_FLASHCARD_TOPIC);
  };

  const selectCard = (index: number) => {
    setIsFlipped(false);
    setCurrentIndex(index);
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950 transition-colors duration-300">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center gap-3 shrink-0 z-10 shadow-sm transition-colors duration-300">
        <div className="flex flex-col min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
            Flashcard Deck
          </h2>
          <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1 truncate">
            Active Topic: {topic || 'None'}
          </p>
        </div>

        <div className="flex-1 max-w-md mx-4 hidden md:block">
          <div className="relative">
            <input
              type="text"
              dir="auto"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runGenerate()}
              placeholder="What topic should we master?"
              className={`w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-4 pr-28 py-2 text-sm font-bold focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500 transition-all text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none ${
                hasUrduScript(topic) ? 'urdu-input text-right' : ''
              }`}
            />
            <button
              onClick={() => runGenerate()}
              disabled={isLoading || (!topic.trim() && !selectedImage)}
              className="absolute right-1.5 top-1.5 bottom-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:bg-slate-200 dark:disabled:bg-slate-800 cursor-pointer"
            >
              {isLoading ? 'Creating...' : 'Generate'}
            </button>
          </div>
        </div>

        <button
          onClick={() => {
            setCards([]);
            setTopic('');
            setSelectedImage(null);
            setError(null);
          }}
          className="text-[10px] font-black text-slate-400 hover:text-rose-600 uppercase tracking-widest transition-colors shrink-0 cursor-pointer"
        >
          New Deck
        </button>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {cards.length > 0 && !isLoading ? (
          <>
            <aside className="w-80 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto p-6 hidden lg:block transition-colors duration-300">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em]">
                  Knowledge Stack
                </h3>
                <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 px-2.5 py-1 rounded-full text-[10px] font-black">
                  {cards.length} Cards
                </span>
              </div>
              <div className="space-y-3">
                {cards.map((card, i) => (
                  <button
                    key={i}
                    onClick={() => selectCard(i)}
                    className={`w-full text-left p-4 rounded-2xl transition-all border-2 cursor-pointer ${
                      currentIndex === i
                        ? 'bg-indigo-50 dark:bg-indigo-950 border-indigo-600 dark:border-indigo-500 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 mb-1">
                      CARD 0{i + 1}
                    </div>
                    <p
                      dir={getTextDir(card.question)}
                      className={`text-xs font-bold text-slate-700 dark:text-slate-200 line-clamp-2 ${
                        hasUrduScript(card.question) ? 'urdu-text text-right' : ''
                      }`}
                    >
                      {stripDevanagari(card.question)}
                    </p>
                  </button>
                ))}
              </div>
            </aside>

            <main className="flex-1 p-4 sm:p-8 flex flex-col items-center justify-center bg-slate-50/50 dark:bg-slate-950/25 overflow-y-auto">
              <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.3em] mb-6 sm:mb-10">
                Tap card to reveal answer
              </div>

              <div
                onClick={() => setIsFlipped(!isFlipped)}
                className="group relative w-full max-w-2xl min-h-[260px] sm:min-h-[320px] aspect-[4/3] sm:aspect-[16/10] cursor-pointer [perspective:2000px]"
              >
                <div
                  className={`relative h-full w-full rounded-3xl sm:rounded-[3rem] transition-all duration-700 [transform-style:preserve-3d] shadow-2xl dark:shadow-none ${
                    isFlipped ? '[transform:rotateY(180deg)]' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="absolute inset-0 h-full w-full rounded-3xl sm:rounded-[3rem] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-12 flex flex-col justify-between [backface-visibility:hidden]">
                    <div className="flex justify-between items-center text-[10px] font-black tracking-widest text-slate-400 uppercase">
                      <span>Study Question</span>
                      <span className="bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-3 py-1 rounded-full">
                        Card {currentIndex + 1}
                      </span>
                    </div>
                    <p
                      dir={getTextDir(cards[currentIndex]?.question)}
                      className={`text-xl sm:text-3xl text-center font-black tracking-tight text-slate-800 dark:text-white my-auto px-2 leading-tight overflow-y-auto max-h-48 ${
                        hasUrduScript(cards[currentIndex]?.question) ? 'urdu-text-center' : ''
                      }`}
                    >
                      {stripDevanagari(cards[currentIndex]?.question ?? '')}
                    </p>
                    <div className="text-center text-[9px] font-extrabold uppercase tracking-widest text-indigo-500 select-none">
                      Tap to Reveal Answer ↩
                    </div>
                  </div>

                  {/* Back */}
                  <div className="absolute inset-0 h-full w-full rounded-3xl sm:rounded-[3rem] bg-indigo-600 dark:bg-indigo-950 text-white border border-indigo-700 p-6 sm:p-12 flex flex-col justify-between [backface-visibility:hidden] [transform:rotateY(180deg)]">
                    <div className="flex justify-between items-center text-[10px] font-black tracking-widest text-indigo-200 uppercase">
                      <span>Answer</span>
                      <span className="bg-indigo-700 dark:bg-indigo-900 px-3 py-1 rounded-full">
                        Card {currentIndex + 1}
                      </span>
                    </div>
                    <p
                      dir={getTextDir(cards[currentIndex]?.answer)}
                      className={`text-base sm:text-2xl text-center font-bold tracking-tight text-white my-auto px-2 overflow-y-auto max-h-48 ${
                        hasUrduScript(cards[currentIndex]?.answer) ? 'urdu-text-center' : ''
                      }`}
                    >
                      {stripDevanagari(cards[currentIndex]?.answer ?? '')}
                    </p>
                    <div className="text-center text-[9px] font-extrabold uppercase tracking-widest text-indigo-200 select-none">
                      Tap to Flip Back ↪
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6 mt-8 sm:mt-10">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFlipped(false);
                    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : cards.length - 1));
                  }}
                  className="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center font-black transition-all cursor-pointer shadow-sm active:scale-95"
                  aria-label="Previous card"
                >
                  ←
                </button>
                <div className="text-xs font-black uppercase tracking-widest text-slate-400">
                  {currentIndex + 1} / {cards.length}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFlipped(false);
                    setCurrentIndex((prev) => (prev < cards.length - 1 ? prev + 1 : 0));
                  }}
                  className="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center font-black transition-all cursor-pointer shadow-sm active:scale-95"
                  aria-label="Next card"
                >
                  →
                </button>
              </div>
            </main>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 text-center bg-[#F8FAFC] dark:bg-slate-950 w-full overflow-y-auto">
            {isLoading ? (
              <div className="flex flex-col items-center gap-6">
                <div className="relative">
                  <div className="w-20 h-20 border-8 border-indigo-100 dark:border-indigo-950 border-t-indigo-600 rounded-full animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center text-2xl">📇</div>
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-black text-slate-800 dark:text-slate-200 tracking-tight">
                    Organizing Cards...
                  </h3>
                  <p className="text-slate-400 font-bold uppercase text-[10px] tracking-widest animate-pulse">
                    Building 5 Flashcards for you
                  </p>
                </div>
              </div>
            ) : (
              <div className="max-w-md w-full space-y-5">
                <div className="text-6xl grayscale opacity-25">📇</div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-200 tracking-tight uppercase">
                  Master Your Materials
                </h3>
                <p className="text-slate-400 dark:text-slate-500 font-bold leading-relaxed italic text-sm">
                  Enter a topic, attach a screenshot, or tap "Try a sample".
                </p>

                {error && (
                  <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-4 flex flex-col gap-3 text-left">
                    <div className="flex items-start gap-2 text-sm font-semibold text-rose-700 dark:text-rose-300">
                      <span>⚠️</span>
                      <span>{error}</span>
                    </div>
                    <button
                      onClick={() => runGenerate()}
                      className="self-start px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-8 shadow-2xl dark:shadow-none space-y-4 text-left">
                  <div className="flex flex-wrap gap-2 items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                      Study Resource
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTrySample}
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer"
                      >
                        Try a sample
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer"
                      >
                        📸 Screenshot
                      </button>
                    </div>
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
                  </div>

                  {selectedImage && (
                    <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400 p-3 rounded-xl text-[10px] font-black">
                      <span>✓ Screenshot Attached</span>
                      <button
                        type="button"
                        onClick={() => setSelectedImage(null)}
                        className="text-rose-500 font-black text-xs hover:text-rose-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
                      Topic
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && runGenerate()}
                      placeholder="e.g. Cellular Respiration and Krebs Cycle"
                      className={`w-full bg-slate-50 focus:bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-slate-700 dark:text-slate-200 ${
                        hasUrduScript(topic) ? 'urdu-input text-right' : ''
                      }`}
                    />
                  </div>

                  <button
                    onClick={() => runGenerate()}
                    disabled={isLoading || (!topic.trim() && !selectedImage)}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase py-3.5 rounded-xl text-xs tracking-widest shadow-xl transition-all cursor-pointer active:scale-[0.98] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400"
                  >
                    Generate Deck 📇
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default FlashcardView;
