//! Server-side comparison between canonical metadata and source proposals.

use serde_json::Value;
use std::collections::HashSet;
use unicode_normalization::UnicodeNormalization;

/// Outcome of comparing a source proposal against the book's current canonical value.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Comparison {
    /// The source value equals the current value under the field's comparison rules.
    Same,
    /// The source value differs from the current value, or no current value exists.
    Different,
    /// A source publication date agrees with the current date at a coarser precision.
    LessPrecise,
}

/// Compare a source proposal value against the book's current canonical value for `field`.
#[must_use]
pub fn compare(field: &str, current: Option<&Value>, source: &Value) -> Comparison {
    let Some(current) = current.filter(|value| !value.is_null()) else {
        return Comparison::Different;
    };
    if source.is_null() {
        return Comparison::Different;
    }

    let canonical = super::editing::canonical_field(field);
    match canonical {
        "pub_date" => compare_pub_date(current, source),
        "isbn_10" | "isbn_13" => compare_isbn(current, source),
        "pages" => compare_pages(current, source),
        "language" => compare_language(current, source),
        "tags" => compare_unordered_case_insensitive_list(current, source),
        "genres" | "moods" => compare_ordered_string_list(current, source),
        "contributors.other" => compare_other_contributors(current, source),
        f if f.starts_with("contributors.") => compare_ordered_string_list(current, source),
        "series" => compare_series(current, source),
        _ => compare_text(current, source),
    }
}

fn normalise_text(value: &str) -> String {
    value
        .nfc()
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn compare_text(current: &Value, source: &Value) -> Comparison {
    match (current.as_str(), source.as_str()) {
        (Some(cur), Some(src)) if normalise_text(cur) == normalise_text(src) => Comparison::Same,
        _ => Comparison::Different,
    }
}

fn calendar_date_part(normalised: &str) -> &str {
    match normalised.len() {
        4 | 7 | 10 => normalised,
        _ => normalised.get(..10).unwrap_or(normalised),
    }
}

fn compare_pub_date(current: &Value, source: &Value) -> Comparison {
    let (Some(cur_raw), Some(src_raw)) = (current.as_str(), source.as_str()) else {
        return Comparison::Different;
    };
    let Ok(Some(cur)) = super::publication_date::normalise(cur_raw) else {
        return Comparison::Different;
    };
    let Ok(Some(src)) = super::publication_date::normalise(src_raw) else {
        return Comparison::Different;
    };
    let cur_cal = calendar_date_part(&cur);
    let src_cal = calendar_date_part(&src);
    if cur_cal == src_cal {
        return Comparison::Same;
    }
    if src_cal.len() < cur_cal.len() && cur_cal.starts_with(src_cal) {
        return Comparison::LessPrecise;
    }
    Comparison::Different
}

fn normalise_isbn_13(raw: &str) -> Option<String> {
    let value = match raw.trim().parse::<isbn::Isbn>() {
        Ok(isbn::Isbn::_10(value)) => isbn::Isbn13::from(value),
        Ok(isbn::Isbn::_13(value)) => value,
        Err(_) => return None,
    };
    let compact = value.to_string();
    (compact.starts_with("978") || compact.starts_with("979")).then_some(compact)
}

fn compare_isbn(current: &Value, source: &Value) -> Comparison {
    match (
        current.as_str().and_then(normalise_isbn_13),
        source.as_str().and_then(normalise_isbn_13),
    ) {
        (Some(cur), Some(src)) if cur == src => Comparison::Same,
        _ => Comparison::Different,
    }
}

fn compare_pages(current: &Value, source: &Value) -> Comparison {
    match (current.as_i64(), source.as_i64()) {
        (Some(cur), Some(src)) if cur == src => Comparison::Same,
        _ => Comparison::Different,
    }
}

fn compare_language(current: &Value, source: &Value) -> Comparison {
    match (
        current.as_str().and_then(super::normalise_language),
        source.as_str().and_then(super::normalise_language),
    ) {
        (Some(cur), Some(src)) if cur == src => Comparison::Same,
        _ => Comparison::Different,
    }
}

fn string_list(value: &Value) -> Option<Vec<&str>> {
    value
        .as_array()?
        .iter()
        .map(Value::as_str)
        .collect::<Option<Vec<_>>>()
}

fn compare_unordered_case_insensitive_list(current: &Value, source: &Value) -> Comparison {
    let (Some(cur_items), Some(src_items)) = (string_list(current), string_list(source)) else {
        return Comparison::Different;
    };
    if cur_items.is_empty() {
        return Comparison::Different;
    }
    let cur_set: HashSet<String> = cur_items
        .into_iter()
        .map(|term| normalise_text(term).to_lowercase())
        .collect();
    let src_set: HashSet<String> = src_items
        .into_iter()
        .map(|term| normalise_text(term).to_lowercase())
        .collect();
    if cur_set == src_set {
        Comparison::Same
    } else {
        Comparison::Different
    }
}

fn compare_ordered_string_list(current: &Value, source: &Value) -> Comparison {
    let (Some(cur_items), Some(src_items)) = (string_list(current), string_list(source)) else {
        return Comparison::Different;
    };
    if cur_items.is_empty() || cur_items.len() != src_items.len() {
        return Comparison::Different;
    }
    if cur_items
        .into_iter()
        .zip(src_items)
        .all(|(cur, src)| normalise_text(cur) == normalise_text(src))
    {
        Comparison::Same
    } else {
        Comparison::Different
    }
}

fn parse_other_contributor(value: &Value) -> Option<(String, Option<String>)> {
    let obj = value.as_object()?;
    let name = obj.get("name")?.as_str()?;
    let code = match obj.get("code") {
        None | Some(Value::Null) => None,
        Some(code) => Some(normalise_text(code.as_str()?)),
    };
    Some((normalise_text(name), code))
}

fn compare_other_contributors(current: &Value, source: &Value) -> Comparison {
    let (Some(cur_arr), Some(src_arr)) = (current.as_array(), source.as_array()) else {
        return Comparison::Different;
    };
    if cur_arr.is_empty() || cur_arr.len() != src_arr.len() {
        return Comparison::Different;
    }
    let (Some(cur), Some(src)) = (
        cur_arr
            .iter()
            .map(parse_other_contributor)
            .collect::<Option<Vec<_>>>(),
        src_arr
            .iter()
            .map(parse_other_contributor)
            .collect::<Option<Vec<_>>>(),
    ) else {
        return Comparison::Different;
    };
    if cur == src {
        Comparison::Same
    } else {
        Comparison::Different
    }
}

fn parse_series(value: &Value) -> Option<(String, Option<f64>)> {
    let obj = value.as_object()?;
    let name = normalise_text(obj.get("name")?.as_str()?);
    let position = match obj.get("position") {
        None | Some(Value::Null) => None,
        Some(pos) => Some(pos.as_f64()?),
    };
    Some((name, position))
}

fn compare_series(current: &Value, source: &Value) -> Comparison {
    match (parse_series(current), parse_series(source)) {
        (Some(cur), Some(src)) if cur == src => Comparison::Same,
        _ => Comparison::Different,
    }
}

#[cfg(test)]
mod tests {
    use super::{Comparison, compare};
    use serde_json::json;

    fn assert_cases(
        cases: &[(
            &str,
            Option<serde_json::Value>,
            serde_json::Value,
            Comparison,
        )],
    ) {
        for (field, current, source, expected) in cases {
            assert_eq!(
                compare(field, current.as_ref(), source),
                *expected,
                "field={field} current={current:?} source={source}"
            );
        }
    }

    fn assert_text_and_list_rules() {
        // REV-REQ-0103 criteria 1, 2, 3 and 8.
        assert_cases(&[
            (
                "title",
                Some(json!("Beyoncé:  A Novel")),
                json!("  Beyonce\u{0301}: A   Novel \n"),
                Comparison::Same,
            ),
            (
                "title",
                Some(json!("Dune")),
                json!("dune"),
                Comparison::Different,
            ),
            (
                "title",
                Some(json!("Dune.")),
                json!("Dune"),
                Comparison::Different,
            ),
            (
                "contributors.author",
                Some(json!(["Alice", "Bob"])),
                json!(["Bob", "Alice"]),
                Comparison::Different,
            ),
            (
                "contributors.author",
                Some(json!(["Ursula K. Le Guin"])),
                json!(["Ursula   K.  Le Guin"]),
                Comparison::Same,
            ),
            (
                "description",
                Some(json!("A lone human ambassador.")),
                json!("<p>A lone human ambassador.</p>"),
                Comparison::Different,
            ),
            (
                "description",
                Some(json!("<p>Same markup</p>")),
                json!("<p>Same markup</p>"),
                Comparison::Same,
            ),
        ]);
    }

    fn assert_typed_field_rules() {
        // REV-REQ-0103 criteria 4, 5, 6 and 7.
        assert_cases(&[
            (
                "pub_date",
                Some(json!("1969-03-01")),
                json!("1969"),
                Comparison::LessPrecise,
            ),
            (
                "pub_date",
                Some(json!("1969-03-01")),
                json!("1969-03"),
                Comparison::LessPrecise,
            ),
            (
                "pub_date",
                Some(json!("1969-03-01")),
                json!(" 1969-03-01 "),
                Comparison::Same,
            ),
            (
                "pub_date",
                Some(json!("1969-03")),
                json!("1969-03-01"),
                Comparison::Different,
            ),
            (
                "pub_date",
                Some(json!("1969-03-01")),
                json!("1970"),
                Comparison::Different,
            ),
            (
                "pub_date",
                Some(json!("2024-01-15T12:30:59Z")),
                json!("2024-01-15"),
                Comparison::Same,
            ),
            (
                "pub_date",
                Some(json!("2024-01-15T12:30:59Z")),
                json!("2024-01-15T12:30Z"),
                Comparison::Same,
            ),
            (
                "pub_date",
                Some(json!("2024-01-15T12:30:59Z")),
                json!("2024-01"),
                Comparison::LessPrecise,
            ),
            (
                "pub_date",
                Some(json!("2024-01")),
                json!("2024-01-15T12:30Z"),
                Comparison::Different,
            ),
            (
                "isbn_13",
                Some(json!("978-0-441-47812-5")),
                json!("9780441478125"),
                Comparison::Same,
            ),
            (
                "isbn_10",
                Some(json!("0441478123")),
                json!("0-441-47812-3"),
                Comparison::Same,
            ),
            (
                "isbn_13",
                Some(json!("978-0-441-47812-5")),
                json!("0-441-47812-3"),
                Comparison::Same,
            ),
            ("pages", Some(json!(304)), json!(304), Comparison::Same),
            (
                "pages",
                Some(json!(304)),
                json!("304"),
                Comparison::Different,
            ),
            ("pages", Some(json!(304)), json!(286), Comparison::Different),
            (
                "language",
                Some(json!("en-AU")),
                json!("en-au"),
                Comparison::Same,
            ),
            ("language", Some(json!("en")), json!("EN"), Comparison::Same),
            (
                "language",
                Some(json!("en-AU")),
                json!("en-GB"),
                Comparison::Different,
            ),
        ]);
    }

    fn assert_absent_and_subject_rules() {
        // REV-REQ-0103 criteria 9 and 10.
        assert_cases(&[
            ("subtitle", None, json!("A Novel"), Comparison::Different),
            (
                "subtitle",
                Some(json!(null)),
                json!("A Novel"),
                Comparison::Different,
            ),
            (
                "subjects",
                Some(json!([])),
                json!([]),
                Comparison::Different,
            ),
            (
                "subjects",
                Some(json!(["Gender", "Science fiction"])),
                json!(["science   fiction", "GENDER"]),
                Comparison::Same,
            ),
            (
                "subjects",
                Some(json!(["Gender", "Science fiction"])),
                json!(["Science fiction", "Gender", "Hugo"]),
                Comparison::Different,
            ),
        ]);
    }

    #[test]
    fn comparison_reports_same_only_for_equal_values() {
        assert_text_and_list_rules();
        assert_typed_field_rules();
        assert_absent_and_subject_rules();
    }
}
