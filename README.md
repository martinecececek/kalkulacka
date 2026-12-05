# Scientific Calculator

A scientific calculator in plain HTML, CSS and JavaScript with a clean, responsive web layout.
No build step and no dependencies.

Every page shares one top bar from `nav.js`: the pages are grouped (Calculate: calculator, coordinates · Sky: star map, Sun · Learn: island map, flashcards), with the CZ / EN switch on the right. On narrower screens the pages move into a menu with a short description of each. To add a page, add it to the `NAV` list in `nav.js`.

## Features

- Trigonometry: sin, cos, tan and their inverses, plus hyperbolic functions (`hyp`), in DEG / RAD / GRA
- x², x³, xʸ, √, ∛, ʸ√x, x⁻¹, n!, log, ln, 10ˣ, eˣ, logₐx, |x|, %
- Fractions (`a⌟b`) and the `S⇔D` toggle between fraction and decimal results
- nPr, nCr, ×10ˣ, π, e, random numbers
- Degrees/minutes/seconds input and display (`° ′ ″`), engineering notation (`ENG`)
- Memory panel: variables A, B, C, D, X, Y, M with their values shown. `STO →` then a variable saves the result, tapping a variable uses it (e.g. `2A + B`), plus `M+` / `M−` and Clear. Values are kept between visits.
- Cursor editing (◀ ▶), history replay (▲ ▼) and `Ans`
- Light and dark theme that follows the system setting
- English and Czech: the CZ / EN switch in the header translates the whole site (`i18n.js`); Czech browsers start in Czech
- Keyboard support; memory, angle mode and history are saved in the browser
- Function groups (trigonometry, powers, more, memory) fold away with a tap on their heading; on phones the display and number pad stay pinned at the top while the functions scroll underneath

## GPS coordinates page (`coords.html`)

- Enter points as latitude/longitude in decimal or DMS (`50.4743964N, 14.3278153E`, `50°28′27.8″N 14°19′40.1″E`), or paste a whole list
- Interactive 3D globe (drag to turn, scroll/pinch to zoom from the whole Earth down to a few metres) showing the great-circle path and the spherical triangle with the North Pole: sides 90° − lat₁, 90° − lat₂, angle Δlon at the pole, and the latitude, longitude and central angles at the Earth's centre
- Two points: great-circle distance, central angle, initial and final bearing, midpoint, rhumb-line distance, with the calculation shown step by step (spherical law of cosines)
- Polygon area on the sphere, perimeter, centroid, orientation, warning for crossing edges; decimal ⇄ DMS converter

Land and borders come from [Natural Earth](https://www.naturalearthdata.com/) (public domain) via world-atlas and are bundled in `earth-data.js`.

## Star map page (`stars.html`)

An interactive planisphere (rotating star map):

- Drag the star disc to turn it; the date ring on the disc lines up with the hour ring on the cover, just like a paper planisphere
- Zoom with the mouse wheel, pinch or the +/− buttons; "Sky window" zooms straight to the visible sky
- The horizon window is calculated for any latitude/longitude (northern and southern hemisphere); pick a city or use your location
- About 5 000 stars down to magnitude 6, constellation lines and names (English, Czech, Latin), Milky Way, ecliptic, Messier objects and the Sun
- Hover a star for its name, constellation, magnitude, altitude and direction
- Animate the sky, jump to now, or set any date and time

Star data comes from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD-3-Clause, see `LICENSE-d3-celestial.txt`) and is bundled in `stars-data.js`.

## Sun declination page (`sun.html`)

- Table of the Sun's declination for every day of the year (`sun-data.js`), today highlighted
- Pick a date or click a cell to see its declination, the Sun's noon height and the day length for your latitude
- Year chart of the declination (solstices and equinoxes marked), the noon Sun height or the day length for your latitude; hover to read a day, click to look it up (`sun.html#noon`, `#day` open those views)

## Island map page (`island.html`)

A generator and editor for a topographic map of an ideal island on the equator (1 : 100 000, A3 sheet, UTM):

- Generate an island from a seed: highest point (600–1000 m), size (share of the 200 × 200 mm map field), coastline detail, ruggedness, which side the coastal lowland is on, number of lakes
- Shape the relief with brushes: Push (drag the contours), Raise, Lower, Smooth, Flatten. Contours update live, with index contours and contour numbers that sit in gaps in the line with the tops of the digits facing uphill
- Rivers and lakes are calculated from the terrain (depression filling, flow direction and accumulation), so they always run downhill into bays and lakes; valleys are cut in where rivers cross contours
- Tropical vegetation (rainforest, palm groves, mangroves, grassland) is generated and can be painted
- Names with fixed styles per kind (town, village, peak, range, cape, region, river, lake/bay, sea, feature note); water names in blue italics. Auto names in an invented language for the sea, main rivers, lakes, bays, capes and the main ridge
- Spot heights, contour numbers, map symbols (church, chapel, castle, chateau, ruin, lighthouse, lookout tower, viewpoint, filling station, campsite, harbour, cave, spring, waterfall…), buildings, roads and lines (main/minor road, track, footpath, tunnel, red/blue/green marked tourist trails, cableway, power line, pier) with automatic bridges and a slope readout, and areas (built-up area, sports ground, beach, swamp)
- Every stream gets a spring mark at its source and the steepest drops get waterfall marks, both recalculated when the terrain changes
- Settlements and roads can be generated: a harbour town and villages spread over the island, all joined into one road network routed over the terrain (with tunnels through ridges where that is shorter), plus lighthouses, a castle, a filling station, caves, a campsite and marked trails over the summits
- The sheet has the frame with minute and 10″ divisions, corner coordinates, the 2 km UTM grid, emphasised equator and central meridian (λ = 3° + 6° · n), title, scale, a legend built from what is on the map, and the author line. Map text in Czech or English
- An assignment checklist, layers (e.g. print only the names), undo/redo, autosave, project files, SVG/PNG export and A3 printing

## Geolingo – flashcards page (`flashcards.html`)

- Load a JSON or CSV file (choose it, drop it on the page or paste the text) and turn it into a deck of flashcards
- CSV with commas, semicolons or tabs, quoted cells and an optional header row; JSON as a list of objects, a list of pairs, an object of term → definition, or an object holding such a list
- Pick which column is the front, the back and an optional hint, with a live preview; common column names (front/back, question/answer, term/definition, otázka/odpověď, pojem/význam…) are recognised
- **Lessons** (`flashcards-lesson.js`, the default study mode): a learning path with one unit per theme, split into small lessons that unlock in order: a lesson has to be mastered (every card learned) before the next one opens, so it is repeated until then; a card goes up at most one level per lesson, so even a perfect lesson is played at least twice. The ring around a lesson is cut into one slice per run it needs; a slice fills each time you finish it. A lesson is about 10 quick exercises (multiple choice both ways, typing the term, matching pairs) with a check / continue bar. Mistakes are collected during the lesson and corrected in a round of their own at the end; mistakes that were never corrected (e.g. the lesson was left early) are kept for "Practise mistakes". Each card has a level 0–5 that rises as you answer it right. XP, a daily goal, a day streak, sounds (can be muted) and a results screen with accuracy and time
- Playful extras (`flashcards-fun.js`): Glóbík, an animated planet mascot that reads the questions and reacts to answers, player levels from XP, 16 badges with pop-up announcements, a treasure chest in the middle of every unit (bonus XP once the lessons above it are mastered, opened in a full-screen animation), +XP fly-ups, rising combo sounds, unlock animations and phone vibration. Animations are skipped when the system asks for reduced motion
- Study by flipping cards or by typing the answer (capitals, accents, punctuation, word order, text in brackets and small typos including swapped letters are forgiven; leaving out a word of a longer term counts as a slip; a typed answer judged wrong can be overruled with "I was right"; several answers can be separated by `;` `/` `,`), mark "know it" / "still learning", then repeat only the cards you missed
- Optional theme for every card: from a theme column (theme, topic, category, téma, okruh…), one theme for the whole file, or edited later in the card list (one card or all cards shown at once); study one theme at a time
- Shuffle, show the back first, study only unknown cards, browse and search all cards; keyboard shortcuts and swiping on phones
- Built-in decks from `flashcards-decks.js` (KGEO B107: 432 cards, 24 themes; KGEO B103: 226 cards, 15 themes) appear automatically; when that file changes the decks update and progress is kept; deleted built-in decks can be restored
- Decks and progress are kept in the browser; export a deck back to JSON or CSV; image links in cells show the picture

## Run locally

Open `index.html` in a browser.

## Deploy to GitHub Pages

1. Push these files to the root of a GitHub repository.
2. Go to **Settings → Pages**, set **Source** to *Deploy from a branch*, then pick `main` and `/ (root)`.
3. The site is published at `https://<user>.github.io/<repo>/`.
