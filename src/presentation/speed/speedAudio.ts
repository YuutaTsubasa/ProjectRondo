import type { SpeedEvent } from '../../domain/speed/speedRun';
import { createStageAudio, type StageEffect } from '../audio/stageAudio';

/** Footsteps, take-off and landing come from the knight's own motion; these are the rest. */
const CUES: Partial<Record<SpeedEvent, StageEffect>> = {
  coin: 'coin', hit: 'hit', hurt: 'hit', fall: 'death', checkpoint: 'checkpoint', boost: 'swing', slide: 'swing', homing: 'swing', hop: 'swing', spring: 'takeoff', pad: 'takeoff', rail: 'land',
};
export function createSpeedAudio() {
  const audio = createStageAudio('course');
  return {
    ...audio,
    hear(events: readonly SpeedEvent[]) {
      for (const cue of new Set(events.map(event => CUES[event]))) if (cue) audio.play(cue);
      if (events.includes('finish')) audio.finish();
    },
  };
}
