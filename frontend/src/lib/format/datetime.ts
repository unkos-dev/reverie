type Instant = Date | string;

function toDate(value: Instant): Date {
  return typeof value === "string" ? new Date(value) : value;
}

/** Date and time in the viewer's locale and time zone, with the locale's own clock. */
export function formatDateTime(value: Instant): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
    toDate(value),
  );
}

/** Time of day in the viewer's locale and time zone, with the locale's own clock. */
export function formatTime(value: Instant): string {
  return new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(toDate(value));
}

/** The time of day followed by how long ago it was, such as "6:42 pm (4 minutes ago)". */
export function formatTimeWithAge(value: Instant, now: Date): string {
  const then = toDate(value);
  const minutes = Math.max(0, Math.round((now.getTime() - then.getTime()) / 60_000));
  return `${formatTime(then)} (${ageText(minutes)})`;
}

const PUBLICATION_DATE_RE =
  /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|([+-])(\d{2}):(\d{2})))?)?)?$/;

const publicationMonthFormat = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const publicationDayFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

type ParsedPublicationDate =
  | { precision: "year"; yearText: string; calendar: string }
  | { precision: "month"; year: number; month: number; calendar: string }
  | { precision: "day"; year: number; month: number; day: number; calendar: string };

function parsePublicationDate(value: string): ParsedPublicationDate | null {
  const trimmed = value.trim();
  const match = PUBLICATION_DATE_RE.exec(trimmed);
  if (match === null) return null;

  const parts: readonly (string | undefined)[] = match;
  const yearText = match[1];
  const year = Number(yearText);
  if (year < 1 || year > 9999) return null;

  const monthText = parts[2];
  const dayText = parts[3];
  const hourText = parts[4];
  const minuteText = parts[5];
  const secondText = parts[6];
  const offsetHourText = parts[8];
  const offsetMinuteText = parts[9];

  if (hourText !== undefined && minuteText !== undefined) {
    const hour = Number(hourText);
    const minute = Number(minuteText);
    const second = secondText === undefined ? 0 : Number(secondText);
    if (hour > 23 || minute > 59 || second > 59) return null;
    if (offsetHourText !== undefined && offsetMinuteText !== undefined) {
      const offsetHour = Number(offsetHourText);
      const offsetMinute = Number(offsetMinuteText);
      if (offsetHour > 23 || offsetMinute > 59) return null;
    }
  }

  if (monthText === undefined) {
    return { precision: "year", yearText, calendar: yearText };
  }

  const month = Number(monthText);
  if (month < 1 || month > 12) return null;

  if (dayText === undefined) {
    return {
      precision: "month",
      year,
      month,
      calendar: `${yearText}-${monthText}`,
    };
  }

  const day = Number(dayText);
  if (day < 1 || day > 31) return null;
  const check = new Date(0);
  check.setUTCFullYear(year, month - 1, day);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    precision: "day",
    year,
    month,
    day,
    calendar: `${yearText}-${monthText}-${dayText}`,
  };
}

/**
 * Extract the literal calendar prefix (`YYYY`, `YYYY-MM`, or `YYYY-MM-DD`) from a stored
 * publication date without time-zone conversion.
 *
 * Returns the original string unchanged when it is not a valid calendar date, keeping years
 * 1 to 99 literal so the editor edits the same calendar date the server compares.
 */
export function publicationCalendarDate(value: string): string {
  return parsePublicationDate(value)?.calendar ?? value;
}

/**
 * Format a partial or full ISO publication date in the viewer's locale at its supplied
 * calendar precision without time-zone conversion.
 *
 * Returns the original string unchanged when it is not a valid calendar date, keeping years
 * 1 to 99 literal and formatting months and days in UTC so the screen matches stored dates.
 */
export function formatPublicationDate(value: string): string {
  const parsed = parsePublicationDate(value);
  if (parsed === null) return value;
  if (parsed.precision === "year") return parsed.yearText;
  const date = new Date(0);
  if (parsed.precision === "month") {
    date.setUTCFullYear(parsed.year, parsed.month - 1, 1);
    return publicationMonthFormat.format(date);
  }
  date.setUTCFullYear(parsed.year, parsed.month - 1, parsed.day);
  return publicationDayFormat.format(date);
}

function ageText(minutes: number): string {
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "always" });
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.round(minutes / 60), "hour");
  return relative.format(-Math.round(minutes / 1440), "day");
}
