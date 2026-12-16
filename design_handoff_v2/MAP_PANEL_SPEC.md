# Map page — results panel (search + list): exact spec

Source of truth: `Lauks24 Fluid.dc.html`, map section. Open it in a browser at 1440px and 390px wide, and match it **pixel for pixel**. Copy the values below exactly. Don't swap in Tailwind or library defaults, and don't "improve" anything.

Font: **Lexend** (400/500/600). Ink `#1d2329`, secondary `#5d6670`, tertiary `#8a929a`, brand green `#3f6e4a`, dark green `#2f5538`, header blue `#3b5166`.

---

## 1. Panel container

| | Desktop (≥ 900px) | Mobile (< 900px) |
|---|---|---|
| Position | `absolute`, floating over the map: `top:16px; left:16px; bottom:16px` | Bottom sheet: `top:12px; left:0; right:0; bottom:0` |
| Width | `min(400px, calc(100% - 32px))` | full width |
| Radius | `22px` | `22px 22px 0 0` |
| Extra | — | `margin-bottom:-60px; padding-bottom:60px` (hides the bottom edge while dragging) |

Shared styles (frosted glass):
```
z-index:600; display:flex; flex-direction:column; overflow:hidden;
background:rgba(255,255,255,.86);
backdrop-filter:blur(24px) saturate(180%); -webkit-backdrop-filter:blur(24px) saturate(180%);
box-shadow:inset 0 1px 0 rgba(255,255,255,.75), 0 12px 40px rgba(20,26,32,.18);
```
The panel is a **flex column with 3 parts**: (A) a fixed header, (B) a scrolling list (`flex:1; min-height:0; overflow-y:auto`), and (C) a sticky CTA inside B. Only B scrolls. The header never scrolls away.

## 2. Header (A)

Wrapper: `flex:0 0 auto; display:flex; flex-direction:column; gap:10px; border-bottom:1px solid rgba(20,26,32,.06)`.
Padding: desktop `16px 16px 12px`, mobile `2px 16px 12px`.

Order from top to bottom:

### 2.1 SEO heading
- **Desktop:** the first child of the header. Wrapper `display:flex; flex-direction:column; gap:3px; padding:2px 4px 4px`.
  - `<h1>`: `margin:0; font-size:22px; line-height:1.18; letter-spacing:-.025em; font-weight:600; color:#1d2329; text-wrap:balance`. It may wrap onto 2 lines. **Never** truncate it with an ellipsis.
  - Count: `font-size:14px; font-weight:600; color:#2f5538; font-variant-numeric:tabular-nums`, e.g. "24 sludinājumi". Latvian plural: 1/21/31… → "sludinājums" / "uzņēmums".
- **Mobile:** the heading sits *inside the drag-handle area* (see §6), above this header. h1 is 18px with `letter-spacing:-.02em; line-height:1.2`; the count is 13px.
- No description paragraph. It goes in `<meta name="description">` only.

### 2.2 Search field
```
row:   display:flex; align-items:center; gap:8px; padding:0 6px 0 14px;
       border-radius:14px; background:rgba(20,26,32,.06)   ← no border
icon:  18×18 magnifier, stroke #5d6670, stroke-width 2, round caps
input: flex:1; min-width:0; border:0; outline:none; background:transparent;
       font-size:16px (16px is required so iOS doesn't zoom); padding:12px 4px; color:#1d2329
```
The placeholder changes with the mode:
- Uzņēmumi: "Meklē uzņēmumu, nozari vai vietu…"
- Pārdod: "Piem., traktors, teles, malka…"
- Pērk: "Piem., mieži, ruļļu prese…"

On mobile, focusing the input springs the sheet to full height.

### 2.3 Mode switch: Uzņēmumi / Pārdod / Pērk (iOS segmented control)
```
track: position:relative; display:grid; grid-template-columns:repeat(3,minmax(0,1fr));
       padding:3px; border-radius:12px; background:rgba(20,26,32,.06)
thumb: position:absolute; top:3px; bottom:3px; left:3px; width:calc((100% - 6px)/3);
       border-radius:9px; background:#fff;
       box-shadow:0 1px 2px rgba(20,26,32,.1), 0 3px 8px rgba(20,26,32,.06);
       transform:translateX(index*100%);
       transition:transform .5s cubic-bezier(.32,.72,0,1)   (none if prefers-reduced-motion)
label: position:relative; padding:7px 0; text-align:center; font-size:14px;
       active → weight 600, #1d2329;  inactive → weight 500, #5d6670
```
The switch fires on **pointerdown** (not click) so it feels instant. **One sliding thumb**, not three separate buttons with backgrounds.

### 2.4 Category chip carousel
- Outer wrapper: `position:relative; margin:0 -16px` (the strip bleeds to the panel edges).
- Scroller: `display:flex; gap:6px; overflow-x:auto; scrollbar-width:none; padding:2px 16px` (also hide the webkit scrollbar).
- Chip: `flex:0 0 auto; white-space:nowrap; display:flex; align-items:center; gap:6px; padding:7px 12px 7px <10px if icon, else 12px>; border-radius:999px; font-size:13px; font-weight:500`, with `transform:scale(.95)` on press.
  - Off: `background:rgba(20,26,32,.06); color:#1d2329`.
  - On: `background:#3f6e4a; color:#fff`. The icon turns white (`filter:brightness(0) invert(1)`).
  - Each chip has a 16×16 category icon from `/icons`. "Visas" has no icon.
  - Chips with subcategories end in a 10×10 chevron that rotates 180° while the dropdown is open (`.3s cubic-bezier(.32,.72,0,1)`). When subcategories are selected, show their count on the chip.
- **Edge fade:** a `mask-image` on the scroller, `linear-gradient(to right, …)`. Only fade an edge when there is more content in that direction (56px fade on desktop, 36px on mobile; the first 8px fully transparent). Recalculate on scroll and resize.
- **Arrow buttons (desktop only):** shown only when you can scroll that way.
  `position:absolute; top:50%; margin-top:-15px; left:8px | right:8px; 30×30; border-radius:50%; background:rgba(255,255,255,.92); backdrop-filter:blur(12px); box-shadow:0 1px 2px rgba(20,26,32,.1),0 4px 12px rgba(20,26,32,.12)`, with a 12px chevron (stroke 1.8) and `scale(.9)` on press.
  Clicking scrolls so the **first partly hidden chip** lands 40px from the edge (smooth scroll, instant with reduced motion). Don't scroll by a fixed number of pixels.
- Mobile: no arrows. You swipe, and the edge fade shows there is more.

### 2.5 Subcategory dropdown (opened from a chip)
- A frosted popover inside the panel, placed 8px under the chip. Width ≈ the panel width minus 24px. Its `max-height` fills the space left in the panel; the list scrolls inside it.
  `border-radius:18px; background:rgba(255,255,255,.94); backdrop-filter:blur(24px) saturate(180%); box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 0 0 1px rgba(20,26,32,.06),0 18px 48px rgba(20,26,32,.22)`.
- It opens with a spring scale/fade from the chip (`transform-origin` = chip centre). A transparent overlay over the rest of the panel closes it on click.
- Header row: 22px category icon, category name (15/600), and a green "Notīrīt" link (13/500) when anything is selected.
- The first row is "Visas apakškategorijas", with a **round** 20px check. Then a 1px divider, then one row per subcategory with a **rounded-square** 20px checkbox (radius 6). Rows: `padding:11px 10px; border-radius:12px; font-size:15px`, with the live count on the right (13px, `#8a929a`, tabular numbers).
  Checked: `background:#3f6e4a` with a white ✓. Unchecked: transparent with `inset 0 0 0 1.5px #c3c9ce`.
- **Multi-select.** The footer button is full width: green `#3f6e4a`, radius 12, 15/600, padding 12. Its text is live: "Rādīt 12 sludinājumus" / "Rādīt 1 uzņēmumu" / "Nav rezultātu".

## 3. Scrolling list (B)
`flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:8px 8px 16px; display:flex; flex-direction:column; gap:2px`.

Rows have **no card borders and no shadows**. They're flat rows on the glass, highlighted with a background tint.

### 3.1 Company row (Uzņēmumi)
```
row:    padding:12px 10px; border-radius:14px; display:flex; gap:12px; align-items:center;
        background: selected/hovered → rgba(63,110,74,.12), else transparent;
        transition:background .15s, transform .12s;  :active → scale(.98)
avatar: 46×46 circle, background:#e4eaf0, color:#3b5166, initials 14/600 (or the logo, object-fit:cover)
name:   15/600, letter-spacing:-.005em, plus a 15px green ✓ "verified" dot
spec:   13/500 #2f5538
place:  13/400 #5d6670
```

### 3.2 Listing row (Pārdod / Pērk)
```
row:    padding:10px; border-radius:14px; display:flex; gap:12px; same bg/hover/active as above
photo:  84×84, border-radius:12px, object-fit:cover
text column (flex column, gap:3px):
  category 12px #5d6670  + "Rezervācijai" pill (#3b5166, white, 11/600, radius 999, padding 2px 8px) when reserved
  title    15/500, line-height 1.3
  price    16/600, letter-spacing:-.01em; unit after it 12/400 #5d6670 (e.g. "€/t")
  meta     12px #5d6670, margin-top:auto → "Vieta · pirms 2 d."
```

### 3.3 Map ↔ list sync
- **Desktop:** hovering a row selects it (tints it and highlights/raises its pin). Clicking a pin selects its row **and scrolls the list** so the row sits 8px from the top (smooth). It also opens the small pin card on the map.
- **Mobile:** tapping a pin brings the sheet down to half height if it's higher, then scrolls the list to the row.
- Clicking a row opens the profile or listing page. The back bar returns to the map with the same mode, category, subcategories, search text and scroll position (see FLUID.md §3).

### 3.4 Empty state
Centred, `padding:36px 16px; gap:10px`: "Nekas netika atrasts" (16/600), then "Pamēģini citu kategoriju vai meklēšanas vārdu." (14, `#5d6670`), then a white pill button "Notīrīt filtrus" (`padding:10px 16px; radius 999; inset 0 0 0 1px #d9dee2`) that resets search, category and subcategories.

## 4. Sticky CTA (C): "+ Pievienot sludinājumu" / "+ Izveidot profilu"
- It's the **last child inside the scrolling list**, not outside it. When there are few results it sits directly under them; when the list overflows it sticks to the bottom.
- Pārdod/Pērk: "Pievienot sludinājumu" (always shown). Uzņēmumi: "Izveidot profilu", **only when logged out**.
```
wrapper: position:sticky; bottom:-16px  (= minus the list's bottom padding, so it sits flush with the edge);
         z-index:3; margin:6px -8px -16px; padding:12px 12px 14px;
         display:flex; justify-content:center;
         background:linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,.96) 18px);
button:  display:inline-flex; align-items:center; gap:7px; height:38px; padding:0 16px 0 13px;
         border-radius:999px; border:1px solid #2f5538;
         background:linear-gradient(180deg,#5a8c64 0%,#3f6e4a 52%,#335c3c 100%);
         color:#fff; font-size:14px; font-weight:500; letter-spacing:-.005em;
         text-shadow:0 1px 1px rgba(20,40,25,.35);
         box-shadow:inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px 0 rgba(0,0,0,.12),
                    0 1px 2px rgba(20,26,32,.18), 0 6px 16px rgba(63,110,74,.32);
         transition:transform .15s cubic-bezier(.2,.8,.2,1), filter .15s, box-shadow .15s;
  hover:  filter:brightness(1.07)
  active: transform:scale(.96); box-shadow:inset 0 2px 4px rgba(0,0,0,.18), 0 1px 2px rgba(20,26,32,.15)
icon:    14×14 "+" stroke icon (stroke-width 1.8, round caps), then the label without "+"
```
The button is a compact centred pill, **not full-width**.

## 5. Desktop map layout
- The panel floats over a full-bleed map. On desktop, pan the map so a selected pin is never hidden under the panel: if the pin's x < 480, pan it right.
- The pin card opens above the pin with a caret. Its close ✕ is a 26px circle in `#eef0ee`.

## 6. Mobile bottom sheet
- Drag handle area (the first child of the panel): `padding:8px 16px 6px; gap:8px; touch-action:none`. Handle 38×5, radius 3, `rgba(20,26,32,.18)`. Under it are the h1 and count (§2.1 mobile).
- **Three snap points** (translateY): full `0`, half `48%` of the map height, and peek (only the handle, heading and search showing, about 196px).
- Drag with pointer events and rubber-band resistance past the ends. On release, work out where the throw would land from the release velocity and **spring** to the nearest snap point (response ≈ .36s, critically damped; slightly bouncy for fast flicks). A tap on the handle cycles peek → half → full → half.
- Only the list (B) scrolls inside the sheet. The header stays fixed. With `prefers-reduced-motion` the sheet jumps straight to the snap point.

## 7. Don'ts (things Claude Code got wrong before)
- ❌ A white solid panel with a 1px grey border. ✅ Frosted glass + soft shadow, no border.
- ❌ Card-style list items with borders or shadows. ✅ Flat rows with a 14px radius and a background-tint highlight.
- ❌ Bootstrap-style tabs or 3 separate buttons for the modes. ✅ One segmented track with a sliding white thumb.
- ❌ A wrapping chip grid or visible scrollbar. ✅ A single-row scroller, edge fade masks, and desktop arrow buttons.
- ❌ A native `<select>` for subcategories. ✅ The frosted multi-select popover with live counts.
- ❌ A full-width flat green CTA below the panel. ✅ A compact glossy pill, sticky inside the list.
- ❌ The whole panel scrolling, including search. ✅ Only the list scrolls.
- ❌ System font, Inter or Roboto. ✅ Lexend.

## 8. Acceptance check
Put the prototype and the build side by side at **1440×900** and **390×844**, in all 3 modes, with a category and its dropdown open, a selected pin, an empty result, and a long list scrolled to the bottom. The spacing, radii, colours and font sizes must match within 1–2px.
