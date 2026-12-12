// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import App from '../../src/app/App.svelte';
import {REGION_SAVE_KEY, readRegionSave} from '../../src/app/regionSave';
import GameFixture from './GameSessionFixture.svelte';
const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../../src/app/loadGameSession', () => ({ loadGameSession: load }));
vi.mock('../../src/presentation/audio/menuUiAudio',()=>({mountMenuUiAudio:()=>()=>{}}));
const music = vi.hoisted(() => ({ unlock: vi.fn().mockResolvedValue(undefined), setActive: vi.fn(), setTitleScreen: vi.fn(), dispose: vi.fn() }));
vi.mock('../../src/presentation/audio/menuMusic', () => ({ createMenuMusic: () => music }));
const platform = vi.hoisted(() => ({ isTauri: vi.fn(() => false), invoke: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@tauri-apps/api/core', () => platform);
let app: ReturnType<typeof mount> | undefined;
const settle = async () => { flushSync(); await new Promise(r => setTimeout(r, 0)); flushSync(); };
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === name || b.textContent?.trim() === name)!;
const key = (value: string, repeat = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key: value, repeat, bubbles: true, cancelable: true }));
async function confirmNew(){button('以男騎士出發，繼續至旅程介紹').click();await settle();button('繼續至遊戲設定').click();await settle();button('前往開始確認').click();await settle();button('確認開始新旅程').click();await settle();}
async function render() { app = mount(App, { target: document.body }); await settle(); }
afterEach(async () => { if (app) await unmount(app); app = undefined; document.body.innerHTML = ''; load.mockReset(); localStorage.clear(); platform.isTauri.mockReturnValue(false); platform.invoke.mockReset().mockResolvedValue(undefined); vi.restoreAllMocks(); });

describe('title and main menu', () => {
  it('keeps the game unloaded until Start and ignores a held title key', async () => {
    load.mockResolvedValue({ default: GameFixture });
    await render();
    expect(load).not.toHaveBeenCalled();
    expect(music.setActive).toHaveBeenLastCalledWith(true);
    expect(music.setTitleScreen).toHaveBeenLastCalledWith(true);
    key('Enter', true); await settle();
    expect(button('進入主選單')).toBeTruthy();
    key('Enter'); await settle();
    expect(music.unlock).toHaveBeenCalled();
    expect(music.setTitleScreen).toHaveBeenLastCalledWith(false);
    expect(document.activeElement).toBe(button('開始遊戲'));
    expect(load).not.toHaveBeenCalled();
    button('開始遊戲').click(); await settle();
    expect(load).not.toHaveBeenCalled();expect(document.body.textContent).toContain('旅程介紹');
    await confirmNew();
    expect(load).toHaveBeenCalledTimes(1);
    expect(music.setActive).toHaveBeenLastCalledWith(false);
    expect(document.querySelector('[role=status]')?.textContent).toContain('正在準備遊戲');
    expect(document.querySelector('[role=progressbar]')?.getAttribute('aria-label')).toBe('遊戲載入中');
    expect(document.querySelector('[role=progressbar]')?.hasAttribute('aria-valuenow')).toBe(false);
    button('fixture ready').click(); await settle();
    expect(document.querySelector('.front-door')).toBeNull();
    expect(document.activeElement).toBe(button('fixture ready'));
    expect(document.body.textContent).toContain('game fixture');
    expect(music.setActive).toHaveBeenLastCalledWith(false);
  });
  it('restores menu focus after settings and supports Escape back to Title', async () => {
    await render();
    button('進入主選單').click(); await settle();
    key('ArrowDown'); await settle();
    expect(document.activeElement).toBe(button('讀取遊戲'));
    key('ArrowDown'); await settle();
    expect(document.activeElement).toBe(button('額外內容'));
    key('ArrowDown'); await settle();
    expect(document.activeElement).toBe(button('設定'));
    button('設定').click(); await settle();
    expect(document.activeElement?.textContent).toContain('顯示');
    key('Escape'); await settle();
    expect(document.activeElement).toBe(button('設定'));
    key('Escape'); await settle();
    expect(document.activeElement).toBe(button('進入主選單'));
    expect(music.setTitleScreen).toHaveBeenLastCalledWith(true);
    expect(load).not.toHaveBeenCalled();
  });
  it('recovers from an import failure and from a scene startup failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ default: GameFixture });
    await render(); button('進入主選單').click(); await settle(); button('開始遊戲').click(); await settle();await confirmNew();
    expect(document.querySelector('[role=alert]')?.textContent).toContain('遊戲載入失敗');
    button('重新載入 ↗').click(); await settle();
    expect(load).toHaveBeenCalledTimes(2);
    button('fixture fail').click(); await settle();
    expect(document.body.textContent).not.toContain('game fixture');
    expect(document.querySelector('[role=alert]')).not.toBeNull();
    button('← 返回主選單').click(); await settle();
    expect(document.activeElement).toBe(button('開始遊戲'));
    vi.restoreAllMocks();
  });
});
it.each([['course', '試玩第一關'], ['palace', '試玩 2D 關卡'], ['region', '白色王城']])('routes %s, retains it on retry, and disposes it on return to menu', async (entry, label) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ default: GameFixture });
  await render(); button('進入主選單').click(); await settle();
  button('額外內容').click(); await settle();
  button(label).click(); await settle();expect(load).not.toHaveBeenCalled();
  button('進入選擇內容').click();await settle();
  expect(load).toHaveBeenLastCalledWith(entry);
  button('重新載入 ↗').click(); await settle();
  expect(load).toHaveBeenLastCalledWith(entry);
  button('fixture ready').click(); await settle();
  button('fixture exit').click(); await settle();
  expect(document.body.textContent).not.toContain('game fixture');
  expect(document.activeElement).toBe(button('開始遊戲'));
  button('開始遊戲').click(); await settle();await confirmNew();
  expect(load).toHaveBeenLastCalledWith('region');
  vi.restoreAllMocks();
});

it('shows the requested five main entries and returns from EXTRA to its entry',async()=>{
 await render();button('進入主選單').click();await settle();
 expect([...document.querySelectorAll('nav .menu-button>span:last-child')].map(e=>e.textContent)).toEqual(['NEW GAME','LOAD GAME','EXTRA','SETTINGS','EXIT']);
 button('額外內容').click();await settle();expect(button('試玩第一關')).toBeTruthy();
 key('Escape');await settle();expect(document.activeElement).toBe(button('額外內容'));
});
it('keeps load unavailable without a save and does not import a scene',async()=>{
 await render();button('進入主選單').click();await settle();button('讀取遊戲').click();await settle();
 expect(button('繼續旅程').disabled).toBe(true);button('繼續旅程').click();await settle();expect(load).not.toHaveBeenCalled();
 key('Escape');await settle();expect(document.activeElement).toBe(button('讀取遊戲'));
});
it('requires confirmation for new game, backs up progress and preserves it until a scene can save',async()=>{
 const saved=JSON.stringify({version:1,progress:{version:1,chapter:'signal',discoveries:[],completedExpeditions:[]},position:{x:0,y:1.3,z:-35}});
 localStorage.setItem(REGION_SAVE_KEY,saved);load.mockResolvedValue({default:GameFixture});
 await render();button('進入主選單').click();await settle();button('開始遊戲').click();await settle();
 expect(load).not.toHaveBeenCalled();key('Escape');await settle();expect(localStorage.getItem(REGION_SAVE_KEY)).toBe(saved);
 button('開始遊戲').click();await settle();await confirmNew();
 expect(load).toHaveBeenCalledWith('region');expect(localStorage.getItem(REGION_SAVE_KEY+'.backup')).toBe(saved);expect(readRegionSave(localStorage).position.z).toBe(-54);
 expect(localStorage.getItem('rondo.hero.v1')).toBe('male');
});
it('starts a new journey as the knight picked on its first page, and remembers them',async()=>{
 load.mockResolvedValue({default:GameFixture});
 await render();button('進入主選單').click();await settle();button('開始遊戲').click();await settle();
 document.querySelectorAll<HTMLButtonElement>('.hero-choice button')[1]!.click();await settle();
 expect(localStorage.getItem('rondo.hero.v1')).toBeNull();
 button('以女騎士出發，繼續至旅程介紹').click();await settle();button('繼續至遊戲設定').click();await settle();button('前往開始確認').click();await settle();button('確認開始新旅程').click();await settle();
 expect(load).toHaveBeenCalledWith('region');expect(localStorage.getItem('rondo.hero.v1')).toBe('female');
 expect((await import('../../src/presentation/babylon/playerModel')).PLAYER_MODEL.url).toContain('knight-female.glb');
});
it('continues saved progress through LOAD GAME',async()=>{
 const saved=JSON.stringify({version:1,progress:{version:1,chapter:'signal',discoveries:[],completedExpeditions:[]},position:{x:0,y:1.3,z:-35}});
 localStorage.setItem(REGION_SAVE_KEY,saved);load.mockResolvedValue({default:GameFixture});
 await render();button('進入主選單').click();await settle();button('讀取遊戲').click();await settle();
 expect(button('繼續旅程').disabled).toBe(false);button('繼續旅程').click();await settle();
 expect(load).toHaveBeenCalledWith('region');expect(localStorage.getItem(REGION_SAVE_KEY)).toBe(saved);
});
it('confirms browser exit, preserves saves, lowers music and returns to PRESS ANY KEY',async()=>{
 const close=vi.spyOn(window,'close').mockImplementation(()=>{});
 localStorage.setItem('exit-preservation','saved');
 await render();button('進入主選單').click();await settle();button('離開遊戲').click();await settle();
 expect(document.querySelector('[aria-label="離開遊戲確認"]')).not.toBeNull();
 expect(document.activeElement).toBe(button('取消'));
 expect(platform.invoke).not.toHaveBeenCalled();
 button('取消').click();await settle();expect(document.activeElement).toBe(button('離開遊戲'));
 button('離開遊戲').click();await settle();button('確定').click();await settle();
 expect(document.activeElement).toBe(button('進入主選單'));
 expect(music.setTitleScreen).toHaveBeenLastCalledWith(true);
 expect(close).not.toHaveBeenCalled();expect(platform.invoke).not.toHaveBeenCalled();
 expect(localStorage.getItem('exit-preservation')).toBe('saved');
});
it('closes the native app only after confirmation',async()=>{
 platform.isTauri.mockReturnValue(true);
 await render();button('進入主選單').click();await settle();button('離開遊戲').click();await settle();
 expect(platform.invoke).not.toHaveBeenCalled();
 document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await settle();
 expect(document.activeElement).toBe(button('離開遊戲'));expect(platform.invoke).not.toHaveBeenCalled();
 button('離開遊戲').click();await settle();button('確定').click();await settle();
 expect(platform.invoke).toHaveBeenCalledExactlyOnceWith('exit_game');
 expect(button('進入主選單')).toBeUndefined();
});
it('keeps native exit errors recoverable',async()=>{
 platform.isTauri.mockReturnValue(true);platform.invoke.mockRejectedValueOnce(new Error('denied'));
 await render();button('進入主選單').click();await settle();button('離開遊戲').click();await settle();button('確定').click();await settle();
 expect(document.body.textContent).toContain('無法關閉遊戲');
 expect(button('確定').disabled).toBe(false);button('確定').click();await settle();
 expect(platform.invoke).toHaveBeenCalledTimes(2);
});


it.each([false,true])('enters the integrated city with the current save (existing=%s)',async(existing)=>{
 const saved=JSON.stringify({version:1,progress:{version:1,chapter:'aqueduct',discoveries:['ridge'],completedExpeditions:['course']},position:{x:-10,y:7.3,z:130}});
 if(existing)localStorage.setItem(REGION_SAVE_KEY,saved);
 load.mockResolvedValue({default:GameFixture});await render();button('進入主選單').click();await settle();button('額外內容').click();await settle();button('白色王城').click();await settle();button('進入選擇內容').click();await settle();
 expect(load).toHaveBeenLastCalledWith('region');expect(document.querySelector('[data-fresh-start]')?.getAttribute('data-fresh-start')).toBe('false');
 expect(localStorage.getItem(REGION_SAVE_KEY)).toBe(existing?saved:null);expect(localStorage.getItem(REGION_SAVE_KEY+'.backup')).toBeNull();
});

it('backs up an unreadable slot before the city entry can overwrite it',async()=>{
 localStorage.setItem(REGION_SAVE_KEY,'{corrupt');
 load.mockResolvedValue({default:GameFixture});await render();button('進入主選單').click();await settle();button('額外內容').click();await settle();button('白色王城').click();await settle();button('進入選擇內容').click();await settle();
 expect(load).toHaveBeenLastCalledWith('region');
 expect(localStorage.getItem(REGION_SAVE_KEY+'.backup')).toBe('{corrupt');
});
it('keeps an unreadable slot and stays in the menu when its backup fails',async()=>{
 localStorage.setItem(REGION_SAVE_KEY,'{corrupt');
 load.mockResolvedValue({default:GameFixture});await render();button('進入主選單').click();await settle();button('額外內容').click();await settle();button('白色王城').click();await settle();
 const setItem=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});
 button('進入選擇內容').click();await settle();setItem.mockRestore();
 expect(load).not.toHaveBeenCalled();expect(localStorage.getItem(REGION_SAVE_KEY)).toBe('{corrupt');expect(document.body.textContent).toContain('無法保留目前的存檔');
});

it('clears the previous NEW GAME flag before returning through the city entry',async()=>{
 load.mockResolvedValue({default:GameFixture});await render();button('進入主選單').click();await settle();button('開始遊戲').click();await settle();await confirmNew();
 expect(document.querySelector('[data-fresh-start]')?.getAttribute('data-fresh-start')).toBe('true');button('fixture ready').click();await settle();button('fixture exit').click();await settle();
 const saved=JSON.stringify({version:1,progress:{version:1,chapter:'signal',discoveries:[],completedExpeditions:[]},position:{x:0,y:1.3,z:-35}});localStorage.setItem(REGION_SAVE_KEY,saved);
 button('額外內容').click();await settle();button('白色王城').click();await settle();button('進入選擇內容').click();await settle();
 expect(load).toHaveBeenLastCalledWith('region');expect(document.querySelector('[data-fresh-start]')?.getAttribute('data-fresh-start')).toBe('false');expect(localStorage.getItem(REGION_SAVE_KEY)).toBe(saved);
});
