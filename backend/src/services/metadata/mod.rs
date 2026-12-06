//! Metadata extraction, validation, and storage for ingested `EPUB` files.
//!
//! Orchestrates the pipeline from raw `OPF` fields through sanitisation,
//! `ISBN` normalisation, inversion detection, and journal-row persistence.
//! Extraction and validation are deterministic. `draft` writes to a caller-supplied
//! SQLx connection; `editing` owns the write transactions shared by HTTP and GraphQL.

/// Write extracted metadata fields as `metadata_versions` journal rows.
pub mod draft;
/// Typed per-(scheme, level) parsing of external identifier values.
pub mod external_id;
/// Transform raw `OPF` data into [`crate::services::metadata::extractor::ExtractedMetadata`].
pub mod extractor;
/// Heuristic title-author inversion detection.
pub mod inversion;
/// `HTML`-to-plaintext sanitisation pipeline for untrusted metadata text.
pub mod sanitiser;

/// Precision-preserving validation of bibliographic publication dates.
pub mod publication_date;

pub(crate) mod comparison;
pub(crate) mod editing;

pub(crate) fn is_ascii_blank(value: &str) -> bool {
    value
        .bytes()
        .all(|byte| matches!(byte, b'\t' | b'\n' | b'\x0c' | b'\r' | b' '))
}

pub(crate) fn is_well_formed_language(value: &str) -> bool {
    oxilangtag::LanguageTag::parse(value).is_ok()
}

pub(crate) fn normalise_language(value: &str) -> Option<String> {
    oxilangtag::LanguageTag::parse_and_normalize(value)
        .ok()
        .map(oxilangtag::LanguageTag::into_inner)
}

pub(crate) fn validate_required_text(
    field: &str,
    value: &serde_json::Value,
) -> Result<(), &'static str> {
    match field {
        "title" if value.as_str().is_none_or(is_ascii_blank) => Err("title must be non-empty text"),
        "language" if !value.as_str().is_some_and(is_well_formed_language) => {
            Err("language must be a well-formed BCP 47 tag")
        }
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::validate_required_text;
    use serde_json::json;

    #[test]
    fn required_text_admission() {
        // REV-REQ-0102 criteria 1, 2 and 3.
        for language in [
            "en",
            "en-AU",
            "zh-Hant-TW",
            "und",
            "x-private",
            "i-klingon",
            "English",
            "EN-au",
        ] {
            assert!(
                validate_required_text("language", &json!(language)).is_ok(),
                "{language}"
            );
        }
        for value in [
            json!(""),
            json!("en_US"),
            json!("en US"),
            json!(" en"),
            json!("en "),
            json!("x--"),
            json!("x-a-"),
            json!("x-123456789"),
            json!(false),
            json!(123),
            json!(null),
        ] {
            assert!(
                validate_required_text("language", &value).is_err(),
                "{value}"
            );
        }
        for title in ["", " ", "\t", "\n", "\u{000c}", "\r", " \t\n\u{000c}\r "] {
            assert!(
                validate_required_text("title", &json!(title)).is_err(),
                "{title:?}"
            );
        }
        for title in ["A title", " \tA title\r\n", "\u{00a0}"] {
            assert!(validate_required_text("title", &json!(title)).is_ok());
        }
    }
}
