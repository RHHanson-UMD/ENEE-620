// Reference-sheet print control; mastery storage is maintained on its own page.
export {STORAGE_KEY, parseTicks, serializeTicks} from './mastery.js';
if (typeof document !== 'undefined') document.getElementById('ref-print')?.addEventListener('click', () => window.print());
