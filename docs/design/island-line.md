# 環島線 — the suspended railway round the island

*2026-12-30. A first playable version, for the user to try and change.*

A suspended monorail circles the whole island through five stations, both ways. Climbing to the platform, boarding, sitting down and getting off all happen in the one world, with no cut or loading.

| Station | Where | Near |
| --- | --- | --- |
| 白城南門 | West side of the meadow, outside the south gate | The city, the volleyball court, the cove |
| 冰地鎮 | South edge of the town | 冰地鎮 |
| 綠洲之都 | East side of the city | The desert |
| 溫泉鄉 | On the hillside | The hot springs, the volcano |
| 妖精村 | North of the village | The fairy forest |

- **內回** runs anticlockwise on the inner track, **外回** clockwise on the outer one. Once round is about 3.4 km and 5 minutes 8 seconds with stops.
- Five trains each way, about a minute apart. They stand for 17 seconds and reach 24 m/s.
- The line goes round the hills: at least 5.5 m clear of the land, no steeper than 14%. Trees keep off it, and pillars keep off roads and trails, standing astride them where they must.

## Play

- Glass screens line both edges of the platform and their gates open with the train's doors. The hanging board says how long until each loop's next train and which side it stops on.
- Walk in while the doors are open. Inside, the player walks about freely; by a seat, the interact button sits down to look out of the window, and gets up again.
- The display over each end of the car names the next stop. There are no fares and nothing to fail.
- Nobody can leave a moving car. A save keeps the last ground stood on, not the train.

## How it works

- `domain/railway` has the line, the timetable, and the sizes of the cars and stations. Where a train is depends on the clock alone, so there is nothing to save.
- Cars are not in the physics. A passenger walks in the car's own axes (`moveInCar`), and first thing in a frame the train, the passenger and the camera all move on together (`Player.shift`, `FollowCamera.shift`), so nobody slides on a bend.
- Stations, stairs and pillars are ordinary fixed colliders; a platform's gates are solid only while shut.
- Each loop's car is modelled once and instanced. Trains over 1100 m from the camera are not drawn.

## Not decided

- **Timed parcels** can be carried by train. That may make some of them too easy, or be just the point.
- **Its own sounds.** Arriving chimes with the inn's bell; the train itself is silent.
- **Other passengers**, and a stop closer to the palace.
