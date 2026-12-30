# 湯火縱走 — the volcano's main stage (prototype)

*2026-12-30. A first playable version, for the user to try and change. Stage id `town-3`, number `A3`. Everything here is a proposal.*

The user asked for "the main parkour stage of the third place". It is taken to be the volcano (火山地區, with 溫泉鄉), which comes after the White City and the fairy forest in the list of regions.

Like the other two it is a dream (幻境) of its region: the route comes first and the land is built along it. It is about 5.4 km. The autopilot takes about 132 seconds with the boost and 170 without; the times for S, A, B and C are 150, 185, 235 and 330 seconds. There are no push-block rooms in this version.

| Act | What it is | Played | What is new or stressed |
| --- | --- | --- | --- |
| 溫泉街 | A street of timber inns hung with lanterns, steam from every gutter | 3D | Burning rocks to dodge, red fences to jump, blue ♨ curtains to slide under |
| 石灰棚 | Up terraces of white limestone and blue pools | Side-on | **Geysers** that throw the knight across the pools, and one great one |
| 熔岩河 | Black stone, a quarry and mine-cart rails over a river of lava between basalt cliffs | 3D | Rails on trestles, with the lava right under them |
| 熔岩洞 | A lava tube, open to the sky halfway | 3D | **The lava comes after the knight** |
| 火口 | Turns round a spire in the crater while the lake rises | Side-on | The lava again, on a climb |
| 外輪山 | Along the rim above the clouds, through silver grass, to an open-air bath | 3D | Fast and open, as a reward |

## The lava

Twice the lava follows (`Surge` in `speedStage.ts`): it starts a set way behind, moves at a set speed and never lets the gap grow past that start, so a fast knight cannot leave it far behind. It is slower than the knight without the boost, so a clean run is never caught; standing still, turning back or hitting things lets it close in. Being caught counts as a fall and returns the knight to the last checkpoint, with the lava back at its start.

| Where | Speed | Starts behind |
| --- | --- | --- |
| 熔岩洞 | 28 m/s | 48 m |
| 火口尖塔 | 11 m/s | 36 m |

As the camera looks ahead, a gauge at the top of the screen says how many metres back it is, and the edge of the screen glows from 30 metres in.

## Colours

As in every stage, red hurts, blue is slid under and gold throws the knight on. The lava is orange and black, the burning rocks are redder than it, and the geysers' vents carry a gold ring.

## Not decided

- **Whether the third place is the volcano.**
- **How it is entered.** For now only from the 額外內容 menu. 溫泉鄉 is the natural place.
- **The name**, and whether it should have push-block rooms as the city's dream does.
- **Its own music**, and a sound for the lava. It plays the other parkour stages' track.
- **Modelled obstacles.** They are built in code; no 3D generation credits were spent.
