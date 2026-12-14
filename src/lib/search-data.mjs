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

// How far an approximate or open-ended date is allowed to stretch, in years.
const ABOUT_YEARS = 2;
const OPEN_ENDED_YEARS = 20;

// Dates are compared as yyyymmdd numbers.
const ordinal = (year, month = 1, day = 1) => year * 10000 + month * 100 + day;
const lowOf = (p) => ordinal(p.year, p.month ?? 1, p.day ?? 1);
const highOf = (p) => ordinal(p.year, p.month ?? 12, p.day ?? DAYS_IN_MONTH[(p.month ?? 12) - 1]);

function shortPoint(p) {
  if (!p?.year) return "";
  return [p.day, p.month && MONTHS[p.month - 1], p.year].filter(Boolean).join(" ");
}

/** { text, lo, hi, sort } for a generator date, or undefined if it has no usable year. */
export function convertDate(date) {
  if (!date) return undefined;
  const { type, start, end } = date;
  const first = start?.year ? start : end;
  const last = end?.year ? end : start;
  if (!first?.year) return undefined;

  let text = shortPoint(first);
  let lo = lowOf(first);
  let hi = highOf(last);
  switch (type) {
    case "about":
    case "calculated":
      text = `${type === "about" ? "c." : "calc."} ${text}`;
      lo = ordinal(first.year - ABOUT_YEARS);
      hi = ordinal(last.year + ABOUT_YEARS, 12, 31);
      break;
    case "before":
      text = `before ${shortPoint(last)}`;
      lo = ordinal(last.year - OPEN_ENDED_YEARS);
      break;
    case "after":
      hi = ordinal(first.year + OPEN_ENDED_YEARS, 12, 31);
      text = `after ${text}`;
      break;
    case "between":
      text = `${shortPoint(first)} or ${shortPoint(last)}`;
      break;
    default:
      if (shortPoint(last) !== text) text = `${text}–${shortPoint(last)}`;
  }
  return { text, lo, hi, sort: lowOf(first) };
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
    .map((p) => ({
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
    }));
}
