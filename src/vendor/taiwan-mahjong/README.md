# Taiwan Mahjong engine

The game engine of the owner's [TaiwanMahjong](https://github.com/YuutaTsubasa/TaiwanMahjong), MIT (see `LICENSE`):
rules, scoring, bots and hints, compiled from Rust to WebAssembly. Version 0.8.0, commit `8511812`.

Only the engine is here. That project's characters and art are CC BY-NC 4.0 and are not used; the table shows its own names.

To update, run `npm run build:wasm` there and copy `mahjong_wasm.js`, `mahjong_wasm.d.ts` and `mahjong_wasm_bg.wasm`
from `src/lib/local/pkg`. Do not edit them here.
