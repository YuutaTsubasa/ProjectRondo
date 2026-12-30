# 白石藏品館 — a spot-the-difference walk (prototype)

*2026-12-30. A first playable version, for the user to try and change.*

A house on South Street in 白色王城, on the right after the south gate, is now a small museum. The keeper at its desk asks the knight to inspect the gallery in the basement.

## Rules

- The first room is the gallery as it should be. It counts for nothing; it is there to be remembered.
- In every room after it, either everything is the same or one thing is different. **The same: walk on. Different: turn back.**
- A right answer counts one; a wrong one takes the count back to nothing, and the next room is the original again.
- Six right in a row finish the inspection, and the knight is back at the desk.

It is meant to be calm. Everything on show stands still, the rooms are bright, and nothing appears behind the player. A wrong answer says what was different.

`domain/minigames/inspection.ts` holds the rules: a room is changed a little more often than not (58%), there are never more than three changed or three unchanged rooms in a row, and a change does not come back until all 26 have been shown. The keeper's book (`rondo.inspection.v1`) keeps the inspections finished and the changes found.

## How the rooms repeat without a cut

There is one hall, with a bent passage at each end; the two passages are the same shape. Someone who walks on is moved from the middle of the far passage to the middle of the near one, and someone who turns back is moved half a turn round the near one (`crossing` in `domain/town/gallery.ts`). `Player.carry` and `FollowCamera.carry` keep the speed, the stride and the camera. The corners hide the hall from there, so its change can be made unseen. Indoors the sun falls straight down, so half a turn does not swing the shadows round.

## Loading

The rooms' shaders and models are left out of the city's first frame and made ready after it, behind the closed door. Until they are, the keeper says that pieces are still being carried in.

## Not decided

- A reward for the first inspection, or for finding all 26.
- Music of its own. For now it plays the city's.
- More changes, or a harder round after the first.
