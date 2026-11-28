// Reads a spoken answer on the confirmation screen: "haan" / "nahin" / "badlo" (PRD P1).
import { normalizeWord } from './ruleParser.ts';

const answers = {
  yes: 'हाँ हां हा जी हाँजी हांजी ठीक सही सहेजो सेव पक्का बिल्कुल haan haa ha han ji yes yeah yep ok okay okk theek thik sahi save confirm correct right ಹೌದು ಹೂಂ ಹಾಂ ಸರಿ ಆಯ್ತು ಓಕೆ ಉಳಿಸಿ',
  no: 'नहीं नही ना मत रद्द रहने गलत छोड़ो नो nahin nahi nahee na mat no nope cancel wrong galat stop ಇಲ್ಲ ಬೇಡ ರದ್ದು ರದ್ದುಮಾಡಿ ಬಿಡಿ',
  // Single words only; the phrase "ठीक करो" (fix it) is matched separately below.
  edit: 'बदलो बदलें बदलना बदल सुधारो badlo badal edit change ಬದಲಿಸಿ ಬದಲಾಯಿಸಿ ತಿದ್ದಿ',
} as const;

const sets = Object.fromEntries(Object.entries(answers)
  .map(([key, list]) => [key, new Set(list.split(/\s+/).map(normalizeWord))])) as Record<keyof typeof answers, Set<string>>;

/**
 * "yes", "no", "edit", or null when the answer is unclear or mixed ("haan nahin").
 * "ठीक करो" (fix it) means edit, not yes.
 */
export function readAnswer(text: string): 'yes' | 'no' | 'edit' | null {
  const tokens = text.split(/[\s,.!?।]+/).filter(Boolean).map(normalizeWord);
  if (!tokens.length) return null;
  const joined = tokens.join(' ');
  if (/(ठीक|theek|thik) (करो|karo|kar)/.test(joined)) return 'edit';
  const found = (['yes', 'no', 'edit'] as const).filter((key) => tokens.some((token) => sets[key].has(token)));
  return found.length === 1 ? found[0] : null;
}
