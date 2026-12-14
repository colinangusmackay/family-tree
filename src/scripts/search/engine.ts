// Matching and sorting for the header quick search and the /search page.
// The data comes from /search-data.json (src/lib/search-data.mjs).

export interface SearchDate {
  text: string; // short display form, e.g. "9 Feb 1861", "c. 1870"
  lo?: number; // earliest possible date, as yyyymmdd; missing = open-ended
  hi?: number; // latest possible date, as yyyymmdd; missing = open-ended
  sort: number;
}
export interface Name {
  text: string;
  given: string[];
  surname: string;
}
export interface LifeEvent {
  date?: SearchDate;
  place?: string;
}
export interface Marriage extends LifeEvent {
  spouseNames: string[];
}
export interface Residence {
  place?: string;
  dates: SearchDate[];
}
export interface Person {
  id: string;
  url: string;
  names: Name[];
  birth?: LifeEvent;
  death?: LifeEvent;
  marriages: Marriage[];
  residences: Residence[];
}

// ---------- Loading ----------

let dataPromise: Promise<Person[]> | undefined;

export function loadPeople(): Promise<Person[]> {
  dataPromise ??= fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/search-data.json`).then((r) => {
    if (!r.ok) throw new Error(`Couldn't load the search data (${r.status})`);
    return r.json();
  });
  return dataPromise;
}

// ---------- Text ----------

// Letters that don't decompose into a base letter plus an accent.
const SPECIAL_LETTERS: Record<string, string> = { ø: "o", æ: "ae", œ: "oe", ß: "ss", þ: "th", ð: "d", đ: "d", ł: "l" };

/**
 * Lower case, accents removed, apostrophes dropped and other punctuation
 * turned into spaces: "St. Mary's" -> "st marys". This follows how the
 * generator builds placeParts in search-index.json.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[øæœßþðđł]/g, (c) => SPECIAL_LETTERS[c])
    .replace(/['\u2018\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Like normalize, but "Mc" and "Mac" are treated as the same surname prefix. */
export function normalizeSurname(text: string): string {
  return normalize(text).replace(/^mc/, "mac");
}

export const words = (text: string): string[] => normalize(text).split(" ").filter(Boolean);

/** Each query word is the start of one of the candidate's words. */
export function wordsStartWith(candidate: string, query: string): boolean {
  const have = words(candidate);
  return words(query).every((q) => have.some((w) => w.startsWith(q)));
}

/** Each query word appears somewhere in the candidate. */
export function containsWords(candidate: string, query: string): boolean {
  const have = normalize(candidate);
  return words(query).every((q) => have.includes(q));
}

export const compareText = (a: string, b: string) => a.localeCompare(b, "en-GB", { sensitivity: "base" });

// ---------- Dates typed by the user ----------

const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ordinal = (y: number, m = 1, d = 1) => y * 10000 + m * 100 + d;

export interface DateRange {
  lo: number;
  hi: number;
}

function monthNumber(word: string): number | undefined {
  const i = MONTH_NAMES.indexOf(word.slice(0, 3));
  return i >= 0 && (word.length === 3 || MONTH_NAMES[i] === word.slice(0, 3)) ? i + 1 : undefined;
}

/** One date: "1870", "Mar 1870", "2 Jan 1900", "January 2nd 1900", "7/Dec/1921", "2/1/1900", "1900-01-02". */
function parsePoint(text: string): DateRange | undefined {
  const t = text.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/\bof\b/g, " ");
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d{4})s$/))) {
    const y = +m[1];
    return { lo: ordinal(y), hi: ordinal(y + 9, 12, 31) };
  }
  if ((m = t.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/))) return fromParts(+m[1], +m[2], m[3] ? +m[3] : undefined);
  if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return fromParts(+m[3], +m[2], +m[1]); // UK: day/month/year
  const parts = t.split(/[\s/,.-]+/).filter(Boolean);
  let year: number | undefined, month: number | undefined, day: number | undefined;
  for (const part of parts) {
    if (/^\d{4}$/.test(part) && year === undefined) year = +part;
    else if (/^\d{1,2}$/.test(part) && day === undefined) day = +part;
    else if (monthNumber(part) && month === undefined) month = monthNumber(part);
    else return undefined;
  }
  if (year === undefined || (day !== undefined && month === undefined)) return undefined;
  return fromParts(year, month, day);
}

function fromParts(year: number, month?: number, day?: number): DateRange | undefined {
  if (month !== undefined && (month < 1 || month > 12)) return undefined;
  if (day !== undefined && (day < 1 || day > 31)) return undefined;
  if (month === undefined) return { lo: ordinal(year), hi: ordinal(year, 12, 31) };
  if (day === undefined) return { lo: ordinal(year, month), hi: ordinal(year, month, 31) };
  return { lo: ordinal(year, month, day), hi: ordinal(year, month, day) };
}

/**
 * A date or range typed into a date filter. Besides single dates (see
 * parsePoint): "1870-1880", "1870 to 1880", "1870s", "c. 1870"/"about 1870"
 * (± 2 years), "before 1900", "after 1900". Returns undefined if not understood.
 */
export function parseDateQuery(text: string): DateRange | undefined {
  let t = text.trim().toLowerCase();
  if (!t) return undefined;
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(?:before|bef\.?|<)\s*(.+)$/))) {
    const p = parsePoint(m[1]);
    return p && { lo: -Infinity, hi: p.hi };
  }
  if ((m = t.match(/^(?:after|aft\.?|>)\s*(.+)$/))) {
    const p = parsePoint(m[1]);
    return p && { lo: p.lo, hi: Infinity };
  }
  if ((m = t.match(/^(?:about|abt\.?|circa|ca?\.?)\s*(\d{4})$/))) {
    const y = +m[1];
    return { lo: ordinal(y - 2), hi: ordinal(y + 2, 12, 31) };
  }
  t = t.replace(/^between\s+/, "");
  m = t.match(/^(.+?)\s*(?:–|—|\bto\b|\band\b|-(?=\s*\d{4}\s*$)|\s-\s)\s*(.+)$/);
  if (m && !/^\d{4}-\d{1,2}(-\d{1,2})?$/.test(t)) {
    const a = parsePoint(m[1]);
    const b = parsePoint(m[2]);
    return a && b ? { lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi) } : undefined;
  }
  return parsePoint(t);
}

export const overlaps = (date: SearchDate | undefined, range: DateRange) =>
  !!date && (date.lo ?? -Infinity) <= range.hi && (date.hi ?? Infinity) >= range.lo;

/** The "±N years" options next to each date field. */
export const PROXIMITY_YEARS = [0, 1, 2, 3, 5, 10];

/** Widen a range by a number of years at each end (yyyymmdd ± N0000). */
export const widen = (range: DateRange, years: number): DateRange => ({
  lo: range.lo - years * 10000,
  hi: range.hi + years * 10000,
});

// ---------- Display helpers ----------

export const primaryName = (p: Person) => p.names[0]?.text ?? "(no name)";

export function lifespan(p: Person): string {
  const b = p.birth?.date?.text;
  const d = p.death?.date?.text;
  if (b && d) return `${b} – ${d}`;
  if (b) return `born ${b}`;
  if (d) return `died ${d}`;
  return "";
}

/** "John Robert Smith" sorts as "smith john robert". */
export function nameSortKey(n: Name | undefined): string {
  return n ? normalize(`${n.surname} ${n.given.join(" ")}`) : "";
}

/** Default order: surname, given names, then birth date. */
export function comparePeople(a: Person, b: Person): number {
  return (
    compareText(nameSortKey(a.names[0]), nameSortKey(b.names[0])) ||
    (a.birth?.date?.sort ?? 99999999) - (b.birth?.date?.sort ?? 99999999)
  );
}

// ---------- Quick search (header) ----------

export interface QuickResult {
  person: Person;
  matchedName: Name;
}

/** Every word typed must start a word in one of the person's names. */
export function quickSearch(people: Person[], query: string, limit = 8): QuickResult[] {
  const q = words(query);
  if (!q.length) return [];
  const results: { result: QuickResult; rank: number }[] = [];
  for (const person of people) {
    for (const name of person.names) {
      const parts = [...name.given.map(normalize), normalizeSurname(name.surname), normalize(name.surname)];
      if (q.every((w) => parts.some((part) => part.startsWith(w) || part.startsWith(w.replace(/^mc/, "mac"))))) {
        // Exact whole-word matches rank above prefix matches.
        const exact = q.filter((w) => parts.includes(w)).length;
        results.push({ result: { person, matchedName: name }, rank: exact });
        break;
      }
    }
  }
  return results
    .sort((a, b) => b.rank - a.rank || comparePeople(a.result.person, b.result.person))
    .slice(0, limit)
    .map((r) => r.result);
}
