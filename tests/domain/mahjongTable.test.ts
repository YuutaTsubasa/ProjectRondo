import {expect,it} from 'vitest';
import {finalRanking,playerName,relativeSeat,resultTitle,scoreItems,tileFace,tileName,winningHand,type MahjongResult,type MahjongSeat} from '../../src/domain/town/mahjongTable';

const result=(over:Partial<MahjongResult>):MahjongResult=>({draw:false,winner:2,loser:1,self_draw:false,win_tile:'3m',hand_tai:1,items:[{name:'獨聽',tai:1}],dealer_items:[{name:'莊家',tai:1}],payments:[{tai:1}],deltas:[0,0,0,0],...over});

it('names every tile code the engine sends',()=>{
 expect(['1m','5p','9s','E','C','P','f1','f8'].map(tileName)).toEqual(['一萬','五筒','九條','東','中','白','春','菊']);
 expect(tileFace('?')).toEqual({kind:'back'});expect(tileFace('constructor')).toEqual({kind:'back'});
});
it('seats 一目元 and its tentacles around the player, wherever the player sits',()=>{
 expect([0,1,2,3].map(s=>relativeSeat(s,2))).toEqual([2,3,0,1]);
 expect(playerName(2,2)).toBe('悠太翼');expect(playerName(0,2)).toBe('一目元');
});
it('describes wins, discards into a win and drawn hands',()=>{
 expect(resultTitle(result({}),0)).toBe('一目元 胡牌，一目元・右觸手 放槍');
 expect(resultTitle(result({winner:0,loser:null,self_draw:true}),0)).toBe('悠太翼 自摸');
 expect(resultTitle(result({draw:true,winner:null,loser:null}),0)).toBe('流局');
});
it('lists dealer points only when a payment included them',()=>{
 expect(scoreItems(result({})).map(i=>i.name)).toEqual(['獨聽']);
 expect(scoreItems(result({payments:[{tai:1},{tai:2}]})).map(i=>i.name)).toEqual(['獨聽','莊家']);
});
it('takes one copy of the winning tile out of the hand',()=>{
 expect(winningHand(['3m','3m','E'],'3m')).toEqual(['3m','E']);expect(winningHand(['E'],null)).toEqual(['E']);
});
it('ranks by points',()=>{
 expect(finalRanking([{seat:0,score:-20},{seat:1,score:60},{seat:2,score:-40},{seat:3,score:0}] as MahjongSeat[]).map(s=>s.seat)).toEqual([1,3,0,2]);
});
