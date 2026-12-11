/** A letter round's clock as the overlay and the result card show it: 「1:05.3」. */
export function formatLetterTime(seconds:number):string{
 const tenths=Math.max(0,Math.floor(seconds*10)),minutes=Math.floor(tenths/600),rest=(tenths%600)/10;
 return `${minutes}:${rest.toFixed(1).padStart(4,'0')}`;
}
