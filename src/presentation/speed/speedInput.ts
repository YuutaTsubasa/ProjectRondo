import { NO_INPUT, type SpeedInput } from '../../domain/speed/speedRun';
import { deviceInput } from '../input/deviceInput';

/** Space jump, J or X dash, Shift or K slide, F or L boost; a pad or touch comes through the shared device input. Ctrl is left out, since Ctrl+W closes the tab. */
export function createSpeedInput() {
  const keys = new Set<string>(), down = (...codes: string[]) => codes.some(code => keys.has(code)), gameplay = deviceInput.registerGameplay(false, false, true);
  let enabled = false;
  const press = (event: KeyboardEvent) => {
    if (!enabled || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  };
  const lift = (event: KeyboardEvent) => { keys.delete(event.code); }, clear = () => keys.clear();
  window.addEventListener('keydown', press); window.addEventListener('keyup', lift); window.addEventListener('blur', clear);
  return {
    setEnabled(on: boolean) { enabled = on; clear(); gameplay.setEnabled(on); },
    read(): SpeedInput {
      if (!enabled) return NO_INPUT;
      const stick = deviceInput.axis(), held = deviceInput.held(), axis = (plus: boolean, minus: boolean, value: number) => Math.max(-1, Math.min(1, Number(plus) - Number(minus) + value));
      return {
        x: axis(down('KeyD', 'ArrowRight'), down('KeyA', 'ArrowLeft'), stick.x), y: axis(down('KeyW', 'ArrowUp'), down('KeyS', 'ArrowDown'), stick.y),
        jump: down('Space') || held.has('jump'), attack: down('KeyX', 'KeyJ') || held.has('attack'),
        slide: down('ShiftLeft', 'ShiftRight', 'KeyK') || held.has('slide'), boost: down('KeyF', 'KeyL') || held.has('boost'),
      };
    },
    dispose() { gameplay.dispose(); window.removeEventListener('keydown', press); window.removeEventListener('keyup', lift); window.removeEventListener('blur', clear); },
  };
}
