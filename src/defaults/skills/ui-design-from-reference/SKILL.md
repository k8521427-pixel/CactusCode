---
name: ui-design-from-reference
description: Recreate and refine interfaces from screenshots and references, pixel-faithfully.
when_to_use: 'UI from a screenshot, mockup or reference, or exact visual fixes; not backend logic.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# UI design from reference

The reference is the spec. Reproduce its layout, sizes, colours and mood
faithfully, implement the user's corrections literally, and prove every
iteration with a screenshot of the real interface — never with "done".

## Reading the reference

- Extract the system, not just the picture: grid and spacing rhythm, card
  size and corner radius, type scale, colour palette (sample exact values),
  accent colour, icon style, where art bleeds and where plates/labels sit.
- Separate what to copy (layout, proportions, feel) from what to replace
  (other products' logos, mascots, text, artwork). The user's own branding
  wins over the reference's branding when they say so.
- Note states the reference does not show — empty, loading, selected,
  hover, error, small window, mobile — and design them in the same system
  instead of leaving defaults.

## Implementing

- Build with the project's own UI stack and theme tokens; one palette, one
  spacing scale, reusable components (card, plate, button) rather than
  one-off styling per screen.
- Precise effects the user asks for are implemented as asked: art full-bleed
  to the tile bottom, name on a translucent plate over it, progressive blur
  that strengthens downward (not a ragged edge), action button on the
  blurred part, selected state visibly different.
- No overlaps: buttons, panels and labels must not collide at any supported
  window size or UI scale. Flexible fields shrink, fixed controls keep
  their size, text truncates gracefully.
- Mobile: larger targets (~125% of desktop), semi-transparent controls over
  gameplay, safe areas, every desktop action has a touch equivalent.
- Accessibility floor: readable contrast on plates over art, visible focus,
  checkmarks/toggles actually visible on dark themes.

## Iterating with the user

- Show a screenshot of the running UI each round, same framing as the
  reference where possible, so differences are obvious.
- User corrections are literal and cumulative: "door into the small room on
  the left", "remove that room entirely", "stripes vertical", "darker",
  "bigger". Apply exactly, remove fully what was told to remove, and do not
  quietly re-add or "improve" their scheme.
- When they give a direction without a number, move noticeably: their
  "a bit darker/bigger" usually means more than your default step.
- Keep a short list of what from the mockup is not yet done (search bar,
  profile block, toggles) and say it plainly instead of implying parity.

## Verification

- Screenshot at desktop and mobile sizes, empty and filled states, selected
  and unselected, longest realistic text.
- Compare side by side with the reference: proportions, alignment, colour,
  spacing. Fix the largest visible difference first.
- Report what matches, what deliberately differs (branding, platform), and
  what remains.
