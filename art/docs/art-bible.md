# Charge Up — art bible (ChatGPT image generation)

Redesign started 2026-10-24 on branch `redesign`. The game keeps the name **Charge Up** (the board is plugs
charging a phone; the short-lived "Cat Spellbound" menu skin is dropped).

Every ChatGPT conversation starts by pasting the **art bible prompt** below. Once the home mockup exists, attach
`art/ref/style-reference.webp` (small copy of the approved home + gameplay mockups) on every new account so the
look stays identical.

## Design system

| Token | Hex | Where |
|---|---|---|
| Electric blue | `#2F7BFF` | Frames, panels, nav bar, secondary buttons |
| Blue bevel | `#79B8FF` | Lighter top edge of blue frames |
| Navy | `#1A2456` | Outlines, dark text |
| White / ice | `#FFFFFF` / `#EAF3FF` | Inner panels |
| Lightning yellow | `#FFD23F` | Ribbons, highlights, stars, logo |
| Amber | `#FF9E1B` | Coin rims, badges |
| Charge green | `#34D058` | Primary buttons, battery fill |
| Hot red | `#FF4757` | Low battery, close, alerts |
| Board tray / cells | `#1E2668` / `#2A3482` | Game board |
| Cables | red `#FF4757`, blue `#2E9BFF`, green `#2ED573`, yellow `#FFC312` | Chargers and wires |

Text is rendered by code, never baked into art: Lilita One (bundled locally) for display and numbers, white with a
navy outline on coloured buttons, navy on white panels. Arabic uses Cairo.

## Hero

**Sparky**, a cute smartphone: chunky rounded glossy white body, dark-navy screen showing a glowing cartoon face
(big white oval eyes with sparkles, wide smile), a small battery bar at the bottom of the screen, short stubby white
arms and legs. On the board Sparky appears as a face-only phone piece (no limbs). Keep Sparky static in the game
(no idle bob loops).

## Art bible prompt (paste first)

```
I'm designing the complete UI for a casual mobile puzzle game called "Charge Up". In each level the player drags glowing charging cables from coloured chargers to a cute smartphone character on a 6x6 grid board before its battery runs out; cables can't cross. For this whole conversation every image must follow this art bible exactly so all images look like one polished, top-chart game. Every image will be cut up and used in the real game exactly as you draw it, so follow the production rules strictly.

STYLE: premium glossy 3D casual mobile game art with top-chart polish, vibrant and saturated but clean and professional. Soft studio lighting from the top left, chunky rounded shapes, thick soft bevels, crisp dark-navy outlines on UI frames, subtle inner highlights. Energetic electric theme (lightning bolts, sparks, glowing cables) that always stays clean and readable, never cluttered.

COLOURS: electric blue #2F7BFF for frames, panels and the nav bar, with a lighter top bevel #79B8FF; deep navy #1A2456 for outlines and dark text; white #FFFFFF and ice blue #EAF3FF for inner panels; lightning yellow #FFD23F and amber #FF9E1B for title ribbons, highlights, stars and coins; charge green #34D058 for primary buttons and the battery fill; hot red #FF4757 for low battery, close buttons and alerts. The game board is a deep indigo tray #1E2668 with slightly lighter rounded indigo cells #2A3482. Cable and charger colours: red #FF4757, blue #2E9BFF, green #2ED573, yellow #FFC312.

HERO: "Sparky", a cute smartphone character: a chunky rounded phone with a glossy white body and a dark-navy screen that shows a big friendly glowing cartoon face (two large white oval eyes with little sparkles and a wide smile), a small battery bar at the bottom of the screen, and short stubby white arms and legs. Cheerful and brave, right for every age, no gender cues. On the board Sparky appears as a face-only phone piece without arms or legs.

PIECES: CHARGERS are chunky glossy rounded-cube wall chargers seen from the top-front, each in one cable colour with a white lightning-bolt symbol on top and a short cable stub. BLOCKERS are chunky grey concrete blocks with yellow-and-black hazard stripes. CABLES are thick glossy round cables in the four colours with a soft glow.

POWER-UPS: Hint (glowing yellow light bulb), Reset (blue circular arrows), Power Bank (green battery pack with a white lightning bolt), Freeze (light-blue ice cube with a white snowflake), Bomb (round glossy black bomb with a sparking fuse).
CURRENCIES: gold coin with an embossed lightning bolt; glossy red heart for lives; gold star.

PRODUCTION RULES (very important):
1. Sprite sheets: fully transparent background (real PNG transparency; never draw a checkerboard or a white background), items in exactly the grid I ask for, each item centred in its own equal cell with wide empty gaps, nothing touching or overlapping, no ground shadows, no text, no labels, no numbers.
2. UI frames, panels, buttons and badges are drawn EMPTY (no text, no numbers) because the game writes all text itself.
3. Backgrounds: full-bleed portrait 9:16, no UI, no text, no characters.
4. Screen mockups: portrait 9:16 full screen, no phone status bar, navigation bar or notifications.
5. Light always comes from the top left. When I ask for text in a mockup, spell it exactly.
```
