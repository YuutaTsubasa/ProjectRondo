# 林夢縱走 — the fairy forest's main stage (prototype)

*2026-12-26. A first playable version, for the user to try and change. Stage id `town-2`, number `A2`. Everything here is a proposal.*

Like 白城縱走, it is a dream (幻境) of its region built from the region's pieces: the route comes first and the forest is grown along it. It mixes the 3D dash with side-on platforming, and is about 5.2 km against the city's 3.7 km. The autopilot takes about 128 seconds with the boost and 164 without; the times for S, A, B and C are 145, 180, 230 and 320 seconds. There are no push-block rooms in this version.

| Act | What it is | Played | What is new or stressed |
| --- | --- | --- | --- |
| 林間道 | A mossy path between great trees, through a village of mushroom houses | 3D | Logs to jump, flower curtains to slide under, bramble pillars to dodge |
| 蕈之谷 | From cap to cap over a hollow of great mushrooms, and up its ledges | Side-on | **Springy mushrooms**, one after another |
| 霧湖 | Boardwalks over a lake in the mist, crystals, and vines to ride | 3D | The longest rail run so far, then four wide mushrooms in a row |
| 樹屋群 | Up through the tree houses by bridges and springs | Side-on | Springs and ledges in one climb |
| 大樹 | Three turns round the greatest tree, on boards along its bark | Side-on | Drop gates and a flower curtain on the climb |
| 樹冠 | Along a bough of the crown and down its vines, to a garden | 3D | Fast and open, as a reward |

## Springy mushrooms

A mushroom's bounce carries the knight to the next cap by itself: neither the stick nor the boost changes how far it goes, though holding back lets go of it. Without that, pressing the boost at random dropped the knight in 250 of 400 tries; the rule is `guided` on a spring in `speedStage.ts`, and a test holds the stick and the boost four different ways over every row of them.

## Colours

As in every stage, red hurts, blue is slid under and gold throws the knight on. The caps that are stood on are amber, not red, for that reason. The springs are the exception: they are red toadstools, told apart by their shape.

## Not decided

- **How it is entered.** For now only from the 額外內容 menu. The forest needs a place for it (the edge of the woods by 南林道, or 妖精村) and someone who sends the knight in.
- **The name**, and whether it should have push-block rooms as the city's dream does.
- **Its own music.** It plays the other parkour stages' track.
