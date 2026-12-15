# Game plan: one stage per town, the story, and the side roads (2026-12-16)

The user's ideas from 2026-12-16, written down so later sessions start here. **Decided** means the user
said so. **Proposal** is Claude's and can change. **Open** is still to be thought through. This plan
replaces the line "five 3D and five 2D stages in every region" in [continent-plan.md](continent-plan.md).
The regions, towns and post office there still hold.

The user's rule on scope (decided): **list every idea, and build a rough playable version of each where it
can be done.** Polish can wait. Nothing is dropped for being too big; the cards exist so the work can be
shared out later, between people or between AI sessions.

## Main play: one long stage in the town

- **Decided:**
  - 2D and 3D are no longer separate stages. They are merged into **one full stage**.
  - The stage is laid over a whole town-like scene, with its route drawn through it.
- **Proposal:**
  - How to build the route:
    1. Draw one winding line through the White City.
    2. Lay the route along it.
    3. Where flat ground runs out, extend it upwards with platforms: walls, rooftops, the clock tower.
  - 2D parts are stretches where the camera locks to the side and the knight moves on a plane. Good places
    are the harbour wall, the inside of buildings and the climb up a tower.
  - 3D parts are dash runs through the streets.
- **Open:** how long it is. The user's aim is about **10 minutes**, as one stage or as two.

### The length, measured

- The White City is about 350 m by 450 m, so its diagonal is about 570 m.
- The knight dashes at 24 m/s (`MovementConstants.dashSpeed`), which is about 1.4 km a minute.
- 10 minutes of dashing is therefore about **14 km**, some 25 times across the city.

The route can't simply cross the city. It has to come back on itself in a different form:

- at another height (rooftops, walls, underground);
- on another plane (2D stretches);
- at another speed (platforming and puzzles slow it down);
- out of the city (the sea, the cliffs, the meadow).

**Proposal:** split the stage into **three acts of 3–4 minutes each, with checkpoints between them**. A
show demo (G-EIGHT) plays act 1 only.

## Main story

- **Decided:**
  - The hero is 羅都 (male) or 蘿多 (female). These names are temporary.
  - The hero has been posted here from somewhere else and arrives by boat at the White City harbour.
  - Someone meets them there and runs the tutorial, then tells them to wander the town and get to know it.
  - Each town ends with its main stage. In the White City, the dark organisation plans to blow the city up,
    and the hero goes in to stop it. Once that is done the story moves to the next town.
- **Open:**
  - The quests in between. One idea is investigating the dark organisation hidden in the White City.
  - Whether there is any fighting.
- **Proposal:** the opening (boat → harbour → guide → tutorial → free walk) is the first minutes of a demo,
  and the harbour already exists.

## Side roads

### The mahjong road

- **Decided:**
  - At 白石台麻館, talking to 一目元 (already there, see `src/content/parlorStory.ts`) brings news
    that an island mahjong league is about to be held.
  - Beat the boss of every town's parlor and you can play the final boss.
  - Each boss has one skill, for example: see the opponent's hand, draw a tile you name, or a guaranteed
    天胡 in the first round.
  - Beating a boss gives you their skill, for league games and for free play.
  - After beating five parlors, the final match is against 一目元 back in the White City. The 天胡 skill
    probably shows up here.
- **Open:**
  - Where the five parlors are, since there are four other towns.
  - The rules of using a skill (how often, at what cost).
- **Note:** the user's Virtual series has a Taiwanese mahjong game. Whether its rules code can be reused
  is open until someone reads it.

### The fishing road

- **Decided:**
  - Every area has a fishing spot.
  - You fill a fish book for each area.
- **Open:** the reward for a full book. One idea is a fish-book medal from each area's fishing fan club.

### Sports

| Town | Sport |
| --- | --- |
| White City | Volleyball (decided; the Virtual series also has volleyball) |
| 妖精之森 | Tennis (妖精網球) |
| 沙漠地區 / 綠洲之都 | Desert racing |
| 冰原地區 / 冰地鎮 | Snowball fights |
| 火山地區 / 溫泉鄉 | Open |

The marathon from continent-plan.md stays: a few laps round each town, racing NPCs.

### The management road

- **Decided:** in 溫泉鄉 you help the hot-spring town grow.
- **Open:** the story, and how the running of the inn plays.

## Already in the game that this plan uses

- The White City greybox and its dressing: harbour, plaza, streets, the parlor front.
- 白石台麻館 with 一目元's talks.
- The post office letter round.
- The dash and the knight's movement.

## Cards

Each item above has a GitHub issue in YuutaTsubasa/ProjectRondo. The issue holds the work, and this file
holds the picture. When an idea changes, change it here first.

| Issue | Item |
| --- | --- |
| #75 | The White City stage (replaces #6 and #7) |
| #76 | Opening: harbour arrival and tutorial |
| #77 | Main story: the dark organisation |
| #78 | Mahjong road |
| #79 | Fishing road |
| #80 | Volleyball |
| #81 | Tennis |
| #82 | Desert racing |
| #83 | Snowball fights |
| #84 | 溫泉鄉: management road and sport |
