// Reference-sheet wording bans. BANNED_WORDS applies to the page source; EXAM_PREDICTION targets exam-prediction
// phrasing ("predict…" within about 40 characters of exam, test or quiz, either order) and runs on visible text, so
// markup cannot break up the distance. Ordinary uses such as "causal prediction" are allowed.
export const BANNED_WORDS = /\bexams?\b|likely|homework|recitation|transcript|\bnotes say\b|\bbut the notes\b/i;
export const EXAM_PREDICTION = /\bpredict\w*\b[\s\S]{0,40}?\b(?:exams?|tests?|quiz(?:zes)?)\b|\b(?:exams?|tests?|quiz(?:zes)?)\b[\s\S]{0,40}?\bpredict\w*/i;
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
/** Visible text: comments, scripts and styles removed, tags replaced by spaces, whitespace collapsed. */
export const visibleText = html => decode(html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
/** The banned matches in an HTML fragment: a word from BANNED_WORDS in the source, or exam-prediction phrasing in the visible text. */
export function referenceWording(html) {
  return [html.match(BANNED_WORDS)?.[0], visibleText(html).match(EXAM_PREDICTION)?.[0]].filter(Boolean);
}
