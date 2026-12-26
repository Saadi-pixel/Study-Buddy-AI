import React, { useState } from 'react';
import type { QuizQuestion } from '../types';
import { generateQuiz } from '../geminiService';
import { getTextDir, hasUrduScript, stripDevanagari } from '../utils/language';

interface QuizViewProps {
  initialTopic: string;
  onTopicChange: (topic: string) => void;
}

const SAMPLE_QUIZ_TOPIC = 'Photosynthesis and plant cell energy';

const QuizView: React.FC<QuizViewProps> = ({ initialTopic, onTopicChange }) => {
  const [topic, setTopic] = useState(initialTopic);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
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

  const runGenerate = async (topicOverride?: string) => {
    const activeTopic = (topicOverride ?? topic).trim();
    if (!activeTopic || isLoading) return;
    setIsLoading(true);
    setError(null);
    onTopicChange(activeTopic);
    try {
      const res = await generateQuiz(activeTopic);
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
      setError(err instanceof Error ? err.message : 'Failed to generate quiz. Please retry.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrySample = async () => {
    setTopic(SAMPLE_QUIZ_TOPIC);
    await runGenerate(SAMPLE_QUIZ_TOPIC);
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
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-slate-950">
      <header className="h-16 md:h-20 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0 z-10 shadow-sm">
        <div className="flex flex-col min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none truncate">
            Knowledge Check
          </h2>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
            Interactive Multi-Choice Quiz
          </p>
        </div>
        <span className="text-xl shrink-0">📝</span>
      </header>

      <div className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-8 overflow-y-auto space-y-6">
        {!questions.length || quizState.showResults ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl sm:rounded-[2.5rem] p-5 sm:p-10 shadow-xl shadow-slate-200/50 dark:shadow-none">
            <h3 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest mb-3">
              Topic Selection
            </h3>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                dir="auto"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runGenerate()}
                placeholder="What should I test you on?"
                className={`flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-2xl px-4 sm:px-6 py-3.5 text-sm sm:text-base font-bold focus:ring-4 focus:ring-indigo-500/5 focus:border-indigo-500 transition-all outline-none ${hasUrduScript(topic) ? 'urdu-input text-right' : ''}`}
              />
              <button
                onClick={() => runGenerate()}
                disabled={isLoading || !topic.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white px-7 py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs transition-all shadow-lg cursor-pointer shrink-0"
              >
                {isLoading ? 'Creating...' : 'Start'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mt-4">
              <button
                type="button"
                onClick={handleTrySample}
                disabled={isLoading}
                className="px-4 py-2 rounded-xl text-[10px] font-black bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 transition-all uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                Try a sample
              </button>
            </div>
          </div>
        ) : null}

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
          <div className="py-16 flex flex-col items-center space-y-4">
            <div className="w-14 h-14 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
            <p className="text-indigo-600 font-black text-[10px] uppercase tracking-widest animate-pulse">
              Crafting your quiz questions...
            </p>
          </div>
        )}

        {questions.length > 0 && !quizState.showResults && !isLoading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl sm:rounded-[3rem] p-5 sm:p-10 shadow-2xl relative overflow-hidden">
            <div className="flex justify-between items-center gap-3 mb-6 sm:mb-8">
              <span className="text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] bg-indigo-50 px-3 sm:px-4 py-1.5 rounded-xl">
                Question {quizState.currentIndex + 1} / {questions.length}
              </span>
              <div className="w-24 sm:w-32 h-2 bg-slate-100 rounded-full overflow-hidden shrink-0">
                <div
                  className="h-full bg-indigo-600 transition-all duration-700"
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
                  className={`text-xl sm:text-2xl font-black text-slate-800 dark:text-white mb-6 sm:mb-8 leading-tight ${qIsUrdu ? 'urdu-text' : ''}`}
                >
                  {qText}
                </h3>
              );
            })()}

            <div className="grid grid-cols-1 gap-3 mb-6 sm:mb-8">
              {currentQ.options.map((option, i) => {
                let statusColor =
                  'bg-slate-50 border-slate-100 hover:border-indigo-200 hover:bg-white';
                if (quizState.selectedOption === option) {
                  statusColor = 'bg-indigo-50 border-indigo-600 ring-2 ring-indigo-500/10';
                }
                if (quizState.submitted) {
                  if (option === currentQ.correctAnswer) {
                    statusColor = 'bg-emerald-50 border-emerald-500 text-emerald-800';
                  } else if (quizState.selectedOption === option) {
                    statusColor = 'bg-rose-50 border-rose-500 text-rose-800 opacity-70';
                  } else {
                    statusColor = 'bg-slate-50 border-transparent opacity-40';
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
                    className={`w-full px-4 sm:px-6 py-4 border-2 rounded-2xl text-sm sm:text-base font-bold transition-all flex items-center gap-3 sm:gap-4 cursor-pointer ${optIsUrdu ? 'text-right' : 'text-left'} ${statusColor}`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-xs sm:text-sm font-black shrink-0 ${
                        quizState.selectedOption === option
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-400'
                      }`}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className={`flex-1 break-words ${optIsUrdu ? 'urdu-text' : ''}`}>{optionText}</span>
                  </button>
                );
              })}
            </div>

            {quizState.submitted && (() => {
              const expText = stripDevanagari(currentQ.explanation);
              const expIsUrdu = hasUrduScript(expText);
              return (
                <div className="mb-6 p-5 bg-indigo-50/60 rounded-2xl border border-indigo-100">
                  <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1.5">
                    StudyBuddy Explanation
                  </p>
                  <p
                    dir={getTextDir(expText)}
                    className={`text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-semibold ${expIsUrdu ? 'urdu-text not-italic' : 'italic'}`}
                  >
                    {expIsUrdu ? expText : `"${expText}"`}
                  </p>
                </div>
              );
            })()}

            {!quizState.submitted ? (
              <button
                onClick={handleSubmit}
                disabled={!quizState.selectedOption}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black py-4 sm:py-5 rounded-2xl shadow-xl transition-all active:scale-95 uppercase tracking-widest text-xs sm:text-sm cursor-pointer"
              >
                Confirm Choice
              </button>
            ) : (
              <button
                onClick={handleNext}
                className="w-full bg-slate-900 hover:bg-black text-white font-black py-4 sm:py-5 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 uppercase tracking-widest text-xs sm:text-sm cursor-pointer"
              >
                {quizState.currentIndex === questions.length - 1 ? 'Finish Results' : 'Next Question ⚡'}
              </button>
            )}
          </div>
        ) : quizState.showResults && questions.length > 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl sm:rounded-[3rem] p-8 sm:p-14 shadow-2xl text-center">
            <div className="text-7xl mb-6">🏆</div>
            <h3 className="text-3xl font-black text-slate-800 dark:text-white mb-2 uppercase tracking-tight">
              Quiz Complete!
            </h3>
            <p className="text-slate-500 font-bold mb-8 text-base italic">
              Great effort. Here is your knowledge report:
            </p>

            <div className="flex flex-col items-center mb-10">
              <div className="text-6xl font-black text-indigo-600 mb-4">
                {quizState.score} / {questions.length}
              </div>
              <div className="w-full max-w-xs h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-1000"
                  style={{ width: `${(quizState.score / questions.length) * 100}%` }}
                ></div>
              </div>
            </div>

            <button
              onClick={() => {
                setQuestions([]);
                setTopic('');
                setError(null);
              }}
              className="px-8 sm:px-12 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl shadow-xl transition-all uppercase tracking-widest text-xs sm:text-sm cursor-pointer"
            >
              Take Another Challenge
            </button>
          </div>
        ) : (
          !isLoading &&
          !error && (
            <div className="py-14 flex flex-col items-center text-center opacity-40">
              <div className="text-7xl mb-6 grayscale">📜</div>
              <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tight">
                No Test Started
              </h3>
              <p className="text-slate-500 max-w-sm mt-3 font-bold italic text-sm sm:text-base">
                Input a topic above or tap "Try a sample" to start a quick quiz.
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default QuizView;
