# Knight portraits

`public/portraits/knight-<hero>-face.webp` (the stage HUD's avatar) and `knight-<hero>-stand.webp` (the dialogue's
standing portrait) are rendered from the knights' own 3D models, through the title menu's portrait scene: the same
materials, lights and painting pass, the Idle clip's first frame, eyes open. No generated illustration.

Re-render whenever a knight's model changes (`tools/player-model/import.mjs`):

1. Start the dev server and open `http://localhost:5173/tools/portrait/`.
2. In the page's console, for each hero (`male`, `female`) and kind (`face`, `stand`), call
   `await portraitTool.render(hero, kind)`. It returns a transparent PNG as a data URL; save each one as
   `<folder>/<hero>-<kind>.png`.
3. Run `python tools/portrait/finish.py <folder>`. It writes the four WebPs and trims the standing figures to their
   outline.
4. `tests/presentation/dialogue/portraitAssets.test.ts` checks every file exists, is transparent, still and, for the
   faces, square.

The framing is in `framing()` in `portrait.ts`: the face is aimed from the head joint, so a model whose head moved
stays framed the same.
