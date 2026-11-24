# Design concepts

Three separate UI design directions for Trayl. They have **not been merged yet**.

| File | Concept |
| --- | --- |
| `trayl-design-v1.pdf` | V1: "a running zine you carry in your ear" |
| `trayl-design-v2.pdf` | V2: "run with your past, your city and your friends" |
| `trayl-design-v3.pdf` | V3: "run with ghosts, sounds and friends" |

Until a merged design exists, use these for reference only. Keep following the UI rules and screen specs in `docs/AGENT_PROMPT.md` and `docs/research/running-app-research-ui.pdf`. Don't restyle the app from any single concept unless asked.

## Merged direction (chosen 2026-11-23)

The app now uses a blend of all three concepts, implemented in `src/components/kit.tsx`. This replaces the dark-only palette in `docs/AGENT_PROMPT.md` section 4.

- **Palette:** beige paper base with forest green as the main colour. Paper `#F1EADB`, Hunter `#1E4D3A` (you, primary actions, ahead), Brick `#B5452B` (behind, record, small rules), Mustard `#D8A32E` (ready/unlocked soundmarks). Ghosts are warm grey, hollow and dashed.
- **From V2:** calm layout, serif headings (Newsreader), typewriter labels (IBM Plex Mono), hairline rules, short brick rule under titles, underlined tabs.
- **From V1:** ticket cards with a perforated stub and serial number, stamped results ("GHOST BEATEN BY 0:12"), stamp-style soundmark states.
- **From V3:** forest green as the lead colour, and a huge condensed gap readout (Oswald) on the run screen.
- **Map:** Mapbox `outdoors-v12`.
