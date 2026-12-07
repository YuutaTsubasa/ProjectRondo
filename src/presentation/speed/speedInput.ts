import type { SpeedInput } from '../../domain/speed/speedRun';

const dead = (v: number) => Math.abs(v) < .18 ? 0 : (v - Math.sign(v) * .18) / .82;

/** SilverKnight's layout: Space jump, Shift slide, F boost, X homing; on a pad A, B, RT and X. Ctrl is left out, since Ctrl+W closes the tab. */
export function createSpeedInput(): { read(): SpeedInput; dispose(): void } {
  const keys = new Set<string>(), down = (...codes: string[]) => codes.some(code => keys.has(code));
  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  };
  const lift = (event: KeyboardEvent) => { keys.delete(event.code); }, clear = () => keys.clear();
  window.addEventListener('keydown', press); window.addEventListener('keyup', lift); window.addEventListener('blur', clear);
  return {
    read() {
      const pad = navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard'), button = (i: number) => (pad?.buttons[i]?.value ?? 0) > .35;
      const axis = (plus: boolean, minus: boolean, stick: number) => Math.max(-1, Math.min(1, Number(plus) - Number(minus) + stick));
      return {
        x: axis(down('KeyD', 'ArrowRight') || button(15), down('KeyA', 'ArrowLeft') || button(14), dead(pad?.axes[0] ?? 0)),
        y: axis(down('KeyW', 'ArrowUp') || button(12), down('KeyS', 'ArrowDown') || button(13), -dead(pad?.axes[1] ?? 0)),
        jump: down('Space', 'KeyJ') || button(0), attack: down('KeyX') || button(2),
        slide: down('ShiftLeft', 'ShiftRight', 'KeyK') || button(1), boost: down('KeyF', 'KeyL') || button(7),
      };
    },
    dispose() { window.removeEventListener('keydown', press); window.removeEventListener('keyup', lift); window.removeEventListener('blur', clear); },
  };
}
