// Builds the data behind the header quick search and the /search page from
// the generator's gedcom-info/search-index.json, served as /search-data.json
// (see src/pages/search-data.json.ts).
//
// search-index.json doesn't say which part of a name is the surname, so:
//  * a person's main name takes its surname from index-by-family-name.md,
//    where names under "## ???" have no known surname;
//  * any other name (e.g. a married name) is taken to end in the surname, and
//    a single word on its own is a surname ("Falloon").

import fs from "node:fs";
import path from "node:path";
import { gedcomDir, getPermalinkMap } from "./permalinks.mjs";

const readText = (file) => fs.readFileSync(path.join(gedcomDir, file), "utf8").replace(/^﻿/, "");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Built-in leeway for approximate dates, in years, as suggested by the
// generator's spec (docs/search-index-json.md in Stravaig-Projects/Gedcom).
// The search page's "±N years" control widens the user's query on top of this.
const LEEWAY = { about: 2, calculated: 1, estimated: 5 };

// Dates are compared as yyyymmdd numbers. An open end (e.g. "before 1855" has
// no earliest date) is left out of the data and treated as unbounded.
const ordinal = (year, month = 1, day = 1) => year * 10000 + month * 100 + day;
const lowOf = (p) => ordinal(p.year, p.month ?? 1, p.day ?? 1);
const highOf = (p) => ordinal(p.year, p.month ?? 12, p.day ?? DAYS_IN_MONTH[(p.month ?? 12) - 1]);

function shortPoint(p) {
  if (!p?.year) return "";
  return [p.day, p.month && MONTHS[p.month - 1], p.year].filter(Boolean).join(" ");
}

/** { text, lo?, hi?, sort } for a generator date, or undefined if it has no usable year. */
export function convertDate(date) {
  if (!date) return undefined;
  const { type, start, end } = date;
  const from = start?.year ? start : undefined;
  const to = end?.year ? end : undefined;
  if (!from && !to) return undefined;

  const a = shortPoint(from);
  const b = shortPoint(to);
  const point = a || b;
  let lo = from && lowOf(from);
  let hi = to && highOf(to);
  let text;
  switch (type) {
    case "about":
    case "calculated":
    case "estimated":
      text = `${{ about: "c.", calculated: "calc.", estimated: "est." }[type]} ${point}`;
      lo = ordinal((from ?? to).year - LEEWAY[type]);
      hi = ordinal((to ?? from).year + LEEWAY[type], 12, 31);
      break;
    case "before":
      text = `before ${b}`;
      break;
    case "after":
      text = `after ${a}`;
      break;
    case "from":
      text = `from ${a}`;
      break;
    case "to":
      text = `to ${b}`;
      break;
    case "between":
      text = `between ${a} and ${b}`;
      break;
    default: // date, interpreted, fromTo, unknown
      if (!from) text = `before ${b}`;
      else if (!to) text = `after ${a}`;
      else text = a === b ? a : `${a}–${b}`;
  }
  const result = { text, sort: (from ? lowOf(from) : lowOf(to)) };
  if (lo !== undefined) result.lo = lo;
  if (hi !== undefined) result.hi = hi;
  return result;
}

/** person id -> { name, surname | null } for each person's main name. */
function mainNames() {
  const result = new Map();
  let surname = null;
  for (const line of readText("index-by-family-name.md").split(/\r?\n/)) {
    const heading = line.match(/^## (.+)$/);
    if (heading) {
      surname = heading[1].trim();
      continue;
    }
    const entry = line.match(/^- \*\*\[(.*?)\]\(people\/@(\w+)@/);
    if (entry) result.set(`i${entry[2]}`, { name: entry[1], surname: surname === "???" ? null : surname });
  }
  return result;
}

function splitName(text, main) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (main && main.name === text && main.surname === null) return { text, given: words, surname: "" };
  if (words.length === 1) return { text, given: [], surname: words[0] };
  return { text, given: words.slice(0, -1), surname: words.at(-1) };
}

const place = (p) => p?.fullPlace || undefined;
const event = (e) => (e && (e.date || e.place) ? { date: convertDate(e.date), place: place(e.place) } : undefined);

export function buildSearchData() {
  const people = JSON.parse(readText("search-index.json"));
  const main = mainNames();
  const permalinks = new Set(getPermalinkMap().values());

  const byId = new Map(people.map((p) => [p.id, p]));
  // The generator doesn't always list the main name first.
  const namesOf = (id) => {
    const names = byId.get(id)?.wholeNames ?? [];
    const first = main.get(id)?.name;
    return names.includes(first) ? [first, ...names.filter((n) => n !== first)] : names;
  };

  return people
    .filter((p) => permalinks.has(`/people/${p.id}`))
    .map((p) => {
      const person = {
        id: p.id,
        url: `/people/${p.id}`,
        names: namesOf(p.id).map((n) => splitName(n, main.get(p.id))),
        birth: event(p.birth),
        death: event(p.death),
        marriages: (p.marriages ?? []).map((m) => ({
          // Spouses who aren't in the index (e.g. living people) stay nameless.
          spouseNames: namesOf(m.spouse),
          date: convertDate(m.date),
          place: place(m.place),
        })),
        residences: (p.residences ?? []).map((r) => ({
          place: place(r.place),
          dates: (r.dates ?? []).map(convertDate).filter(Boolean),
        })),
      };
      closeOpenEnds(person);
      return person;
    });
}

/**
 * An open-ended date ("before 1925", "after 1900") can't reach outside the
 * person's life, so stop it at their earliest birth and latest death date.
 * Otherwise "lived in Embo before 1925" would match 1871 for someone born in 1906.
 */
function closeOpenEnds(person) {
  const born = person.birth?.date?.lo;
  const died = person.death?.date?.hi;
  const close = (date, { lo = true, hi = true } = {}) => {
    if (!date) return;
    if (lo && date.lo === undefined && born !== undefined && (date.hi === undefined || born <= date.hi)) date.lo = born;
    if (hi && date.hi === undefined && died !== undefined && (date.lo === undefined || died >= date.lo)) date.hi = died;
  };
  close(person.birth?.date, { lo: false });
  close(person.death?.date, { hi: false });
  for (const m of person.marriages) close(m.date);
  for (const r of person.residences) for (const d of r.dates) close(d);
}
