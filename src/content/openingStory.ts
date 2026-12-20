import { parse } from '../domain/dialogue/script/parser';
import type { DialogueGraph } from '../domain/dialogue/dialogueGraph';
import type { Hero } from '../domain/hero';
import type { LessonId } from '../domain/story/opening';
import greeting from './dialogue/opening/harbour_greeting.dlg?raw';
import farewell from './dialogue/opening/harbour_farewell.dlg?raw';

/** Everything the opening says is a draft (issue #76): the names and the lines wait for the user. */
export type OpeningTalkId = 'greeting' | 'farewell';
export const GUIDE_NAME = '接應員';
/** The plan's temporary names. */
export const HERO_NAMES: Readonly<Record<Hero, string>> = { male: '羅都', female: '蘿多' };
const TALKS: Readonly<Record<OpeningTalkId, { readonly title: string; readonly source: string }>> = {
  greeting: { title: '碼頭上的人（暫定）', source: greeting }, farewell: { title: '先到處逛逛（暫定）', source: farewell },
};

export function openingTalk(id: OpeningTalkId, hero: Hero): DialogueGraph {
  const { graph, errors } = parse(TALKS[id].source.replaceAll('{HERO}', HERO_NAMES[hero]));
  if (!graph || errors.length) throw new Error(`Opening dialogue ${id} failed to compile: ${JSON.stringify(errors)}`);
  return graph;
}
export const openingChapter = (activeId: OpeningTalkId) => ({
  number: '00', title: '抵達白城港口', activeId, entries: (Object.keys(TALKS) as OpeningTalkId[]).map(id => ({ id, title: TALKS[id].title })),
});

/** One line for each of VOYAGE_LINES_AT. */
export const VOYAGE_LINES: readonly string[] = ['調令上只寫了一行：前往白城。', '海平線那頭，白色的城一層一層疊上去。', '船要靠岸了。'];
/** What each lesson asks, with the key it is done with as `inputHint` names it. */
export const LESSON_COPY: Readonly<Record<LessonId, { readonly title: string; readonly key: string; readonly say: string }>> = {
  jump: { title: '跳躍', key: 'SPACE', say: '跳兩下' },
  'air-jump': { title: '空中跳躍', key: 'SPACE', say: '跳起來，在空中再跳一次' },
  sword: { title: '揮劍', key: 'J', say: '揮兩下劍' },
  dash: { title: '衝刺', key: 'BOOST', say: '邊走邊按住，衝一段' },
};
