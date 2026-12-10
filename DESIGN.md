# DESIGN.md: token contract for the redesign

Locked. New screens use these values and nothing else. Change a token here first, never inline.

## Palette roles (dark only; the booth is dark)
| Role | Token | Value |
|---|---|---|
| Page background | --bg | #0D0E11 |
| Surface (cards, panels) | --surface | #16181D |
| Raised control | --surface-2 | #1F2228 |
| Divider / border | --line | #2A2E36 |
| Strong border | --line-strong | #3A3F49 |
| Text | --text | #EEF0F3 |
| Secondary text | --text-2 | #A3A8B3 |
| Tertiary text | --text-3 | #8A8F99 |
| Primary action / selection | --accent | #F5B544 (ink #241703) |
| Accent tint / border / text | --accent-soft / --accent-line / --accent-text | #1F1A0E / #4A3A16 / #FFD08A |
| Success | --ok / --ok-soft | #5BD49A / #12271D |
| Warning surface / text | --warn-soft / --warn-text | #2B220F / #E8D6B0 |
| Live (on air) | --live | #E5484D |

Accent means "the thing to do next" or "selected". Never decorative.

## Type
- One family: Inter (400/500/600). No serif, no second sans. Numbers use `font-variant-numeric: tabular-nums`, not a mono font.
- Ramp: 12 (captions), 14 (body, controls), 16 (lead, section titles), 20 (page title, big values), 28 (screen heading). Nothing in between.

## Spacing
4px grid: 4, 8, 12, 16, 24, 32, 48. No 10, 14, 18, 22.

## Radius (concentric: outer = inner + padding)
- 4: badges, small swatches
- 8 (--r-sm): buttons, inputs
- 12 (--r-md): groups holding 8px controls with 4px padding (segmented, steppers)
- 16 (--r-lg): cards and panels
- 999: status pills only

## Motion
- Curve `cubic-bezier(.2,0,0,1)`, 150 ms for state changes, 250 ms for panels.
- Press: `transform: scale(.97)`.
- Never `transition: all`; list the properties.

## Interaction
- Hit targets at least 44 × 44 px (the booth is dim and hurried). Visual size can be smaller if the hit area is 44.
- Every focusable element has a `:focus-visible` ring: 2px --accent, offset 2px.
- No dead zones: a whole row/card that looks clickable is clickable.
- Optical alignment over math alignment for icons and glyphs (−, +, ✓).

## Banned
Eyebrow labels above headings ("Etapa 3 de 5"); glowing text; rows of identical feature cards; emojis in UI; mixing serif and sans; walls of text; pulsing icons; purple gradients; fake dashboards; icon spam; decorative section separators; "01 /" section numbering; fake names in real screens; scores or readiness counters.

## Every screen is checked against
Worst-case data (long song titles, 40-item service, 5 projectors), empty state, loading state, and an error state, before it is called done.
