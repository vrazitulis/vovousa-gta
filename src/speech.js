// Spoken lines. The audio is made beforehand from the text (tools/art/voices.py); here it is only looked up and played.
export const speech = { on: true, vol: 1, ready: false };
/** One line as a key: no stage directions, no marks, no capitals. */
export const clean = t => t.replace(/_\([^]*?\)_/g, ' ').replace(/[*_“”]/g, '').replace(/\s+/g, ' ').trim();
export function line() { return false; }
/** Someone shouts through a tin loudspeaker at x, z. */
export function cry(text, x, z) { return false; }
export function stopLine() { }
