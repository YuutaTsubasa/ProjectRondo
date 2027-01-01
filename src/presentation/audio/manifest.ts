import type { AudioBusId, SoundCue } from '../../domain/audio/soundCue';

export interface CueSpec {
  /** One entry per variant; a cue with several is chosen from by the caller. */
  readonly files: readonly string[];
  readonly bus: AudioBusId;
  /**
   * Playback volume. Every one-shot ships peak-normalised to −3 dBFS (`tools/audio/preprocess.mjs`),
   * so the balance between sounds lives here and nowhere else — re-cutting one asset cannot silently
   * change the level of the others.
   */
  readonly volume: number;
  /** Streamed rather than decoded up front. For the multi-megabyte music tracks. */
  readonly streaming?: boolean;
}

const AUDIO = '/audio';

/**
 * Every cue, and the file behind it.
 *
 * `satisfies` a total record over `SoundCue`, so a cue added to the union fails the build here until
 * it has an entry, while `as const` keeps the table itself from being rewritten by an importer.
 *
 * That gets as far as "every cue has files, and each is a string" and no further — a path that names
 * nothing on disk is still a `string`, and the sound bank's deliberately non-fatal missing-asset
 * policy turns it into one console warning rather than a failure anyone notices. The paths are checked
 * against `public/` in `tests/presentation/audioManifest.test.ts` for that reason; between the two,
 * a cue that silently plays nothing is a build failure rather than a discovery in play.
 *
 * Whether a cue loops is not stated here:
 * that is the *call site's* choice between `play` and `startLoop`, and a second declaration of it in
 * the manifest could only ever disagree with the one that actually decides.
 */
export const MANIFEST = {
  // The armour layer plays on every footfall, on take-off and on landing: it is the only armour
  // sample there is, and playback-rate jitter is what stops that reading as a machine gun.
  'footstep.armour': { files: [`${AUDIO}/sfx/armor-step.wav`], bus: 'sfx', volume: 0.45 },
  // Two variants, one per foot. Soft and long rather than percussive — the source was continuous
  // grass rustle, not discrete steps (spec §5.1).
  'footstep.grass': {
    files: [`${AUDIO}/sfx/footstep_grass_01.ogg`, `${AUDIO}/sfx/footstep_grass_02.ogg`],
    bus: 'sfx',
    volume: 0.25,
  },
  'jump.takeoff': { files: [`${AUDIO}/sfx/armor-step.wav`], bus: 'sfx', volume: 0.5 },
  'jump.land': { files: [`${AUDIO}/sfx/armor-step.wav`], bus: 'sfx', volume: 0.6 },

  // Lowest of all the one-shots: this is the most frequently repeated sound in the game.
  'ui.type': {
    files: [
      `${AUDIO}/sfx/ui_type_01.ogg`,
      `${AUDIO}/sfx/ui_type_02.ogg`,
      `${AUDIO}/sfx/ui_type_03.ogg`,
      `${AUDIO}/sfx/ui_type_04.ogg`,
    ],
    bus: 'sfx',
    volume: 0.3,
  },
  'ui.move': { files: [`${AUDIO}/sfx/ui-move.wav`], bus: 'sfx', volume: 0.5 },
  'ui.confirm': { files: [`${AUDIO}/sfx/ui-confirm.wav`], bus: 'sfx', volume: 0.6 },

  'sword.swing': { files: Array.from({length:8},(_,i)=>`${AUDIO}/sfx/sword/swipe-${String(i+1).padStart(2,'0')}.wav`), bus: 'sfx', volume: .55 },
  'ui.back': { files: [`${AUDIO}/sfx/ui-back.wav`], bus: 'sfx', volume: .6 },
  'stage.coin': { files: [`${AUDIO}/sfx/coin.wav`], bus: 'sfx', volume: .7 },
  'stage.hit': { files: [`${AUDIO}/sfx/hit.wav`], bus: 'sfx', volume: .7 },
  'stage.death': { files: [`${AUDIO}/sfx/death.wav`], bus: 'sfx', volume: .7 },
  'stage.checkpoint': { files: [`${AUDIO}/sfx/checkpoint.wav`], bus: 'sfx', volume: .7 },
  'stage.goal': { files: [`${AUDIO}/sfx/goal.wav`], bus: 'sfx', volume: .7 },
  'mahjong.tile': { files: [`${AUDIO}/sfx/mahjong-tile.wav`], bus: 'sfx', volume: .4 },
  'mahjong.call': { files: [`${AUDIO}/sfx/mahjong-call.wav`], bus: 'sfx', volume: .35 },
  'mahjong.win': { files: [`${AUDIO}/sfx/mahjong-win.wav`], bus: 'sfx', volume: .45 },

  // The town games' own sounds: generated with ElevenLabs Sound Effects (see CREDITS.md), trimmed and
  // peak-normalised to -3 dBFS like the rest.
  'game.tennis.hit': { files: [`${AUDIO}/sfx/games/tennis-hit.ogg`], bus: 'sfx', volume: 0.55 },
  'game.tennis.bounce': { files: [`${AUDIO}/sfx/games/tennis-bounce.ogg`], bus: 'sfx', volume: 0.35 },
  'game.tennis.net': { files: [`${AUDIO}/sfx/games/tennis-net.ogg`], bus: 'sfx', volume: 0.4 },
  'game.tennis.point': { files: [`${AUDIO}/sfx/games/tennis-point.ogg`], bus: 'sfx', volume: 0.45 },
  'game.inn.bell': { files: [`${AUDIO}/sfx/games/inn-bell.ogg`], bus: 'sfx', volume: 0.35 },
  'game.inn.splash': { files: [`${AUDIO}/sfx/games/inn-splash.ogg`], bus: 'sfx', volume: 0.45 },
  'game.inn.stoke': { files: [`${AUDIO}/sfx/games/inn-stoke.ogg`], bus: 'sfx', volume: 0.4 },
  'game.inn.tip': { files: [`${AUDIO}/sfx/games/inn-tip.ogg`], bus: 'sfx', volume: 0.4 },
  'game.snow.throw': { files: [`${AUDIO}/sfx/games/snow-throw.ogg`], bus: 'sfx', volume: 0.35 },
  'game.snow.hit': { files: [`${AUDIO}/sfx/games/snow-hit.ogg`], bus: 'sfx', volume: 0.5 },
  'game.snow.thud': { files: [`${AUDIO}/sfx/games/snow-thud.ogg`], bus: 'sfx', volume: 0.35 },
  'game.snow.ouch': { files: [`${AUDIO}/sfx/games/snow-ouch.ogg`], bus: 'sfx', volume: 0.5 },
  'game.bike.count': { files: [`${AUDIO}/sfx/games/bike-count.ogg`], bus: 'sfx', volume: 0.35 },
  'game.bike.go': { files: [`${AUDIO}/sfx/games/bike-go.ogg`], bus: 'sfx', volume: 0.4 },
  'game.bike.boost': { files: [`${AUDIO}/sfx/games/bike-boost.ogg`], bus: 'sfx', volume: 0.4 },
  'game.bike.ramp': { files: [`${AUDIO}/sfx/games/bike-ramp.ogg`], bus: 'sfx', volume: 0.4 },
  'game.bike.land': { files: [`${AUDIO}/sfx/games/bike-land.ogg`], bus: 'sfx', volume: 0.45 },
  'game.bike.crash': { files: [`${AUDIO}/sfx/games/bike-crash.ogg`], bus: 'sfx', volume: 0.5 },
  'game.bike.lap': { files: [`${AUDIO}/sfx/games/bike-lap.ogg`], bus: 'sfx', volume: 0.4 },
  // Synthesised by tools/audio/firework-sfx.py: a far, round thump, and one that crackles.
  'sky.firework': { files: [`${AUDIO}/sfx/firework-01.ogg`, `${AUDIO}/sfx/firework-02.ogg`, `${AUDIO}/sfx/firework-03.ogg`], bus: 'sfx', volume: 0.6 },
  'music.result': { files: [`${AUDIO}/music/result_victoire.ogg`], bus: 'music', volume: .5 },

  // Decode phrase loops once for gapless full-buffer playback.
  'music.palace': { files: [`${AUDIO}/music/palace_arcade.ogg`], bus: 'music', volume: 0.5 },
  'music.course': { files: [`${AUDIO}/music/course_cathartic.ogg`], bus: 'music', volume: 0.5 },
  'music.town': { files: [`${AUDIO}/music/town_tideglow.ogg`], bus: 'music', volume: 0.5 },
  'music.meadow': { files: [`${AUDIO}/music/meadow_tailwind.ogg`], bus: 'music', volume: 0.5 },
  'music.parlor': { files: [`${AUDIO}/music/parlor_title.ogg`], bus: 'music', volume: 0.5 },
  'music.hub': { files: [`${AUDIO}/music/hub_theme.mp3`], bus: 'music', volume: 0.5, streaming: true },
  'music.avg': { files: [`${AUDIO}/music/avg_theme.mp3`], bus: 'music', volume: 0.55, streaming: true },
} as const satisfies Record<SoundCue, CueSpec>;
