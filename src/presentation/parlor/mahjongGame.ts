import init,{LocalGame} from '../../vendor/taiwan-mahjong/mahjong_wasm.js';
import type {MahjongView} from '../../domain/town/mahjongTable';

export interface MahjongGame {
 view():MahjongView;
 act(actionId:number):void;
 /** Lets the other seats move; true when the table changed. */
 tick():boolean;
 /** Starts another game at the same table. Only valid once the last one is over. */
 restart():void;
 dispose():void;
}
/** One round of the table (about five to eight hands), no time limits and no character skills. */
export const MAHJONG_SETTINGS={base:100,per_tai:20,rounds:1,claim_timeout:0,turn_timeout:0,next_hand_delay:0,bot_delay_ms:750,skills:false} as const;
let loading:Promise<unknown>|undefined;

export async function createMahjongGame():Promise<MahjongGame>{
 loading??=init().catch((error:unknown)=>{loading=undefined;throw error;});
 await loading;
 const game=new LocalGame('悠太翼','yuuta',JSON.stringify(MAHJONG_SETTINGS));
 game.start();
 return {
  view:()=>JSON.parse(game.view()) as MahjongView,
  act:id=>game.act(JSON.stringify({action_id:id})),
  tick:()=>game.tick(),restart:()=>game.start(),dispose:()=>game.free(),
 };
}
