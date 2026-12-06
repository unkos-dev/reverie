---
type: REQ
profile-version: 1
id: "REV-REQ-0052"
title: "Metadata writeback preserves committed changes"
governed-by:
  - "REV-ADR-0020"
---

# Metadata writeback preserves committed changes

## Statement

When automated apply, accept, revert, or manual edit changes canonical metadata, the system MUST durably schedule
writeback for the edited edition in the same database transaction, so both commit or neither does. After that edition's
outstanding writeback work completes successfully, its EPUB MUST reflect the latest committed values of every
outstanding supported metadata field, including permitted clears, without removing metadata required by EPUB 3.3.
Registry edits under `identifiers.*` MUST NOT schedule writeback; `isbn_10` and `isbn_13` remain eligible.

## Rationale

A committed catalogue edit needs durable work that can update the file after the request ends or the process restarts.
Scheduling outside the catalogue transaction could lose that work or publish work for an edit that rolled back. An
outstanding supported field is one whose latest committed value or permitted clear has not yet been successfully
reflected in the edition's EPUB. A failed attempt does not make that change complete.

The edited edition is the manifestation named by the operation, including for a work-scoped field. Supported EPUB
metadata fields are title, subtitle, description, language, publisher, publication date, ISBN-10 and ISBN-13, as
described in the [writeback pipeline](../design/0017-writeback-pipeline.md#runtime-behaviour). An absent catalogue value
does not by itself request removal of metadata already in the file. An explicit permitted clear does. Contributor
changes also schedule writeback because the managed file path depends on the primary author, even though this pipeline
does not write contributors into the OPF. Registry identifiers are catalogue-only metadata; the two bibliographic ISBN
fields are separate from that registry.

[EPUB 3.3, W3C Recommendation of 13 January 2026, section 5.5.1](https://www.w3.org/TR/2026/REC-epub-33-20260113/#sec-pkg-metadata)
states that the package metadata "MUST contain" title, identifier, language and last-modified metadata; other metadata
is OPTIONAL. [Section 5.5.2](https://www.w3.org/TR/2026/REC-epub-33-20260113/#sec-metadata-values) states that Dublin
Core and `meta` elements "MUST have non-empty values" after leading and trailing ASCII whitespace is stripped. For
subtitle, description and publisher, a supplied empty or ASCII-whitespace-only string expresses a permitted clear, not
an empty XML element. Clearing optional bibliographic metadata conforms to the standard and needs no exception. The
[catalogue-admission requirement](0102-canonical-title-and-language-admission-preserves-epub-requirements.md) governs
title and language clear refusal and language-tag syntax before canonical promotion. Missing required metadata in an
input file remains a conformance defect to repair, rather than a reason to make that metadata optional.

The [transactional outbox pattern](https://microservices.io/patterns/data/transactional-outbox.html), in its Solution
section, describes storing outgoing work in the transaction that updates the business data. This is informative
architectural guidance, not a protocol standard. Atomic scheduling and preserving unfinished changes are Reverie's
application of that guidance. The requirement specifies no job count or queue representation. File publication remains
subject to [REV-REQ-0054](0054-a-writeback-leaves-the-file-rewritten-and-validating-no-worse-or-untouched.md).

## Acceptance criteria

1. Committing an automated apply, accept, revert, or manual edit commits durable writeback work for the manifestation
   named by that operation, including when it changes a work-scoped field or writeback is already waiting or running.
2. Rejecting or rolling back the catalogue change leaves canonical metadata and scheduled writeback work unchanged.
   Failure to schedule writeback prevents the canonical change from committing.
3. With no further edits, successful completion of an edition's outstanding writeback work leaves its EPUB reflecting
   the latest committed values of all outstanding supported fields. Several edits to one field publish its latest value.
4. Failed or exhausted attempts retain their field and failure diagnosis and do not count as successful publication.
   Interrupting a publication-date writeback with an ISBN change waiting still permits both changes to reach the EPUB
   after restart.
5. Successful writeback applies explicit permitted clears to the targeted optional metadata. Empty or
   ASCII-whitespace-only subtitle, description and publisher values count as permitted clears and remove that metadata
   rather than producing an empty element. An unrelated change does not overwrite other file metadata with catalogue
   values for fields that did not change. An absent catalogue date or ISBN alone does not clear the file's value.
   Clearing one ISBN format preserves the other format and the package identifier.
6. Successful writeback retains required package metadata.
7. Setting or clearing an `identifiers.*` registry entry schedules no writeback. Setting or clearing `isbn_10` or
   `isbn_13` schedules writeback under the same atomicity and completeness conditions as other canonical metadata.
8. A refused rewrite leaves the source EPUB byte-for-byte unchanged under REV-REQ-0054 and does not count as successful
   publication of its outstanding changes.
