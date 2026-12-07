---
type: REQ
profile-version: 1
id: "REV-REQ-0103"
title: "A source value is never shown as the same as the current value when it is not"
---

# A source value is never shown as the same as the current value when it is not

## Statement

WHEN the server compares an enrichment source's metadata value against the book's current value for the same field, it
MUST report them as the same if and only if they match under that field's exact comparison rules, MUST report a coarser
publication date that agrees with the current date as less precise, and MUST report every other difference or absent
current value as different.

## Rationale

Curators rely on the comparison status to decide which proposals match what the catalogue already holds and which
require a decision or carry a less precise date. Normalising away case, punctuation, list order, or markup, or treating
a coarser date as identical, hides real differences and can cause a curator to skip a needed correction or overlook
provider HTML markup.

## Acceptance criteria

- Unicode NFC normalisation, collapsing internal whitespace runs to a single space, and trimming leading and trailing
  whitespace are the only text transformations applied before comparing strings.
- Markup tags are not stripped during comparison.
- Letter case, punctuation, and ordered-list element order count for text fields and ordered lists such as authors.
- Publication dates compare at calendar precision as `YYYY`, `YYYY-MM`, or `YYYY-MM-DD`, and ignore time of day. A
  coarser publication date whose present calendar components agree with the book's current publication date compares as
  less precise, matching calendar components compare as the same, and any other date difference, including a more
  precise source date or a disagreeing calendar component, compares as different.
- ISBN-10 and ISBN-13 values compare as normalised 13-digit ISBN-13 digits with a `978` or `979` prefix.
- Page counts compare as integers.
- Language tags are placed in RFC 5646 conventional case before an exact comparison.
- A source value containing HTML markup compares as different against a plain-text current value.
- When the book has no current value for a field, any source value compares as different.
- Source `subjects` values compare with the book's current `tags` as sets of terms, ignoring case, after applying the
  text normalisation rules.
