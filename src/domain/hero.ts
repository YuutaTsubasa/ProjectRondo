/** The two knights a journey can be played as. */
export type Hero = 'male' | 'female';
export const HEROES: readonly Hero[] = ['male', 'female'];
export const HERO_LABEL: Readonly<Record<Hero, { readonly name: string; readonly english: string }>> = {
  male: { name: '男騎士', english: 'KNIGHT · HE' },
  female: { name: '女騎士', english: 'KNIGHT · SHE' },
};
export function isHero(value: unknown): value is Hero { return value === 'male' || value === 'female'; }
