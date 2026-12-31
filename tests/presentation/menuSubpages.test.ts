import {STAGE_CATALOG} from '../../src/content/stageCatalog';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {mount,unmount,flushSync} from 'svelte';
import {navigateUi} from '../../src/presentation/input/uiNavigation';
import MenuSubpages from '../../src/presentation/menu/MenuSubpages.svelte';
import {heroChoice} from '../../src/presentation/menu/heroChoice.svelte';
let app:ReturnType<typeof mount>;
afterEach(async()=>{await unmount(app);document.body.innerHTML='';vi.unstubAllGlobals();vi.useRealTimers();});
const button=(label:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(e=>e.getAttribute('aria-label')===label||e.textContent?.includes(label))!;
const settle=async()=>{flushSync();await new Promise(r=>setTimeout(r,0));flushSync();};
it('starts a new journey straight from the choice of knight, with nothing else to step through',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));const action=vi.fn();app=mount(MenuSubpages,{target:document.body,props:{phase:'new-game',onAction:action}});await settle();
 expect(document.querySelector('.journey-rail nav')).toBeNull();expect(document.querySelector('.journey-preview')).toBeNull();
 button('以男騎士開始遊戲').click();await settle();expect(action).toHaveBeenCalledExactlyOnceWith('confirm-new');
});
it('warns once, briefly, that a new journey backs up the current one',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));
 app=mount(MenuSubpages,{target:document.body,props:{phase:'new-game',onAction:vi.fn(),saveAvailable:true}});await settle();
 expect(document.querySelector('.save-warning')?.textContent).toContain('備份');
});
it('shows saved progress and keeps the unavailable slot disabled',async()=>{
 app=mount(MenuSubpages,{target:document.body,props:{phase:'load-game',onAction:vi.fn(),saveAvailable:true,saveProgress:{version:1,discoveries:['ridge'],completedExpeditions:['course']}}});await settle();expect(document.body.textContent).toContain('自由探索白色王城');expect(document.querySelector('.save-details')?.textContent).toContain('1/ 5');expect(button('繼續旅程').disabled).toBe(false);
});
it('filters extras, selects without loading, and ignores repeated launch during the fade',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:false}));vi.useFakeTimers();const action=vi.fn();app=mount(MenuSubpages,{target:document.body,props:{phase:'extras',onAction:action}});flushSync();button('王城漫遊').click();flushSync();expect(document.querySelectorAll('.extra-options button')).toHaveLength(1);expect(action).not.toHaveBeenCalled();button('進入選擇內容').click();button('進入選擇內容').click();flushSync();expect(action).not.toHaveBeenCalled();vi.advanceTimersByTime(240);expect(action).toHaveBeenCalledExactlyOnceWith('town');
});

it('focuses Start Game for controller confirmation, and Back leaves New Game',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));const action=vi.fn();
 app=mount(MenuSubpages,{target:document.body,props:{phase:'new-game',onAction:action}});await settle();
 expect(document.activeElement).toBe(button('以男騎士開始遊戲'));
 navigateUi('confirm');await settle();expect(action).toHaveBeenCalledExactlyOnceWith('confirm-new');
 await unmount(app);action.mockClear();
 app=mount(MenuSubpages,{target:document.body,props:{phase:'new-game',onAction:action}});await settle();
 navigateUi('back');await settle();expect(action).toHaveBeenCalledExactlyOnceWith('back');
});

it.each(STAGE_CATALOG)('launches the actual selected $id definition from EXTRA',async(stage)=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));const action=vi.fn(),choose=vi.fn();
 app=mount(MenuSubpages,{target:document.body,props:{phase:'extras',onAction:action,onStageSelect:choose}});await settle();
 const rows=[...document.querySelectorAll<HTMLButtonElement>('.extra-options button')];
 rows.find(row=>row.textContent?.includes(stage.title))!.click();await settle();
 expect(document.querySelector('.journey-preview img')?.getAttribute('src')).toBe(stage.preview);
 expect(choose).not.toHaveBeenCalled();button('進入選擇內容').click();await settle();
 expect(choose).toHaveBeenCalledExactlyOnceWith(stage.id);expect(action).not.toHaveBeenCalled();
});

it('opens NEW GAME on the choice of knight: pointing turns one to look, picking keeps them until New Game closes',async()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true}));heroChoice.saved='male';
 app=mount(MenuSubpages,{target:document.body,props:{phase:'new-game',onAction:vi.fn()}});await settle();
 expect(heroChoice.choosing).toBe(true);expect(heroChoice.focus).toBe('male');
 const [male,female]=[...document.querySelectorAll<HTMLButtonElement>('.hero-choice button')];
 expect(male!.getAttribute('aria-checked')).toBe('true');
 female!.dispatchEvent(new Event('pointerenter'));await settle();expect(heroChoice.focus).toBe('female');
 female!.dispatchEvent(new Event('pointerleave'));await settle();expect(heroChoice.focus).toBe('male');
 female!.click();await settle();expect(heroChoice.picked).toBe('female');expect(heroChoice.focus).toBe('female');
 expect(female!.getAttribute('aria-checked')).toBe('true');
 button('以女騎士開始遊戲').click();await settle();expect(heroChoice.picked).toBe('female');
 await unmount(app);app=mount(MenuSubpages,{target:document.body,props:{phase:'load-game',onAction:vi.fn()}});await settle();
 expect(heroChoice.picked).toBeNull();expect(heroChoice.choosing).toBe(false);
});
