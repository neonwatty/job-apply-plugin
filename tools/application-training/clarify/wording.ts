export type WordingWarning = 'missing_mark' | 'multiple_marks' | 'misplaced_mark';

type Wording =
  | { status: 'ok' }
  | { status: 'warning'; rule: WordingWarning }
  | { status: 'invalid'; rule: 'ask_string' | 'ask_length' | 'ask_line_break' | 'ask_blank' };

// Check the original UTF-16 string. The caller keeps the text and reviews its meaning.
export function checkWording(text: unknown, max: number): Wording {
  if (typeof text !== 'string') return { status: 'invalid', rule: 'ask_string' };
  if (text.length > max) return { status: 'invalid', rule: 'ask_length' };
  if (/[\n\v\f\r\u0085\u2028\u2029]/u.test(text)) return { status: 'invalid', rule: 'ask_line_break' };
  if (!/[\p{L}\p{N}]/u.test(text)) return { status: 'invalid', rule: 'ask_blank' };

  const mark = text.indexOf('?');
  if (mark === -1) return { status: 'warning', rule: 'missing_mark' };
  if (mark !== text.lastIndexOf('?')) return { status: 'warning', rule: 'multiple_marks' };
  if (mark !== text.length - 1) return { status: 'warning', rule: 'misplaced_mark' };
  return { status: 'ok' };
}
