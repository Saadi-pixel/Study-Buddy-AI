const URDU_SCRIPT_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const DEVANAGARI_REGEX = /[\u0900-\u097F]+/g;

export function hasUrduScript(text?: string | null): boolean {
  if (!text) return false;
  return URDU_SCRIPT_REGEX.test(text);
}

export function stripDevanagari(text: string): string {
  return text.replace(DEVANAGARI_REGEX, '');
}

export function getTextDir(text?: string | null): 'rtl' | 'ltr' {
  return hasUrduScript(text) ? 'rtl' : 'ltr';
}

export function getUrduClass(text?: string | null): string {
  return hasUrduScript(text) ? 'urdu-text' : '';
}
