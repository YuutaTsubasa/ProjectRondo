// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {START_DEAF,createGameControls,type GameControls} from '../../src/presentation/region/townGames/townGame';
let controls:GameControls|undefined;
afterEach(()=>{controls?.dispose();controls=undefined;vi.restoreAllMocks();});
const tap=(key:string)=>{for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key,cancelable:true}));};
it('does not take the press that starts a game as a move in it',()=>{
 let now=5000;vi.spyOn(performance,'now').mockImplementation(()=>now);
 controls=createGameControls(['act','alt']);
 controls.begin();tap('Enter');expect(controls.pressed('act')).toBe(false);
 now+=START_DEAF*1000+1;tap('Enter');expect(controls.pressed('act')).toBe(true);
 // Starting over forgets a press the last game had not read.
 tap('Enter');controls.begin();expect(controls.pressed('act')).toBe(false);
});
it('hears a direction held from the very start',()=>{
 controls=createGameControls(['act','alt']);controls.begin();
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'d',cancelable:true}));expect(controls.move().x).toBe(1);
});
