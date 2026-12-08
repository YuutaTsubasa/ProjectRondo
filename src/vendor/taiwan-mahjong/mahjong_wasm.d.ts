/* tslint:disable */
/* eslint-disable */

/**
 * P2P 房間：開房者的瀏覽器就是伺服器。每個連線（房主自己也是一個）用一個數字 id，
 * 收發的訊息跟 WebSocket 伺服器完全一樣（見 mahjong_core::protocol）。
 *
 * JavaScript 端用法（見 src/lib/local/worker.js 的 p2p 模式）：
 *   const room = new HostGame('{"bot_delay_ms":700}');
 *   room.connect(0);                       // 房主自己
 *   room.message(0, '{"type":"hello","host_key":"…","name":"悠太"}');
 *   // 回傳 {"replies":[…], "changed":true}：replies 回給這個連線；changed 時把狀態送給所有連線
 *   room.view(0);                          // 這個連線看到的牌桌
 */
export class HostGame {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * 目前連著的 id（廣播用）
     */
    client_ids(): Uint32Array;
    connect(id: number): void;
    /**
     * 連線中斷。狀態有變（有人離線）時回傳 true。
     */
    disconnect(id: number): boolean;
    /**
     * 處理一則訊息，回傳 `{"replies":[…],"changed":bool}`
     */
    message(id: number, msg_json: string): string;
    constructor(host_key: string, settings_json?: string | null);
    tick(): boolean;
    /**
     * 這個連線看到的牌桌狀態（JSON 字串）
     */
    view(id: number): string;
}

export class LocalGame {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * 執行動作：`{"action_id":3}` 或 `{"type":"discard","tile":"5m"}`
     */
    act(action_json: string): void;
    chat(text: string): void;
    /**
     * 建立單機房間並坐下。`settings_json` 可省略，格式同伺服器的 Settings。
     */
    constructor(name: string, character?: string | null, settings_json?: string | null);
    /**
     * 回到大廳（例如要換設定）
     */
    reset(): void;
    seat(): number;
    set_auto(on: boolean): void;
    set_character(id: string): void;
    /**
     * 開始（或再來一場）：空位自動補電腦
     */
    start(): void;
    /**
     * 推進時間：電腦出牌、逾時處理。狀態有變時回傳 true。
     */
    tick(): boolean;
    update_settings(settings_json: string): void;
    /**
     * 目前狀態（JSON 字串），格式同伺服器送給你的狀態
     */
    view(): string;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_hostgame_free: (a: number, b: number) => void;
    readonly __wbg_localgame_free: (a: number, b: number) => void;
    readonly hostgame_client_ids: (a: number) => [number, number];
    readonly hostgame_connect: (a: number, b: number) => void;
    readonly hostgame_disconnect: (a: number, b: number) => number;
    readonly hostgame_message: (a: number, b: number, c: number, d: number) => [number, number];
    readonly hostgame_new: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly hostgame_tick: (a: number) => number;
    readonly hostgame_view: (a: number, b: number) => [number, number];
    readonly localgame_act: (a: number, b: number, c: number) => [number, number];
    readonly localgame_chat: (a: number, b: number, c: number) => void;
    readonly localgame_new: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly localgame_reset: (a: number) => void;
    readonly localgame_seat: (a: number) => number;
    readonly localgame_set_auto: (a: number, b: number) => void;
    readonly localgame_set_character: (a: number, b: number, c: number) => [number, number];
    readonly localgame_start: (a: number) => [number, number];
    readonly localgame_tick: (a: number) => number;
    readonly localgame_update_settings: (a: number, b: number, c: number) => [number, number];
    readonly localgame_view: (a: number) => [number, number];
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
