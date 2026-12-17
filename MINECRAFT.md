# Furnovskyland map: what changed and how to put it on the server

This is the handover for the server owner. The world was copied off the server, changed in singleplayer, and is now ready to go back. Everything below happened in the overworld; the Nether and the End were not touched.

The changes were made and tested in Horizon (a Minecraft 26.3 client). Test on a copy of the server before you replace the live world.

## What changed

| Area | Where | What |
|---|---|---|
| Stadium | pitch x 1306–1400, z -252..-111, floor y 47 | Full redesign (see below) and an NPC football match |
| Spawn island | 65 63 -143 | New island, spawn plaza, invisible barrier wall so new players can't swim off |
| Spawn greeter | 65 63 -138 | Mira, an NPC who offers new players a teleport to the main station |
| Main station | x 726–744, z -121..-77 | The old hub, rebuilt as Csillagkép-domb station with a car park by the highway |
| Railway | whole network | 114 slow-down rails at 19 stations replaced, carts go about 25 blocks/s |
| Manor | around 1140 -500 | Furniture on every floor, garden, 8 staff NPCs that walk around and talk |

### Stadium redesign

- Old fences around the pitch removed; advertising boards along all four sides.
- Two dugouts with benches and a painted technical area.
- Both round dressing rooms furnished: benches, lockers, tactics board, physio bed, showers.
- Floodlights hung from the roof on all four sides, plus hidden light over the pitch.
- Hidden light blocks over every stand tier, walkway and the concourse (about 5,600), so the whole bowl is lit at night, with or without shaders.
- Hidden light blocks over every stand tier, walkway and the concourse (about 5,600), so the whole bowl is lit at night, with or without shaders.
- Big screen under the south roof (x 1338–1368, y 80–108, z -94):
  - lamp digits for the score and the match minute;
  - a live mini-map of the pitch with one dot per player and the ball.
- Goal effects: lamps in the boards behind each goal flash, a horn sounds, fireworks go off.
- Iron gate at the players' tunnel: closed between matches, opens at kick-off.
- Fan areas:
  - north lower tier painted red/white, south lower tier light-blue/white;
  - a glass-walled away section;
  - team banners on the middle tier.
- 4 VIP boxes (east), a press box and a commentary booth (west), a TV camera gantry under the east roof.
- 4 entrances (A west, B north, C east, D south), each with turnstiles, lanterns, a sign and a steward NPC.
- Ticket kiosk with a seller inside entrance A. The outer glass door there was widened to 5 blocks.
- 8 hidden cameras that admins can look through (see "Cameras").
- Admin control room on the tunnel roof (x 1274–1283, z -185..-179, y 53–56).

## Putting it on the server

1. **Back up the live server** (the whole server folder).
2. Stop the server.
3. Get the changed world. The world itself is too big for this repo (about 640 MB), so it comes as a zip of the save folder, sent separately. It has the same layout as the server's world folder (`dimensions/minecraft/...`, `level.dat`, `datapacks/`). Copy only these into the server's world folder, replacing what is there:
   - `dimensions/minecraft/overworld/` (the blocks and entities: `region`, `entities`, `poi`, `data`)
   - `datapacks/`
   - `level.dat` (spawn point, game rules and the minecart experiment)

   Leave everything else alone: `the_end`, the Nether, `players`, the root `data` folder and the server config. Then nobody's inventory or progress goes back in time. Anything built in the overworld on the server after the copy was made will be lost; rebuild it or copy those chunks over separately.
4. The data packs are already inside the world (`datapacks` folder), so there is nothing extra to install.
5. Skins: the NPCs, footballers and fans use custom skins from a resource pack. Add this to `server.properties`:

   ```properties
   resource-pack=https://furnovskyland.vercel.app/minecraft/furnovskyland-skins.zip
   resource-pack-sha1=7c5bbad5ebf9fc1cea7cfa2f036f6baad715b407
   ```

   The link works once the website is deployed with this change. Until then, give players [`public/minecraft/furnovskyland-skins.zip`](public/minecraft/furnovskyland-skins.zip) to install themselves. Without the pack the NPCs show the default skin, and everything else still works.
6. Start the server and run `/datapack list`. These should be on:
   - `football.zip`, `stadium.zip`, `hub_station.zip`
   - `manor_npcs.zip`, `spawn_greeter.zip`
   - `spawn_island.zip`, `spawn_island_wall.zip`, `railfix_undo.zip`
7. Check that the settings came across with `level.dat`. If anything is off, fix it:
   - world spawn on the island: `/setworldspawn 65 63 -143`
   - `/gamerule max_minecart_speed 24` (fast carts). This rule only exists while the **minecart_improvements** experiment is on, and that experiment is stored in this `level.dat`. You can't switch it on with a command, so if you keep the server's old `level.dat` the railway stays at normal speed.
   - `/gamerule command_block_output false`
8. Give yourself and other trusted players admin for the stadium: `/tag <name> add fb_admin`.

## Running a match

The control room sits on the tunnel roof on the west side. Press the button outside the glass door (or the one inside) to open the door. Only players with the `fb_admin` tag can use the buttons; others get a message.

| Button | Where | Does |
|---|---|---|
| START | front desk | Kick-off (opens the tunnel gate) |
| PAUSE | front desk | Pause / resume |
| STOP | front desk | End the match now, remove the NPCs |
| HALF LENGTH | front desk | Cycle the length of a half |
| FIREWORKS | front desk | Fireworks over the pitch |
| CROWD | side desk | Fans on / off |
| WAVE | side desk | Mexican wave |
| LINE-UPS | side desk | Line-ups in chat |
| FLOODLIGHTS | side desk | Auto (on at night) → On → Off |
| CAMERAS | side desk | Camera menu in chat |
| TUNNEL GATE | side desk | Open / close the gate |
| GOAL FX TEST | south desk | Test the goal lights, horn and fireworks at both ends |

The same things work from chat: `/function fb:start`, `/function fb:stop`, `/function fb:fl_cycle`, `/function fb:goal_test`.

The match only runs while a player is within 200 blocks of the pitch, and a half lasts 4 minutes by default.

### Cameras

Admins press CAMERAS (or type `/trigger fb_cam set 10`) and click a camera in chat:

1. Main camera (follows the ball)
2. Close-up
3. Top view
4. Behind the north goal
5. Behind the south goal
6. Players' tunnel
7. Big screen
8. TV gantry

Watching puts you in spectator mode. Click **[Vissza / Exit]** (or `/trigger fb_cam set 9`) to get your old game mode back; you land in the control room. The cameras are invisible armour stands with the tag `fb_cam`. If they get killed, `/function fb:room_build` puts them back.

The big screen can't show real video; Minecraft can't draw a camera feed onto blocks. It shows the score, the minute and a live dot map of the match.

## Undo

Undo in this order: the stadium first (`/function st:undo_all`, while `football.zip` is still on), then `/function fb:uninstall`, then disable the packs. `st:undo_all` also switches off the floodlights, the screen and the gate and removes the cameras, so no powered blocks or bars are left behind.

Every undo only reverts blocks that are still exactly as they were placed, so it never removes something built on top afterwards.

| What | Command |
|---|---|
| Whole stadium redesign | `/function st:undo_all` (single phases: `/function st:undo_p1_surrounds` … `st:undo_p9_entrances`, `st:undo_p10_lighting`) |
| Stadium control room | `/function fb:room_undo` |
| Football match pack | `/function fb:uninstall`, then disable `football.zip` |
| Spawn island | `/function si:undo_0` and `/function si:undo_1` |
| Spawn island wall | `/function siw:undo` |
| Spawn greeter | `/function sg:uninstall` |
| Station slow-down removal | `/function railfix:undo` |
| Manor staff NPCs | `/function manor_npcs:remove`, then disable `manor_npcs.zip` (`/function manor_npcs:spawn` puts them back) |
| Manor furniture | ask for the undo data pack (`manor_furniture_undo.zip`, not part of the world), then `/function furniture_undo:run` |
| Station rebuild | no undo pack; restore the region file `r.1.-1.mca` (region, entities, poi) from your server backup |

## Things to know

- **Performance.** A match with the 420-fan crowd ran at about 17–20 TPS in testing. If the server struggles, turn the crowd off with the CROWD button.
- **Version.** The packs use 26.x features: mannequin NPCs, `spectate`, and `time query minecraft:day`. They need a 26.x server.
- **Paper/Spigot.** Data packs work there too. Run the full check above (a test match, the cameras, the floodlights at night) on a test copy first, because this was only tested in Horizon.
- **Tested:** a full match with the crowd, goal lights at the scoring end, every control-room button as an admin, all 8 cameras and leaving them (game mode restored), and the full stadium undo reset.
- **The ticket kiosk is decoration only.** There is no ticket system; the turnstiles are pressure plates anyone can walk over.

