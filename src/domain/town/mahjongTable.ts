/** What the vendored engine (src/vendor/taiwan-mahjong) reports about a game; only the fields the table draws. */
export interface MahjongMeld {readonly kind:string;readonly tiles:readonly string[]}
export interface MahjongSeat {
 readonly seat:number;readonly score:number;readonly wind:string|null;readonly is_dealer:boolean;readonly hand_count:number;
 readonly melds:readonly MahjongMeld[];readonly flowers:readonly string[];readonly discards:readonly string[];
 /** Only the player's own hand, until the hand is over. */
 readonly hand?:readonly string[];readonly drawn?:string|null;
}
export interface MahjongAction {readonly id:number;readonly type:string;readonly label:string;readonly tile?:string|null}
export interface MahjongScore {readonly name:string;readonly tai:number}
export interface MahjongResult {
 readonly draw:boolean;readonly winner:number|null;readonly loser:number|null;readonly self_draw:boolean;readonly win_tile:string|null;
 readonly items:readonly MahjongScore[];readonly dealer_items:readonly MahjongScore[];readonly hand_tai:number;
 readonly payments:readonly {readonly tai:number}[];readonly deltas:readonly number[];
}
export interface MahjongEvent {readonly seq:number;readonly seat:number;readonly kind:string}
export interface MahjongView {
 readonly phase:'lobby'|'playing'|'hand_over'|'game_over';readonly you:number;readonly seats:readonly MahjongSeat[];
 readonly round_wind:string;readonly hand_no:number;readonly streak:number;readonly wall_count:number|null;readonly turn:number|null;
 readonly last_discard:{readonly seat:number;readonly tile:string}|null;readonly decision_id:number;readonly actions:readonly MahjongAction[];
 readonly my_waits:readonly string[]|null;readonly my_waits_left:readonly number[]|null;
 readonly hint:{readonly text:string;readonly tile?:string}|null;
 readonly result:MahjongResult|null;readonly events:readonly MahjongEvent[];
}

/**
 * Counter-clockwise from the player. The parlor is short of players, so 一目元 holds the other three
 * hands with its tentacles. The engine's own bot names belong to the Virtual series and are never shown.
 */
export const MAHJONG_PLAYERS=['悠太翼','一目元・右觸手','一目元','一目元・左觸手'] as const;
/** 0 is the player, 1 the next seat (right), 2 across, 3 the previous seat (left). */
export const relativeSeat=(seat:number,you:number)=>(seat-you+4)%4;
export const playerName=(seat:number,you:number):string=>MAHJONG_PLAYERS[relativeSeat(seat,you)];

export const TILE_NUMBERS='一二三四五六七八九';
const SUITS={m:'萬',p:'筒',s:'條'} as const,FLOWERS='春夏秋冬梅蘭竹菊';
const HONORS:Readonly<Record<string,string>>={E:'東',S:'南',W:'西',N:'北',C:'中',F:'發',P:'白'};
export type MahjongFace={readonly kind:'m'|'p'|'s';readonly n:number}|{readonly kind:'honor'|'flower';readonly text:string}|{readonly kind:'back'};
export function tileFace(code:string):MahjongFace{
 if(/^[1-9][mps]$/.test(code))return {kind:code[1] as 'm'|'p'|'s',n:Number(code[0])};
 if(Object.hasOwn(HONORS,code))return {kind:'honor',text:HONORS[code]};
 if(/^f[1-8]$/.test(code))return {kind:'flower',text:FLOWERS[Number(code[1])-1]};
 return {kind:'back'};
}
export function tileName(code:string):string{
 const face=tileFace(code);
 if(face.kind==='back')return '牌背';
 return 'n' in face?TILE_NUMBERS[face.n-1]+SUITS[face.kind]:face.text;
}

const CALLS:Readonly<Record<string,string>>={chow:'吃',pung:'碰',kong:'槓',flower:'補花',ron:'胡！',tsumo:'自摸！'};
export const callText=(kind:string):string|undefined=>CALLS[kind];

export function resultTitle(result:MahjongResult,you:number):string{
 if(result.draw||result.winner===null)return '流局';
 const winner=playerName(result.winner,you);
 if(result.self_draw)return `${winner} 自摸`;
 return result.loser===null?`${winner} 胡牌`:`${winner} 胡牌，${playerName(result.loser,you)} 放槍`;
}
/** Dealer points only count in payments the dealer takes part in, so list them only when someone paid them. */
export const scoreItems=(result:MahjongResult):readonly MahjongScore[]=>
 result.payments.some(payment=>payment.tai>result.hand_tai)?[...result.items,...result.dealer_items]:result.items;
/** The winning hand with its last tile taken out, so that tile can be shown on its own. */
export function winningHand(hand:readonly string[],winTile:string|null):string[]{
 const tiles=[...hand],at=winTile===null?-1:tiles.lastIndexOf(winTile);
 if(at>=0)tiles.splice(at,1);
 return tiles;
}
/** First to last place; ties keep seat order. */
export const finalRanking=(seats:readonly MahjongSeat[])=>[...seats].sort((a,b)=>b.score-a.score);
export const signed=(points:number)=>points>0?`+${points}`:String(points);
