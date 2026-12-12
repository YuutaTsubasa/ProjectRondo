import type {Hero} from '../../domain/hero';
/**
 * Which knight the portrait shows. `saved` is the journey on file; while New Game is open, `picked` is the one chosen
 * on its first page (shown from then on) and `focus` the one being pointed at there, who turns to look at the player.
 */
export const heroChoice=$state<{saved:Hero;picked:Hero|null;focus:Hero|null;choosing:boolean}>({saved:'male',picked:null,focus:null,choosing:false});
/** The knight a portrait outside the choosing page shows. */
export function shownHero():Hero{return heroChoice.picked??heroChoice.saved;}
