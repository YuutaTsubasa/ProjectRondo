// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Controls from '../../src/presentation/region/Controls.svelte';
import TouchControls from '../../src/presentation/input/TouchControls.svelte';
import { deviceInput, setGameButtons } from '../../src/presentation/input/deviceInput';
import { signScale } from '../../src/presentation/region/townGames/hotSpringBaths';

afterEach(() => { setGameButtons(null); deviceInput.claim('keyboard'); });

describe('a game\'s help', () => {
  it('draws A as a keycap on the keyboard and as a round button on a pad', async () => {
    const target = document.createElement('div');
    const app = mount(Controls, { target, props: { controls: [{ keys: ['A', 'D'], does: '瞄準' }] } });
    await tick();
    expect(target.querySelectorAll('.gh-key.round')).toHaveLength(0);
    deviceInput.claim('gamepad'); await tick();
    expect([...target.querySelectorAll('.gh-key.round')].map(k => k.textContent)).toEqual(['A']);
    await unmount(app);
  });
});

describe('a game\'s touch buttons', () => {
  const labels = async (names: readonly [string, string] | null, props: { volley?: boolean; fish?: boolean }) => {
    setGameButtons(names);
    const target = document.createElement('div');
    const app = mount(TouchControls, { target, props: { camera: false, ...props } });
    await tick();
    const buttons = [...target.querySelectorAll('.actions button')];
    const out = buttons.map(b => b.getAttribute('aria-label'));
    // Every button has a drawn icon, and no emoji.
    for (const b of buttons) { expect(b.querySelector('svg path')?.getAttribute('d')).toBeTruthy(); expect(b.textContent).not.toMatch(/\p{Extended_Pictographic}/u); }
    await unmount(app);
    return out;
  };
  it('leaves out a button the game does not use', async () => {
    expect(await labels(['揮劍', '—'], { volley: true })).toEqual(['揮劍']);
    expect(await labels(['—', '煞車'], { volley: true })).toEqual(['煞車']);
  });
  it('keeps both where the game has both', async () => {
    expect(await labels(['丟雪球', '蹲下'], { volley: true })).toEqual(['丟雪球', '蹲下']);
    expect(await labels(null, { volley: true })).toEqual(['擊球', '跳']);
    expect(await labels(null, { fish: true })).toEqual(['釣竿']);
  });
});

it('shrinks an inn sign the camera stands beside, and leaves the far ones alone', () => {
  expect(signScale(20)).toBe(1);
  expect(signScale(8)).toBe(1);
  expect(signScale(4)).toBe(.5);
  expect(signScale(0)).toBeGreaterThan(0);
});
