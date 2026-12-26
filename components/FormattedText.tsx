import React from 'react';
import { getTextDir, hasUrduScript, stripDevanagari } from '../utils/language';

interface FormattedTextProps {
  text: string;
  className?: string;
}

const parseMarkdownBold = (segment: string) => {
  if (!segment) return '';
  const parts = segment.split('**');
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return (
        <strong
          key={index}
          className="font-extrabold text-slate-900 dark:text-white bg-indigo-50/60 dark:bg-indigo-950/20 px-1 py-0.5 rounded text-indigo-700 dark:text-indigo-400"
        >
          {part}
        </strong>
      );
    }
    return part;
  });
};

export const FormattedText: React.FC<FormattedTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  const cleanText = stripDevanagari(text);
  const rawLines = cleanText.split('\n');
  const formattedLines: React.ReactNode[] = [];

  rawLines.forEach((line, index) => {
    const trimmed = line.trim();

    if (/^[*-]{3,}$/.test(trimmed) || trimmed === '* * *' || trimmed === '- - -') {
      formattedLines.push(<div key={`empty-${index}`} className="h-4" />);
      return;
    }

    const lineIsUrdu = hasUrduScript(trimmed);
    const lineDir = getTextDir(trimmed);

    if (trimmed.startsWith('#')) {
      const headingText = trimmed.replace(/^#+\s*/, '').replace(/\*+/g, '');
      formattedLines.push(
        <h3
          key={`heading-${index}`}
          dir={lineDir}
          className={`text-sm font-black text-indigo-600 dark:text-indigo-400 mt-6 mb-3 flex items-center gap-2 ${
            lineIsUrdu ? 'urdu-text text-right text-base' : 'uppercase tracking-widest'
          }`}
        >
          <span className="w-1.5 h-3.5 bg-indigo-500 rounded-sm inline-block shrink-0"></span>
          <span>{lineIsUrdu ? headingText : headingText.toUpperCase()}</span>
        </h3>
      );
      return;
    }

    const bulletMatch = trimmed.match(/^([*\-•]|\d+\.)\s*(.*)/);
    if (bulletMatch) {
      const content = bulletMatch[2];
      const bulletIsUrdu = hasUrduScript(content);
      formattedLines.push(
        <div
          key={`bullet-${index}`}
          dir={bulletIsUrdu ? 'rtl' : 'ltr'}
          className={`flex items-start gap-2.5 my-2.5 leading-relaxed text-slate-700 dark:text-slate-300 ${
            bulletIsUrdu ? 'pr-1 text-right' : 'pl-2 text-left'
          }`}
        >
          <span
            className={`text-indigo-500 font-extrabold text-base leading-none select-none shrink-0 ${
              bulletIsUrdu ? 'mt-3' : 'mt-[3px]'
            }`}
          >
            •
          </span>
          <span
            className={`flex-1 font-semibold ${
              bulletIsUrdu ? 'urdu-text text-base text-right' : 'text-sm'
            }`}
          >
            {parseMarkdownBold(content)}
          </span>
        </div>
      );
      return;
    }

    if (trimmed === '') {
      formattedLines.push(<div key={`space-${index}`} className="h-3" />);
    } else {
      formattedLines.push(
        <p
          key={`p-${index}`}
          dir={lineDir}
          className={`text-slate-700 dark:text-slate-300 font-semibold my-2 ${
            lineIsUrdu ? 'urdu-text text-base text-right' : 'text-sm leading-relaxed'
          }`}
        >
          {parseMarkdownBold(trimmed)}
        </p>
      );
    }
  });

  const blockIsUrdu = hasUrduScript(cleanText);
  return (
    <div
      dir={blockIsUrdu ? 'rtl' : 'ltr'}
      className={`space-y-1 block select-text ${blockIsUrdu ? 'text-right' : ''} ${className}`}
    >
      {formattedLines}
    </div>
  );
};
