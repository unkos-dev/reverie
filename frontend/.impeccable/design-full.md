---
name: Reverie
description: A household ebook collection, ready to curate.
colors:
  shell: "var(--shell-ground)"
  sheet: "var(--sheet-ground)"
  surface: "var(--surface)"
  surface-2: "var(--surface-2)"
  surface-3: "var(--surface-3)"
  canvas-2: "var(--canvas-2)"
  hairline: "var(--hairline)"
  control-border: "var(--border-control)"
  foreground: "var(--fg)"
  muted: "var(--fg-muted)"
  faint: "var(--fg-faint)"
  accent: "var(--accent)"
  accent-soft: "var(--accent-soft)"
  accent-strong: "var(--accent-strong)"
  accent-text: "var(--accent-text)"
  on-accent: "var(--fg-on-accent)"
  danger: "var(--danger)"
  danger-soft: "var(--danger-soft)"
  danger-text: "var(--danger-text)"
  bar: "var(--bar)"
  bar-raised: "var(--bar-raised)"
  overlay: "var(--overlay)"
  neutral-dark: "#eef1fa"
  accent-dark: "#8fa8ff"
  danger-dark: "#ff8a93"
  neutral-light: "#121831"
  accent-light: "#3d55d8"
  danger-light: "#b91c1c"
  neutral-monochrome: "#f3f3f5"
  accent-monochrome: "#f3f3f5"
  danger-monochrome: "#ff8a93"
typography:
  display:
    fontFamily: '"Mona Sans", "Mona Sans Fallback", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1.111111
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"Mona Sans", "Mona Sans Fallback", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: '"Mona Sans", "Mona Sans Fallback", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  table-cell:
    fontFamily: '"Mona Sans", "Mona Sans Fallback", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.428571
  label:
    fontFamily: '"Mona Sans", "Mona Sans Fallback", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.333333
  book-title:
    fontFamily: '"Spectral", "Spectral Fallback", serif'
    fontSize: "clamp(1.6rem, 1.15rem + 1.8vw, 2.75rem)"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "0.01em"
    fontFeature: '"smcp"'
  book-title-long:
    fontFamily: '"Spectral", "Spectral Fallback", serif'
    fontSize: "clamp(1.4rem, 1.05rem + 1.5vw, 2.35rem)"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "0.01em"
    fontFeature: '"smcp"'
  book-text:
    fontFamily: '"Spectral", "Spectral Fallback", serif'
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.6
  book-listing:
    fontFamily: '"Spectral", "Spectral Fallback", serif'
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.333333
  metadata:
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.333333
  wordmark:
    fontFamily: '"Satoshi Variable", "Satoshi", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.32em"
  cover-title:
    fontFamily: '"Author Variable", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "0.005em"
rounded:
  sm: "9px"
  md: "12px"
  lg: "16px"
  xl: "18px"
spacing:
  '1': "4px"
  '2': "8px"
  '3': "12px"
  '4': "16px"
  '5': "20px"
  '6': "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-outline:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-destructive:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  button-link:
    backgroundColor: "transparent"
    textColor: "{colors.accent-text}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "34px"
  input:
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
    height: "34px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "16px"
  navigation-current:
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
---

# Design System: Reverie

## Overview

Creative North Star: "The book collection".

The collection supplies the imagery and colour. A floating translucent navigation bar sits above flat resting views,
with compact controls where catalogue density helps and open editorial space where reading and study lead. Covers retain
their own artwork rather than adopting the interface palette.

Mona Sans carries the interface, and Spectral carries the books' own titles and descriptions. Periwinkle marks primary actions, selection, focus, and reading progress. The dark
palette places a near-black sheet inside an ink-navy shell; light uses cool pale grounds, and Monochrome uses graphite.
The interface has no decorative texture. Existing generated covers retain their cloth textures and metallic detail.

**Key Characteristics:**

- Flat resting content beneath single-depth translucent floating chrome.
- Tonal steps, spacing, and typographic scale rather than nested bordered cards.
- Theme-following semantic colours with separate, fixed cover artwork.
- Local edit feedback, purposeful motion, and reduced-motion alternatives.

Functional behaviour is governed by the [specification index](../../docs/specs/index.md). This guide records the built
visual system.

## Colors

The theme-specific neutral, accent, and error anchors record the generated sRGB palette families. Component colour
assignments use the semantic roles.

### Primary

Periwinkle is the interface accent in dark and light. Monochrome replaces it with neutral light tones. Primary actions
use `accent` with `on-accent` text; hover uses `accent-strong`. Selection uses `accent-soft`, and readable accent text
uses `accent-text`.

### Neutral

`shell` surrounds the darker `sheet` in dark mode. Light keeps the same structure with a pale blue shell and near-white
sheet. `surface`, `surface-2`, and `surface-3` supply control fills and state changes. `hairline` separates content;
`control-border` identifies fields, checkboxes, radio buttons, switches, and selected controls. Foreground, muted, and
faint text retain distinct roles. `canvas-2` is the recessed well beneath segmented-control and tab tracks, matted
covers, metadata proposals, and links to other editions.

The native theme menu offers System, Light, Dark, and Monochrome. System follows the device preference with a dark
fallback. The first three options use periwinkle. Monochrome selects the dark account theme and stores its palette in a
browser-local cookie. Both choices resolve before the application module loads. Generated colour scales include sRGB and
Display P3 values.

### Error and artwork colours

The reserved red identifies errors that need action, with a message or icon. It does not replace neutral status styling.
The retained slot mark uses ochre (`#c9a961`); the Satoshi wordmark uses cream (`#e8e0d0`) in dark and near-black
(`#0e0d0a`) in light. Generated covers keep their theme-fixed cream, tan (`#e8dcc2`), ochre, and six dark binding tones.
These artwork colours do not become interface accents.

**The semantic colour rule.** Interface elements use semantic roles; fixed artwork keeps its own palette.

## Typography

Mona Sans is the self-hosted interface family, with tabular figures. Spectral sets text that belongs to the book: its
title, subtitle and description, and its title wherever the Library lists it. JetBrains Mono identifies ISBNs,
identifiers, and format codes. Satoshi remains in the uppercase wordmark. Author remains in generated cover titles, in
italic at 600 weight. A Library table row carries all three text families: a Spectral title, Mona Sans values and a mono
ISBN.

Interface text sets no italics. Spectral ships upright at weights 400, 500 and 600, and its small capitals come from the
`smcp` feature of the 500 weight. JetBrains Mono ships as one variable file covering weights 100 to 800.

Mona Sans and Spectral each fall back first to a local face with `size-adjust` and ascent, descent and line-gap
overrides, so swapping in the web font keeps line breaks and line boxes. The Mona Sans fallback uses the local fonts
`Arial`, `Liberation Sans` or `Arimo`; the Spectral fallback uses `Times New Roman`, `Liberation Serif` or `Tinos`. These
are metric-compatible sets, so one set of overrides fits each. The Spectral 500 fallback matches
small-capital title widths, and the title turns off small-capital synthesis so the fallback renders in mixed case at
that width. The Book route starts loading Spectral 500 as navigation begins, before its data arrives.

The Library heading uses the display role. Filter headings use the title role. Table cells and standard buttons use 14px
text; compact labels and cover metadata use 12px. Book titles under covers use Spectral at 14px and weight 600; table
rows and search results use the book-listing role at 15px. Generated-cover titles use 14, 17, or 22 SVG units according
to line length, within a 240 by 360 viewBox.

Text fields use 16px below the 768px breakpoint and 14px above it. Long table values truncate within their columns.

The Book title uses the book-title role: Spectral 500 in small capitals, with balanced wrapping and hyphenation. A title
longer than 50 characters takes the book-title-long size, so a 70-character title holds two lines at 1920px and three at
390px. The Metadata tab heading uses the same face, tracking and line height at `clamp(1.35rem, 1.05rem + 1vw,
1.85rem)`. The subtitle is Spectral 400 in the muted colour. Description prose uses the book-text role in the muted
colour, left-aligned, at about 90 characters a line: a 40em measure at 20px. The measure is counted in characters
because a `ch` is the width of the zero, and the tabular zero of Mona Sans is about 36% wider than its average letter.
Section headings on the Metadata tab are 18px at weight 600. The publication imprint, field names, and proposal sources
use JetBrains Mono at 11 to 12px; field names use weight 500.

**The fluid heading rule.** Scale new headings with `clamp()` (positive `rem` intercept, max at most 2.5 times min) and verify at 200% zoom.

## Layout

The desktop shell has a 12px outer inset and a sticky 52px top bar. Its three columns place navigation on the left,
search in a centre column up to 560px wide, and account controls on the right. The catalogue sheet fills the remaining
width, without a desktop maximum width.

**The ultrawide measure rule.** Let collection grids and tables use wide displays; set reading prose to a measure counted in characters, not `ch`, with Book descriptions at about 90 characters a line; and bound study and form layouts to a maximum content width so 3440px viewports stay composed.

Below 1024px, the top bar keeps the mark, search button, and account control. Primary navigation moves into a floating
bottom bar. The sheet remains rounded, and shell padding reserves room for the bottom bar. Admin destinations appear in
the account menu at these widths.

The Library header stays at full size while its collection scrolls. Shelves are chosen through Filters or the Shelves
page; there is no shelf-tab row. The toolbar wraps when needed. Its page search keeps a 240px width.

From 1600px, Filters opens a 316px panel beside the collection with a 12px gap. The collection narrows as the panel
opens. Below that breakpoint, Filters uses a right-hand modal sheet. The panel scrolls internally beneath its header.

Table rows are 52px in comfortable density and 40px in compact density. Native column widths share available space with
minimums before horizontal scrolling. Title has the largest flexible share. At 1024px the minimum-width table retains a
small horizontal scroll.

Covers keep a 2:3 aspect ratio. Their chosen pixel width stays fixed as the grid fits fewer or more columns, with 24px
horizontal and 28px vertical gaps. The default 180px width gives nine columns at 1920px with Filters closed. The batch
bar takes real space beneath the collection, keeping pagination clear when its contents wrap.

The Book page is a study layout centred at a maximum of 1248px, with padding of `clamp(16px, 2.4vw, 32px)`. A row above
the content holds the Library back link and, for adults, the Overview and Metadata tabs. Below 560px the cover stacks
above the text, centred and up to 172px wide. From 560px the cover takes a 140 to 184px column beside the study column;
from 860px that column grows to 212 to 244px and the cover stays in view while the page scrolls. The study column stops
at 904px. Its reader strip responds to the column's own width: below 810px the status buttons become one menu, below
620px the controls stack and Read and Download share the row, and below 480px the rating spans the full width.

The Metadata tab uses the full viewport width rather than the study measure. Below the book header and toolbar sits a 200px sticky section rail beside the comparison matrix; below `720px` the rail collapses into a Select menu above a two-column pinned-Current and single-source matrix, with the file record and other editions stacked underneath.

## Elevation & Depth

Resting content stays flat, separated by spacing, tonal steps, and typographic scale rather than nested bordered cards.
Existing cards keep hairline borders on resting grounds; floating navigation, batch bars, the Book reader strip, menus,
dialogs, and `TooltipContent` use the raised shadow. The default raised shadow is `0 20px 60px rgb(0 0 0 / 35%)`; light
uses `0 4px 16px rgb(0 0 0 / 10%)`. Navigation, batch bars, the reader strip, and the detached filter panel use a 22px
backdrop blur. The reader strip adds a 1px top highlight to the raised shadow. `TooltipContent` uses an opaque surface
rather than blurred bar material.

The normal modal scrim uses navy at 88% opacity. Monochrome derives the same opacity from its sheet ground.

Library cover artwork uses a light-theme shadow and no dark-theme shadow. On the Book page, a cover image narrower than
280px or away from 2:3 is matted: it sits in a recessed `canvas-2` well with a hairline border, 14px padding and an inner
shadow, with no outer shadow or rim, and the image inside carries a smaller print shadow. Every other cover, including
the generated artwork, casts a two-layer shadow in every theme and carries a 1px inset rim.

Panels and bars enter with a short slide and fade. The Library panel transition lasts 180ms with the emphasised ease.
Reduced motion removes these transitions, the ingestion sweep, pending sweep, and saved fade, and the Book reader strip's
motion.

**The floating depth rule.** Keep resting content flat via spacing and tone; reserve shadows for chrome and media.

**The single-depth glass rule.** Keep translucent floating chrome single-depth with AA Regular or heavier text, falling back to an opaque surface token under `prefers-reduced-transparency`.

**The purposeful motion rule.** Animate only for state or spatial origin, and honour reduced motion.

## Shapes

The main radius scale is concentric, from 9px controls to an 18px sheet and filter panel. Compact segmented controls
nest a 7px item inside a 10px track. Small badges use 8px corners. Thin borders follow these shapes. Cover artwork clips
to its rounded container; progress follows the cover's bottom edge. The Book page uses 10px corners for the cover,
matted wells, proposals, and inline confirmations, and 14px for the reader strip.

## Components

### Buttons and fields

Buttons have compact labels, a hairline boundary, and a 34px default height. Primary buttons use the accent fill.
Outline buttons rest on the sheet, secondary buttons on a surface, and ghost buttons begin transparent with muted text.
Destructive buttons use the soft error fill and readable error text. Link buttons underline on hover.

Hover moves neutral controls up one surface step and pressed moves one step further. Disabled and pending buttons reduce
opacity. Fields have a control boundary and a transparent resting fill in light, with a surface fill in dark. Invalid
fields pair the error boundary with their field message.

The global focus indicator is a 1.5px accent-text outline with a 5px translucent halo. The table uses a 2px inset cell
indicator, and links or buttons inside a cell show their own focus indicator.

**The cursor rule.** React Aria action roles use the arrow cursor from one base rule. Links keep the hand cursor, and text inputs keep the I-beam.

### Navigation and selection

The current page has a raised fill and an identifying outline. Dark bar selections use the translucent bar-raised fill
and its dedicated boundary. Segmented controls on the sheet use a neutral track, a raised selected fill, and a control
boundary. Removable filter chips keep a quiet outline, a muted category label, and a foreground value.

### Library shelf header

The header pairs the open shelf name with its total. The reading-state bar shows Read, Reading, and Unread in that
order, with widths proportional to those three counts. It uses the muted foreground, accent, and control-border colours.
Each non-zero segment and its matching legend button selects one exact status. The legend includes zero counts and
provides one tab stop per status. Pressed controls have an accent-text outline. Counts use tabular figures.

Needs attention sits to the right on the same row. Compact outline buttons use muted labels and foreground counts. The
order is to review, enrichment failed, no ISBN, and no cover. Zero counts and the child account's to review count stay
hidden. The group is hidden below the 640px breakpoint.

### Table and covers

Rows use hairline rules, a surface hover, and a soft-accent selection. Empty ratings and the ISBN editing affordance
appear on hover or focus. The book title link and hover Open control navigate; clicking or pressing Enter on a row does
not. Enter submits and closes a cell editor. The cell shows progress while saving, then briefly marks a successful save.
On failure, one dismissible notice above the table names the book, field and reason. A stale baseline refreshes the
visit automatically. Reopening a cell begins a new edit with the values on screen.

Title, Subtitle, Authors, ISBN and Pages cells carry a lock toggle and, when the field has pending drafts, an accent
draft link that shows a count above one. A locked cell always shows its toggle, hides its edit affordance and Add
prompt, and does not open an editor; the title link still navigates. An unlocked cell shows the toggle on hover or
focus, and always on a coarse pointer. The toggle's tooltip reads `<Field> locked` or `Lock <field>`. The draft link's
tooltip reads `Review <field> draft` or `Review <n> <field> drafts`, and it opens that field's group on the Book page's
Versions tab.

Covers show their selection checkbox on hover, focus, or selection. Selected artwork gains an accent outline. Reading
progress occupies the bottom edge; status and rating sit below the author. Stored cover images take precedence over the
generated binding artwork.

### Filters, sizing, and batch actions

Filters is a detached card with compact labelled sections. Status and Shelf align their facet counts to the right in
muted, tabular figures. The toolbar gives the open shelf's total or the matching count out of that total. The Cover
width slider shows a pixel value and changes cover width live between 120 and 300px in one-pixel steps. Its default is
180px; the browser stores the value when the interaction ends.

The floating batch bar keeps its selection count, Add to shelf, Set status, Refresh metadata and Clear selection
controls together. Set status uses the existing five statuses and No status in the native menu. Refresh metadata is
available to non-child callers and reports scheduled work. Pending and result text stay in the bar. Set status saves
each book in sequence and reports how many books saved and how many could not be saved. The bar sits above bottom
navigation at narrow widths. Subtitle is hidden by default; an explicit column override, including an empty array,
controls its visibility.

### Book overview

The header gives the title, a muted subtitle up to 58ch, the authors in the foreground at weight 500, and the series as
an accent-text link with an arrow. A finished book draws a 3px accent bar along the cover's bottom edge; when its status
has since changed, "Finished previously" sits below the cover.

The reader strip is floating bar material that stays below the top bar on displays at least 1024px wide and 600px tall.
Reading status is a segmented group of Want to read, Reading, and Finished. Each item carries a 7px dot that turns accent
when selected, and the selected item takes the raised surface and control boundary. On hold and Abandoned sit in an
adjacent menu. Rating is five star toggles: filled stars use accent-text, and hover previews the rating. The Shelves
button opens a popover of shelves and shows the membership count in a soft-accent badge. Read and Download share one
muted explanation line while they are unavailable. Save results appear inside the strip as a pulsing accent dot while
pending, an accent check on success, or an error icon with Retry and Dismiss.

Status, rating and shelf changes show the moment they are made; a failed save puts the previous value back beside its
error. The raised selection slides between status items over 200ms. Stars fill left to right and empty right to left, 35ms
apart; hover previews change at once. A result takes the place of the explanation line, crossfading with it so
the strip keeps its height; its icon scales in, and a success holds for 2.5 seconds before it fades. A changed shelf count slides
into its badge.

Below the strip, recorded reading dates sit in a muted 12px row. The description follows. A description longer than six
lines shows its first six, the last fading out, with a Show more link button below that reveals the rest and becomes
Show less. A description of six lines or fewer has no button. The full text stays in the page, and the button reports
whether it is expanded. Below a hairline rule, the publication imprint (publisher, year, pages, language, and format)
runs as one muted JetBrains Mono line with faint slash separators, then shelf memberships as soft-accent pills with 16px
corners, and tags as outline badges.

More by the same author belongs full width below the Overview's cover and study columns, separate from the other
editions on the Metadata tab. Its detailed design comes with the section itself.

### Book metadata comparison matrix

The Metadata tab carries the count of fields needing a decision in an accent badge. Its header pairs a 36px by 54px cover thumbnail with the book title, a single-line explanation of instant apply and Undo, the `Highlight changes` switch (`false` by default and persisted per account), `Lock all`, and `Unlock all`. Beside the matrix on desktop, the 200px sticky section rail lists each section (`Cover`, `Title and people`, `Description`, `Publication`, `Subjects`, `Identifiers`) with its undecided-proposal badge, plus `File record` and `Other editions`. Below `720px`, this rail collapses into a `Select` control, field labels move onto full-width heading rows above each pair of cells, and sources page one column at a time beside the pinned `Current` column with previous/next icon buttons and `Reject all` tucked inside a `More actions` menu.

Inside the `Metadata comparison` table, the header row sticks at the top while the `Field` (`152px` in JetBrains Mono) and `Current` columns stay pinned horizontally on the canvas ground. Each lockable field carries a `Lock` or `Locked` pill (`accent-soft` fill and `accent-text` when locked; `Cover` and `Series` have no lock toggle). Source columns sit beside `Current` (`Open Library`, `Google Books`, `Hardcover`, then alphabetical), each header showing match basis, confidence percentage, `Use all N`, and `Reject all`. Cells show a subtle checked match when identical, `Use` and `Reject` when different, a `Less precise` pill for matching coarser dates, lock reminders (`Unlock <Field> to use this value`), faint `Rejected` states, and muted `No proposal` gaps. Long descriptions clamp at five lines behind a `Show all` toggle. Authors and Subjects proposals present removable chips so curators can trim entries before applying (`Use N`), and turning on `Highlight changes` marks added spans with `accent-soft` highlights. Every `Use`, `Use all`, `Reject`, `Reject all`, or cell edit reports its outcome and offers a local `Undo` beside it; a refused `Use` or `Use all` changes nothing (`"Nothing was used."`) and displays the error beside the cell or column header, naming chip removal on Subjects validation failures. A field reached from a Library draft link or `Overview` takes a soft-accent row highlight.

Selecting any unlocked `Current` value (`Cover` and `Series` remain read-only) opens its input editor in place with `Save`, `Cancel`, format examples on publication date, and positive-integer validation on pages. While one field editor is open, `Use`, `Use all`, the edited row's lock toggle, `Lock all`, other `Current` triggers, and `Undo` after `Use` or editing stay disabled beside `"Save or cancel <Field> to make other changes"`, while `Reject`, other rows' lock toggles, `Unlock all`, and `Highlight changes` stay interactive. Clearing a populated optional field asks for confirmation inline beside the editor with a `Clear` confirmation panel (`destructive` action button), returning focus to the editor on cancel. A stale revision on save preserves the typed text and validator beside `"This book's metadata was updated while you were editing. Your text is kept."` and a `Reload` button.

The file record below the matrix lists format, size, ingestion, enrichment, and validation states in a two-column definition list with the library-relative managed path in JetBrains Mono across both columns. An ISBN mismatch appears above the list in a soft-error panel. Other editions of the work follow as `canvas-2` link cards that lift to `surface-2` on hover.

## Do's and Don'ts

### Do

- Do keep interface colours on semantic roles so all palettes use the same components.
- Do keep book artwork and its generated-cover texture separate from interface styling.
- Do separate resting groups with spacing, tonal steps, and scale; reserve shadows for floating chrome and media.
- Do keep translucent chrome single-depth above flat content with AA Regular or heavier text, falling back to an opaque surface token under reduced transparency.
- Do scale new display and section headings with `clamp()` (positive `rem` intercept, max at most 2.5 times min) and verify at 200% zoom.
- Do measure reading prose in characters, about 90 a line for Book descriptions, and bound study and form views on ultrawide displays while letting collection grids use the width.
- Do animate only for state changes or spatial origin, keeping feedback local and honouring reduced motion.
- Do confirm a field-level destructive action in an inline panel beside the field, not in a modal dialog.

### Don't

- Don't apply the generated covers' decorative texture or metallic detail to interface controls.
- Don't use the error hue as a general attention accent.
- Don't stack translucent layers on one another or wrap resting sections in nested bordered cards.
