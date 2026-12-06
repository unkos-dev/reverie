---
version: 1
slug: "src-pages-book-bookpage-tsx"
primary_target: "src/pages/book/BookPage.tsx"
related_targets: ["src/pages/book/VersionsTab.tsx","src/pages/book/MetadataMatrix.tsx","src/pages/book/CurrentValueEditor.tsx"]
---

# Book page

Scope: the Book route inside the app shell, with its Overview and Metadata comparison matrix tabs. Mode: Read
on Overview, Operate on Metadata.

Audience and job: a household member opens a book to read about it and record their own reading; the curator turns to
Metadata to lock fields, review proposed values and correct the record. Members often browse on a phone; curation is
desktop-first.

Constraints: personal reading changes apply in one gesture with feedback in place; catalogue curation and inline cell editing live in the Metadata comparison matrix, where an open cell editor holds other metadata-revision-raising writes until saved or cancelled, keeps typed input across stale refusals, and confirms clears beside the cell. A child account sees only
Overview with status and rating: no tabs, Shelves control or metadata editing. Covers are never cropped or enlarged past
their natural width. WCAG 2.2 AA in Dark, Light and Monochrome.

## Direction contract

THESIS: A calm book study where the cover, the title and the description lead, and personal reading controls sit in one
floating strip beside them. It refuses form-labelled catalogue rows, nested bordered cards and blurred-cover washes.

OWN-WORLD: The Library's world unchanged. Flat editorial content on the sheet; the reader strip is single-depth bar
material holding a recessed status track with a raised selection. Metadata is a ruled ledger with field names in
JetBrains Mono.

STORY: A reader sees the book, reads its description and sets status, rating or shelves without leaving it. A curator
switches to Metadata, or arrives from a Library draft link, to compare sources, lock fields, edit values inline, apply proposals, or undo changes.

FIRST VIEWPORT: At 1920 by 1080: the Library link with Overview and Metadata tabs above a bounded study; the cover beside
a fluid display title, subtitle, authors and series link; the reader strip with status, rating, Shelves, Read and
Download; then the description.

SIGNATURE: The floating reader strip, which stays in view while the description scrolls and reports saves inside
itself.

FORM: Settled in conversation and a browser prototype after one dealt hand and a reroll; not a position on the dealt
list. seed:0fbd5c0d83f4e2fb

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and
every shipping raster carrying its provenance

## Unresolved

- Read and Download stay disabled, with a shared explanation, until reading in the browser and downloads exist.
