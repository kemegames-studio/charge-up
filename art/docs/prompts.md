# Charge Up — ChatGPT prompt queue

One conversation per account. First message: the art bible prompt from `art-bible.md`; on a new account also attach
`art/ref/style-reference.webp` (home + gameplay mockups) and add: "The attached image shows the approved home and
gameplay screens of this game; match their style exactly." Each job name is the file name in `art/chatgpt/` and the
job key in `tools/build_assets.py`. After saving a sheet run `build_assets.py <job>` then `export.py`.

## Done (account 1, chat 6adc980e-f53c-83ed-99a1-ed45503ba5ce, 2026-10-24, free limit after 3 images)

- `screen-home` — home mockup (layout blueprint; logo, Sparky and some icons are cut from it as placeholders)
- `screen-gameplay` — gameplay mockup (blueprint for HUD, battery bar, board, power-up tray)
- `board-sheet` — chargers off/on ×4, Sparky phone piece low/mid/full, blocker → `assets/board/*`

## Done (account 2, chat 6adca4c2-11d0-83ed-ae85-93489a93c668, 2026-10-24; paused after 5 images, "chats that include files or images" limit)

- `logo`, `sparky` (wave, cheer, sad, sleep, point, thumbs), `icons-a`, `powerups`, `app-icon`
- `tools/android_art.py` wrote the Android launcher icons and splash screens from `app-icon` and `logo`

## Done (account 3, chat 6adca762-9424-83eb-9962-6d39c99fe0d1, 2026-10-24)

- `avatars` (a1..a8), `shop-packs` (cut with one shared scale so packs grow), `feature-graphic`
  (first try drew the robot avatar instead of Sparky, kept as feature-graphic-robot.png; the redo is right)
  -> `assets/store/feature-graphic-1024x500.png`

Known nit: in `sparky/sad` the clasped hands read like a moustache; that pose is not used on any screen.

## Original queue (all generated)

### logo → assets/ui/logo.png
Same art bible. Transparent PNG, landscape 16:9: the "CHARGE UP" game logo exactly as on the home screen above (chunky yellow-to-amber 3D letters, thick navy outline, white lightning bolt through the U, glowing yellow cable and plug looping around), alone and centred, with the two small yellow lightning sparks. No background, no glow box behind it, no other text.

### sparky → assets/sparky/{wave,cheer,sad,sleep,point,thumbs}.png
Same art bible. Transparent PNG sprite sheet, landscape 3:2, exactly 3 columns x 2 rows: Sparky full body (arms and legs) exactly as on the home screen, same scale in every cell, each one alone with wide gaps, no glow, no sparkles, no shadows, no text. Row 1: WAVING happily (as on the home screen); CHEERING with both arms up, eyes closed, big laugh, battery full and green; SAD with a worried face, one red battery segment, hands together. Row 2: SLEEPING with closed eyes and a dark empty battery, slumped; POINTING to the right with one arm, curious smile; THUMBS UP with a wink.

### powerups → assets/powerups/{hint,reset,powerbank,freeze,bomb,lock}.png
Same art bible. Transparent PNG sprite sheet, landscape 3:2, exactly 3 columns x 2 rows: the five power-up icons exactly as in the gameplay tray above, but WITHOUT the round blue slot behind them and without count badges, each alone, same visual size, filling about 75% of its cell: glowing light bulb, blue circular arrows, green power bank with white lightning bolt, light-blue ice cube with snowflake, black bomb with sparking fuse; then a small golden padlock. No text.

### icons-a → assets/icons/{coin,heart,star,gift,trophy,bag,home,levels,lock}.png
Same art bible. Transparent PNG sprite sheet, square, exactly 3 x 3 chunky glossy 3D icons, each alone and centred, the same visual size, wide gaps, no shadows, no text: gold coin with an embossed lightning bolt (as in the counters), glossy red heart, gold star, gift box wrapped in blue with a yellow ribbon, gold trophy with a star (as in the nav bar), yellow shopping bag (as in the nav bar), blue house with a white door (as in the nav bar), a 2x2 grid of small rounded level tiles, small golden padlock.

### app-icon → assets/icon/app-icon-1024.png
Same art bible. Square 1:1 app icon, full bleed (no rounded corners, no border, no text): Sparky's happy face-only phone piece large in the centre, tilted slightly, on the bright electric-blue gradient, with a big glowing yellow lightning bolt behind it and a few sparks. Bold, readable at small size.

### avatars → assets/avatars/a1..a8.png
Same art bible. Transparent PNG sprite sheet, landscape 2:1, exactly 4 columns x 2 rows of round player avatars (head and shoulders inside a circle with a soft light-blue background, no ring, no frame), all the same scale, friendly glossy 3D style, every age and gender represented: a boy with a blue cap, a girl with headphones, a grandma with glasses, a robot, a fox, a panda, a kid astronaut, a cat with a lightning-bolt collar. No text.

### shop-packs → assets/shop/coins-1..6.png
Same art bible. Transparent PNG sprite sheet, landscape 3:2, exactly 3 x 2, piles of the lightning-bolt gold coins getting bigger: 1 coin; 3 coins; a small stack; a bigger pile; an overflowing pouch; an open treasure chest full of coins. Each alone, centred, no shadows, no text.

### Later (nice to have)
- `screen-win`, `screen-lose`, `screen-shop`, `screen-ranks` mockups to compare against the coded screens.
- Play Store feature graphic 1024x500 and phone screenshots.
