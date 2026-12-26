/** Pictures of the buttons to press. Used everywhere the game names one, so they always look the same. */
const mouse = (side: 'l' | 'r') => `<svg class="mou" viewBox="0 0 20 26" role="img" aria-label="${side === 'l' ? 'Left' : 'Right'} click"><path class="on" d="${side === 'l' ? 'M9.4 1.6V11H1.6V9.4A7.8 7.8 0 0 1 9.4 1.6Z' : 'M10.6 1.6V11h7.8V9.4A7.8 7.8 0 0 0 10.6 1.6Z'}"/><rect x="1.5" y="1.5" width="17" height="23" rx="8.5"/><path d="M1.5 11h17M10 1.5V11"/></svg>`;
/** The space key is drawn as ␣ rather than typed, because fonts disagree about its size and height. */
export const LMB = mouse('l'), RMB = mouse('r'), SPACE = '<svg class="spc" viewBox="0 0 26 12" role="img" aria-label="Space"><path d="M2 2v8h22V2"/></svg>';
/** By action slot: attack, ability, second ability, eat. */
export const KEYS = ['', LMB, RMB, SPACE, 'E'];
