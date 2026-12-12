// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import { setPlayerHero } from '../../../src/presentation/babylon/playerModel';

const { default: Portrait } = await import('../../../src/presentation/dialogue/Portrait.svelte');

let target: HTMLElement | undefined;
let component: Record<string, unknown> | undefined;

const render = () => {
  target = document.createElement('div');
  document.body.append(target);
  component = mount(Portrait, { target, props: { portrait: 'normal' } });
  flushSync();
  return target.querySelector<HTMLImageElement>('.portrait')!;
};

afterEach(() => {
  if (component) unmount(component);
  target?.remove();
  component = undefined; target = undefined;
  setPlayerHero('male');
});

describe('Portrait', () => {
  it('shows the standing portrait of the knight this journey plays as', () => {
    setPlayerHero('female');
    expect(render().getAttribute('src')).toBe('/portraits/knight-female-stand.webp');
  });

  it('is a decorative still image', () => {
    const portrait = render();
    expect(portrait.tagName).toBe('IMG');
    expect(portrait.getAttribute('alt')).toBe('');
  });
});
