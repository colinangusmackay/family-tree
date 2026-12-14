// The filters on the /search page. Each one matches a person on its own; the
// page counts how many matched to rank partial matches.
//
// This file is imported by both the page (to render the form) and its script.

import {
  compareText,
  containsWords,
  normalize,
  normalizeSurname,
  overlaps,
  parseDateQuery,
  PROXIMITY_YEARS,
  widen,
  type DateRange,
  type Name,
  type Person,
  type SearchDate,
} from "./engine";

export type SortValue = string | number | undefined;

export interface Match {
  label: string; // e.g. "Born in"
  text: string; // e.g. "Dornoch, Sutherland, Scotland"
  sort: SortValue; // value the results sort on, when sorting by this filter
}

export type Matcher = (person: Person) => Match | undefined;

export interface FilterInput {
  name: string; // query string / form field name
  label: string;
  placeholder?: string;
  /** "proximity" is the "Exact / ±N years" drop-down that goes with a date. */
  kind: "text" | "date" | "proximity";
  /** Inputs with a lineLabel start a second line within the filter, e.g. Place's "When". */
  lineLabel?: string;
}

export interface FilterDef {
  key: string;
  group: "Name" | "Place" | "Birth" | "Marriage" | "Death";
  label: string;
  sortLabel: string; // "Sort by …"
  hint?: string;
  inputs: FilterInput[];
  /** undefined: filter is empty; string: an error message for the user. */
  compile(values: Record<string, string>): Matcher | string | undefined;
  /** What to sort on for people this filter didn't match (or isn't in use). */
  defaultSort(person: Person): SortValue;
}

/** Shown once on the page rather than under every date field. */
export const DATE_FORMATS = "1870, 1870–1880, 1870s, Mar 1870, 2 Jan 1900, before 1900";
const DATE_ERROR = "Couldn't understand that date. Try e.g. 1870, 1870–1880 or 2 Jan 1900.";

export const PROXIMITY_OPTIONS = PROXIMITY_YEARS.map((n) => ({
  value: n ? String(n) : "",
  label: n ? `± ${n} year${n === 1 ? "" : "s"}` : "Exact",
}));

/** The date and "± years" inputs for a date filter whose date field is `name`. */
const dateInputs = (name: string, label: string, lineLabel?: string): FilterInput[] => [
  { name, label, placeholder: "e.g. 1870", kind: "date", lineLabel },
  { name: `${name}Near`, label: `${label}: how close`, kind: "proximity" },
];

/** The range typed into date field `name`, widened by its "± years" setting. */
function dateRange(values: Record<string, string>, name: string): DateRange | string | undefined {
  const q = values[name]?.trim();
  if (!q) return undefined;
  const range = parseDateQuery(q);
  if (!range) return DATE_ERROR;
  const years = Number(values[`${name}Near`]) || 0;
  return PROXIMITY_YEARS.includes(years) ? widen(range, years) : range;
}

// ---------- helpers ----------

/** "(as Mary Sutherland)" when a match came from a name other than their main one. */
const asName = (person: Person, name: Name, part: string) =>
  name === person.names[0] ? "" : name.text === part ? " (other name)" : ` (as ${name.text})`;

/** Sort key for a name written "Given Names Surname". */
const nameTextSortKey = (text: string | undefined) => {
  if (!text) return undefined;
  const parts = text.trim().split(/\s+/);
  return normalize([parts.at(-1), ...parts.slice(0, -1)].join(" "));
};

const placeSort = (place: string | undefined) => (place ? normalize(place) : undefined);

function nameFilter(
  key: string,
  label: string,
  part: (name: Name) => string,
  matches: (value: string, query: string) => boolean,
  placeholder: string,
): FilterDef {
  return {
    key,
    group: "Name",
    label,
    sortLabel: label.toLowerCase(),
    inputs: [{ name: key, label, placeholder, kind: "text" }],
    compile(values) {
      const q = values[key]?.trim();
      if (!q) return undefined;
      return (person) => {
        const name = person.names.find((n) => part(n) && matches(part(n), q));
        return name && { label, text: part(name) + asName(person, name, part(name)), sort: normalize(part(name)) };
      };
    },
    defaultSort: (person) => normalize(part(person.names[0] ?? { text: "", given: [], surname: "" })) || undefined,
  };
}

function dateFilter(
  key: string,
  group: FilterDef["group"],
  label: string,
  matchLabel: string,
  events: (person: Person) => { date?: SearchDate; note?: string }[],
): FilterDef {
  return {
    key,
    group,
    label,
    sortLabel: `${group.toLowerCase()} date`,
    inputs: dateInputs(key, `${group} date`),
    compile(values) {
      const range = dateRange(values, key);
      if (range === undefined || typeof range === "string") return range;
      return (person) => {
        const e = events(person).find((e) => overlaps(e.date, range));
        return e && { label: matchLabel, text: e.date!.text + (e.note ?? ""), sort: e.date!.sort };
      };
    },
    defaultSort: (person) => {
      const sorts = events(person).flatMap((e) => (e.date ? [e.date.sort] : []));
      return sorts.length ? Math.min(...sorts) : undefined;
    },
  };
}

function placeFilter(
  key: string,
  group: FilterDef["group"],
  label: string,
  matchLabel: string,
  events: (person: Person) => { place?: string; note?: string }[],
): FilterDef {
  return {
    key,
    group,
    label,
    sortLabel: `${group.toLowerCase()} place`,
    inputs: [{ name: key, label: `${group} place`, placeholder: "e.g. Dornoch", kind: "text" }],
    compile(values) {
      const q = values[key]?.trim();
      if (!q) return undefined;
      return (person) => {
        const e = events(person).find((e) => e.place && containsWords(e.place, q));
        return e && { label: matchLabel, text: e.place! + (e.note ?? ""), sort: placeSort(e.place) };
      };
    },
    defaultSort: (person) => placeSort(events(person).find((e) => e.place)?.place),
  };
}

const birth = (p: Person) => (p.birth ? [p.birth] : []);
const death = (p: Person) => (p.death ? [p.death] : []);
const spouseNote = (names: string[]) => (names[0] ? ` (to ${names[0]})` : "");
const marriages = (p: Person) => p.marriages.map((m) => ({ ...m, note: spouseNote(m.spouseNames) }));

// ---------- "Place" (any event, with an optional year range) ----------

interface PlacedEvent {
  verb: string;
  place?: string;
  dates: SearchDate[];
}

function placedEvents(p: Person): PlacedEvent[] {
  const events: PlacedEvent[] = [];
  const add = (verb: string, place: string | undefined, dates: (SearchDate | undefined)[]) =>
    events.push({ verb, place, dates: dates.filter((d): d is SearchDate => !!d) });
  if (p.birth) add("Born in", p.birth.place, [p.birth.date]);
  for (const r of p.residences) add("Lived in", r.place, r.dates);
  for (const m of p.marriages) add("Married in", m.place, [m.date]);
  if (p.death) add("Died in", p.death.place, [p.death.date]);
  return events;
}

const placeAnywhere: FilterDef = {
  key: "place",
  group: "Place",
  label: "Place",
  sortLabel: "place",
  hint: "Where they were born, lived, married or died. Add a date to narrow it to a period.",
  inputs: [
    { name: "place", label: "Place", placeholder: "e.g. Sutherland", kind: "text" },
    ...dateInputs("placeDate", "When", "When"),
  ],
  compile(values) {
    const q = values.place?.trim() ?? "";
    const range = dateRange(values, "placeDate");
    if (typeof range === "string") return range;
    if (!q && !range) return undefined;

    return (person) => {
      const found = placedEvents(person)
        .filter((e) => e.place && (!q || containsWords(e.place, q)))
        .map((e) => ({ ...e, dates: range ? e.dates.filter((d) => overlaps(d, range)) : e.dates }))
        .filter((e) => !range || e.dates.length);
      if (!found.length) return undefined;
      const describe = (e: PlacedEvent) =>
        `${e.verb} ${e.place}${e.dates.length ? ` (${e.dates.map((d) => d.text).join(", ")})` : ""}`;
      const more = found.length > 2 ? `; and ${found.length - 2} more` : "";
      return {
        label: "Place",
        text: found.slice(0, 2).map(describe).join("; ") + more,
        sort: placeSort(found[0].place),
      };
    };
  },
  defaultSort: (person) => placeSort(placedEvents(person).find((e) => e.place)?.place),
};

// ---------- the list ----------

export const FILTERS: FilterDef[] = [
  nameFilter("first", "First name", (n) => n.given[0] ?? "", (v, q) => normalize(v).startsWith(normalize(q)), "e.g. William"),
  nameFilter(
    "middle",
    "Middle names",
    (n) => n.given.slice(1).join(" "),
    (v, q) => {
      const have = normalize(v).split(" ");
      return normalize(q).split(" ").every((w) => have.some((h) => h.startsWith(w)));
    },
    "e.g. John",
  ),
  nameFilter("surname", "Surname", (n) => n.surname, (v, q) => normalizeSurname(v).startsWith(normalizeSurname(q)), "e.g. Mackay"),
  placeAnywhere,
  dateFilter("birthDate", "Birth", "Date", "Born", birth),
  placeFilter("birthPlace", "Birth", "Place", "Born in", birth),
  dateFilter("marriageDate", "Marriage", "Date", "Married", marriages),
  placeFilter("marriagePlace", "Marriage", "Place", "Married in", marriages),
  {
    key: "spouse",
    group: "Marriage",
    label: "Spouse",
    sortLabel: "spouse's name",
    hint: "Any part of their name, e.g. “donald” finds MacDonald.",
    inputs: [{ name: "spouse", label: "Spouse's name", placeholder: "e.g. Helen", kind: "text" }],
    compile(values) {
      const q = values.spouse?.trim();
      if (!q) return undefined;
      return (person) => {
        for (const m of person.marriages) {
          const name = m.spouseNames.find((n) => containsWords(n, q));
          if (name) {
            const when = m.date ? ` (married ${m.date.text})` : "";
            return { label: "Spouse", text: name + when, sort: nameTextSortKey(name) };
          }
        }
        return undefined;
      };
    },
    defaultSort: (person) => nameTextSortKey(person.marriages.find((m) => m.spouseNames[0])?.spouseNames[0]),
  },
  dateFilter("deathDate", "Death", "Date", "Died", death),
  placeFilter("deathPlace", "Death", "Place", "Died in", death),
];

export const FILTER_GROUPS = ["Name", "Place", "Birth", "Marriage", "Death"] as const;

export type SortDirection = "asc" | "desc";

/** Missing values always go last, whichever the direction. */
export function compareSortValues(a: SortValue, b: SortValue, direction: SortDirection): number {
  if (a === undefined || a === "") return b === undefined || b === "" ? 0 : 1;
  if (b === undefined || b === "") return -1;
  const order = typeof a === "number" && typeof b === "number" ? a - b : compareText(String(a), String(b));
  return direction === "asc" ? order : -order;
}
