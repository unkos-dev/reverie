---
type: REQ
profile-version: 1
id: "REV-REQ-0102"
title: "Canonical title and language admission preserves EPUB requirements"
---

# Canonical title and language admission preserves EPUB requirements

## Statement

When populating or changing canonical title or language metadata, Reverie MUST refuse explicit clears of either field
and MUST treat a supplied title as an explicit clear if it is empty after stripping leading and trailing ASCII
whitespace. Reverie MUST admit a supplied language value on syntax grounds if and only if it is a well-formed BCP 47
language tag under RFC 5646, and MUST store each admitted language tag in RFC 5646 conventional case while keeping the
raw observation unchanged in the metadata journal. A malformed language value MUST NOT become canonical metadata. A
refused manual edit, acceptance or reversion MUST leave canonical metadata and journal entries unchanged.

## Rationale

A catalogue change needs a value the EPUB can represent. Rejecting malformed language at admission prevents an edit from
committing successfully only to fail repeatedly when the file is written.

[EPUB 3.3, W3C Recommendation of 13 January 2026, section 5.5.1](https://www.w3.org/TR/2026/REC-epub-33-20260113/#sec-pkg-metadata)
states that package metadata "MUST contain" title, identifier, language and last-modified metadata.
[Section 5.5.2](https://www.w3.org/TR/2026/REC-epub-33-20260113/#sec-metadata-values) states that Dublin Core and `meta`
elements "MUST have non-empty values" after leading and trailing ASCII whitespace is stripped. ASCII whitespace is
U+0009, U+000A, U+000C, U+000D and U+0020. A blank title would leave a required element without a conforming value.
[Section 5.5.3.1.3](https://www.w3.org/TR/2026/REC-epub-33-20260113/#sec-opf-dclanguage) states that each language value
"MUST be a well-formed language tag" under BCP 47. Reverie applies these file constraints at catalogue admission. That
admission boundary and refusal of title and language clears are project policy; EPUB does not prescribe a catalogue
schema.

[RFC 5646, September 2009, sections 2.1 and 2.2.9](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.2.9)
distinguishes well-formed syntax from registry validity. Syntax validation does not prove that a tag is registered or
that it describes the publication's actual language. The seven-letter value `English` is syntactically well-formed;
`en_US` is not. This obligation adds no registry-membership restriction.

The boundary is promotion to canonical metadata. Raw observations may remain in the metadata journal or staging area
without becoming canonical. An absent observation is neither a supplied language value nor an explicit clear. Missing
language in an input file remains a conformance defect; admission does not invent a replacement language. Rollback of
scheduled writeback work is governed by
[REV-REQ-0052](0052-metadata-writeback-preserves-committed-changes.md#acceptance-criteria).

## Acceptance criteria

1. A supplied well-formed language tag passes syntax validation, including `en`, `en-AU`, `zh-Hant-TW`, `und`,
   `x-private`, grandfathered `i-klingon` and `English`. Case differences do not make a tag malformed. Other eligibility
   rules still apply.
2. A malformed supplied value, including an empty string, `en_US`, `en US` or surrounding whitespace, does not become
   canonical language metadata. A non-string value is not converted to text and accepted as a language tag.
3. An explicit title or language clear is refused. An empty title or one containing only ASCII whitespace counts as a
   clear, including an empty string or spaces, tabs, line feeds, form feeds and carriage returns. A refused manual edit,
   acceptance or reversion, whether for a clear or malformed language, leaves canonical values and journal entries
   unchanged.
4. Title clear refusal and language syntax validation apply before canonical promotion during initial ingestion,
   automated enrichment, manual editing, acceptance and reversion. A refused provider or file value may remain recorded
   as evidence but cannot become canonical metadata.
5. Admitted language tags are stored in canonical `works.language` in RFC 5646 conventional case (for example `en-au`
   stored as `en-AU`) while `metadata_versions.new_value` retains the raw value across initial ingestion, automated
   enrichment, manual editing, acceptance and reversion.
