import React, { useState, useRef } from 'react';
import type { QuizQuestion } from '../types';
import { generateQuizFromText, type ImageAttachment } from '../geminiService';
import { getTextDir, hasUrduScript, stripDevanagari } from '../utils/language';

const SAMPLE_QUIZ_TEXT = `The water cycle moves water continuously between the Earth's surface and the atmosphere. Evaporation happens when heat from the sun turns liquid water from oceans, rivers, and lakes into water vapor. Condensation occurs when rising water vapor cools and forms tiny droplets that gather into clouds. Precipitation falls back to Earth as rain, snow, sleet, or hail when cloud droplets become too heavy. Collection gathers water back into rivers, lakes, groundwater, and oceans, restarting the cycle.`;

const TextQuizView: React.FC = () => {
  const [input, setInput] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [quizState, setQuizState] = useState<{
    currentIndex: number;
    score: number;
    showResults: boolean;
    selectedOption: string | null;
    submitted: boolean;
  }>({
    currentIndex: 0,
    score: 0,
    showResults: false,
    selectedOption: null,
    submitted: false,
  });

  const runGenerate = async (textOverride?: string) => {
    const textToUse = textOverride ?? input;
    if ((!textToUse.trim() && !selectedImage) || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await generateQuizFromText(
        textToUse || 'Generate multiple-choice questions for this study resource.',
        selectedImage || undefined
      );
      if (!res.length) {
        throw new Error('The quiz came back empty. Please try again.');
      }
      setQuestions(res);
      setQuizState({
        currentIndex: 0,
        score: 0,
        showResults: false,
        selectedOption: null,
        submitted: false,
      });
    } catch (err) {
      console.error(err);
      setQuestions([]);
      setError(err instanceof Error ? err.message : 'Failed to create quiz. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrySample = async () => {
    setSelectedImage(null);
    setInput(SAMPLE_QUIZ_TEXT);
    await runGenerate(SAMPLE_QUIZ_TEXT);
  };

  const handleOptionSelect = (option: string) => {
    if (quizState.submitted) return;
    setQuizState((prev) => ({ ...prev, selectedOption: option }));
  };

  const handleSubmit = () => {
    if (!quizState.selectedOption) return;
    const isCorrect = quizState.selectedOption === questions[quizState.currentIndex].correctAnswer;
    setQuizState((prev) => ({
      ...prev,
      submitted: true,
      score: isCorrect ? prev.score + 1 : prev.score,
    }));
  };

  const handleNext = () => {
    if (quizState.currentIndex === questions.length - 1) {
      setQuizState((prev) => ({ ...prev, showResults: true }));
    } else {
      setQuizState((prev) => ({
        ...prev,
        currentIndex: prev.currentIndex + 1,
        selectedOption: null,
        submitted: false,
      }));
    }
  };

  const currentQ = questions[quizState.currentIndex];

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 overflow-hidden">
      <header className="w-full px-4 sm:px-8 py-4 sm:py-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <h2 className="text-base sm:text-xl font-semibold text-slate-800 dark:text-slate-100">Text to Quiz</h2>
        <p className="text-xs sm:text-sm text-slate-500">
          Paste your study material and I'll create 5 questions for you.
        </p>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        {questions.length === 0 ? (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
                  Study Text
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
                placeholder="Paste the text you want to be tested on..."
                className={`w-full h-48 sm:h-64 bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all resize-none text-sm sm:text-base text-slate-700 leading-relaxed ${hasUrduScript(input) ? 'urdu-input text-right' : ''}`}
              />

              <div className="mt-5 flex justify-end">
                <button
                  onClick={() => runGenerate()}
                  disabled={isLoading || (!input.trim() && !selectedImage)}
                  className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white px-8 py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg cursor-pointer"
                >
                  {isLoading ? 'Creating Quiz...' : 'Generate 5 Questions 📝'}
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
                  onClick={() => runGenerate()}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {isLoading && (
              <div className="py-12 flex flex-col items-center space-y-4">
                <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                <p className="text-indigo-600 font-bold text-xs uppercase tracking-widest animate-pulse">
                  Creating your quiz...
                </p>
              </div>
            )}

            {!isLoading && !error && (
              <div className="text-center py-8 opacity-40">
                <div className="text-6xl mb-3">🧪</div>
                <p className="text-sm sm:text-base font-medium text-slate-600">
                  Perfect for checking your understanding of a specific reading.
                </p>
              </div>
            )}
          </div>
        ) : !quizState.showResults ? (
          <div className="max-w-3xl mx-auto">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-10 shadow-md">
              <div className="flex justify-between items-center gap-3 mb-6 sm:mb-8">
                <span className="text-[10px] sm:text-xs font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-3 sm:px-4 py-1.5 rounded-full">
                  Question {quizState.currentIndex + 1} of {questions.length}
                </span>
                <div className="w-24 sm:w-32 h-2.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-500"
                    style={{ width: `${((quizState.currentIndex + 1) / questions.length) * 100}%` }}
                  />
                </div>
              </div>

              {(() => {
                const qText = stripDevanagari(currentQ.question);
                const qIsUrdu = hasUrduScript(qText);
                return (
                  <h3
                    dir={getTextDir(qText)}
                    className={`text-lg sm:text-2xl font-semibold text-slate-800 dark:text-white mb-6 sm:mb-8 leading-snug ${qIsUrdu ? 'urdu-text' : ''}`}
                  >
                    {qText}
                  </h3>
                );
              })()}

              <div className="space-y-3 mb-6 sm:mb-8">
                {currentQ.options.map((option, i) => {
                  let bgColor = 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50';
                  if (quizState.selectedOption === option) {
                    bgColor = 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-500/10';
                  }
                  if (quizState.submitted) {
                    if (option === currentQ.correctAnswer) {
                      bgColor = 'bg-green-50 border-green-400 ring-2 ring-green-500/10';
                    } else if (quizState.selectedOption === option) {
                      bgColor = 'bg-red-50 border-red-400 ring-2 ring-red-500/10';
                    } else {
                      bgColor = 'bg-white border-slate-100 opacity-60';
                    }
                  }

                  const optionText = stripDevanagari(option);
                  const optIsUrdu = hasUrduScript(optionText);
                  return (
                    <button
                      key={i}
                      onClick={() => handleOptionSelect(option)}
                      disabled={quizState.submitted}
                      dir={getTextDir(optionText)}
                      className={`w-full px-4 sm:px-6 py-4 border rounded-2xl text-sm sm:text-base font-medium transition-all cursor-pointer ${optIsUrdu ? 'text-right' : 'text-left'} ${bgColor}`}
                    >
                      <div className="flex items-center gap-3 sm:gap-4">
                        <span
                          className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center text-xs sm:text-sm font-bold shrink-0 ${
                            quizState.selectedOption === option
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                          }`}
                        >
                          {String.fromCharCode(65 + i)}
                        </span>
                        <span className={`flex-1 break-words ${optIsUrdu ? 'urdu-text' : ''}`}>{optionText}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {quizState.submitted && (() => {
                const expText = stripDevanagari(currentQ.explanation);
                const expIsUrdu = hasUrduScript(expText);
                return (
                  <div className="mb-6 p-5 bg-indigo-50/50 rounded-2xl border border-indigo-100">
                    <p className="text-xs font-bold text-indigo-900 mb-1.5 uppercase tracking-wider">
                      Explanation
                    </p>
                    <p
                      dir={getTextDir(expText)}
                      className={`text-sm text-indigo-800 dark:text-indigo-200 leading-relaxed ${expIsUrdu ? 'urdu-text' : ''}`}
                    >
                      {expText}
                    </p>
                  </div>
                );
              })()}

              {!quizState.submitted ? (
                <button
                  onClick={handleSubmit}
                  disabled={!quizState.selectedOption}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold py-4 sm:py-5 rounded-2xl shadow-xl transition-all cursor-pointer"
                >
                  Submit Answer
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className="w-full bg-slate-900 hover:bg-black text-white font-bold py-4 sm:py-5 rounded-2xl shadow-xl transition-all cursor-pointer"
                >
                  {quizState.currentIndex === questions.length - 1 ? 'See Results' : 'Next Question'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-12 shadow-md text-center">
              <div className="text-6xl mb-6">🎉</div>
              <h3 className="text-3xl font-bold text-slate-800 dark:text-white mb-3">Quiz Complete!</h3>
              <p className="text-slate-500 text-sm sm:text-base mb-8">
                You've finished testing your knowledge on that text.
              </p>

              <div className="bg-slate-50 rounded-3xl p-6 sm:p-10 mb-8 flex flex-col items-center">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">
                  Final Score
                </div>
                <div className="text-5xl sm:text-6xl font-black text-indigo-600 mb-4">
                  {quizState.score} / {questions.length}
                </div>
                <div className="w-full max-w-xs h-3 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 transition-all duration-1000"
                    style={{ width: `${(quizState.score / questions.length) * 100}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => {
                    setQuestions([]);
                    setInput('');
                    setError(null);
                  }}
                  className="flex-1 px-6 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl shadow-xl transition-all cursor-pointer"
                >
                  Try New Text
                </button>
                <button
                  onClick={() => {
                    setQuizState({
                      currentIndex: 0,
                      score: 0,
                      showResults: false,
                      selectedOption: null,
                      submitted: false,
                    });
                  }}
                  className="flex-1 px-6 py-4 bg-white border border-slate-200 text-slate-700 font-bold rounded-2xl hover:bg-slate-50 transition-all cursor-pointer"
                >
                  Restart Quiz
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TextQuizView;
