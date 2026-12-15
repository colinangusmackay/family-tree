// The /search page: reads the filters, matches people, and lists the results.
// The filters and sort order are kept in the address bar so a search can be
// bookmarked or shared.

import { comparePeople, lifespan, loadPeople, primaryName, type Person } from "./engine";
import { FILTERS, compareSortValues, type Match, type Matcher, type SortDirection } from "./filters";

const form = document.querySelector<HTMLFormElement>("#search-form")!;
const summary = document.querySelector<HTMLElement>(".results-summary")!;
const list = document.querySelector<HTMLOListElement>(".result-list")!;
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

const inputNames = FILTERS.flatMap((f) => f.inputs.map((i) => i.name));
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;

// ---------- sorting state ----------

let sort: { key: string; direction: SortDirection } | undefined;

const NEXT: Record<string, "asc" | "desc" | "none"> = { none: "asc", asc: "desc", desc: "none" };

function renderSortButtons() {
  for (const button of form.querySelectorAll<HTMLButtonElement>(".sort-button")) {
    const state = sort && sort.key === button.dataset.sort ? sort.direction : "none";
    const what = button.dataset.sortLabel;
    button.dataset.state = state;
    button.setAttribute("aria-pressed", String(state !== "none"));
    const label =
      state === "none"
        ? `Sort by ${what}`
        : state === "asc"
          ? `Sorted by ${what}, ascending. Select for descending`
          : `Sorted by ${what}, descending. Select to stop sorting by it`;
    button.setAttribute("aria-label", label);
    button.title = label;
  }
}

// ---------- address bar ----------

function readUrl() {
  const params = new URLSearchParams(location.search);
  for (const name of inputNames) field(name).value = params.get(name) ?? "";
  const [key, direction] = (params.get("sort") ?? "").split(":");
  sort = FILTERS.some((f) => f.key === key) ? { key, direction: direction === "desc" ? "desc" : "asc" } : undefined;
}

function writeUrl() {
  const params = new URLSearchParams();
  for (const name of inputNames) {
    const value = field(name).value.trim();
    if (value) params.set(name, value);
  }
  if (sort) params.set("sort", `${sort.key}:${sort.direction}`);
  const query = params.toString();
  history.replaceState(null, "", query ? `?${query}` : location.pathname);
}

// ---------- searching ----------

interface Result {
  person: Person;
  matches: (Match | undefined)[];
  score: number;
}

function compileFilters() {
  const values = Object.fromEntries(inputNames.map((n) => [n, field(n).value]));
  const active: { key: string; index: number; match: Matcher }[] = [];
  FILTERS.forEach((f, index) => {
    const row = form.querySelector<HTMLElement>(`[data-filter="${f.key}"]`)!;
    const error = row.querySelector<HTMLElement>(".filter-error")!;
    // The "± years" drop-downs only qualify a date, so don't count on their own.
    const hasValue = f.inputs.some((i) => i.kind !== "proximity" && field(i.name).value.trim());
    row.querySelector<HTMLButtonElement>(".clear-button")!.disabled = !hasValue;
    row.classList.toggle("is-active", hasValue);

    const compiled = f.compile(values);
    const message = typeof compiled === "string" ? compiled : "";
    error.textContent = message;
    error.hidden = !message;
    for (const i of f.inputs) if (i.kind !== "proximity") field(i.name).toggleAttribute("aria-invalid", !!message);
    if (typeof compiled === "function") active.push({ key: f.key, index, match: compiled });
  });
  return active;
}

function search(people: Person[]) {
  const active = compileFilters();
  renderSortButtons();
  list.replaceChildren();

  if (!active.length) {
    summary.textContent = "Fill in one or more of the fields above to search.";
    return;
  }

  const all: Result[] = people.map((person) => {
    const matches = FILTERS.map(() => undefined as Match | undefined);
    for (const f of active) matches[f.index] = f.match(person);
    return { person, matches, score: matches.filter(Boolean).length };
  });

  const full = all.filter((r) => r.score === active.length);
  const partial = !full.length;
  const results = partial ? all.filter((r) => r.score > 0) : full;

  const sortIndex = sort ? FILTERS.findIndex((f) => f.key === sort!.key) : -1;
  const sortValue = (r: Result) =>
    r.matches[sortIndex] ? r.matches[sortIndex]!.sort : FILTERS[sortIndex].defaultSort(r.person);
  results.sort(
    (a, b) =>
      (partial ? b.score - a.score : 0) ||
      (sortIndex >= 0 ? compareSortValues(sortValue(a), sortValue(b), sort!.direction) : 0) ||
      comparePeople(a.person, b.person),
  );

  const criteria = active.length === 1 ? "your search" : `all ${active.length} of your search fields`;
  if (!results.length) {
    summary.textContent = "Nobody matches any of your search fields.";
  } else if (!partial) {
    summary.textContent = `${results.length} ${results.length === 1 ? "person matches" : "people match"} ${criteria}.`;
  } else {
    summary.textContent = `Nobody matches ${criteria}. Showing ${results.length} partial ${
      results.length === 1 ? "match" : "matches"
    }, most relevant first.`;
  }

  list.append(...results.map((r) => renderResult(r, partial ? active.length : 0)));
}

function renderResult({ person, matches, score }: Result, outOf: number): HTMLLIElement {
  const li = document.createElement("li");
  li.className = "result";

  const head = document.createElement("div");
  head.className = "result-head";
  const link = document.createElement("a");
  link.href = base + person.url;
  link.textContent = primaryName(person);
  head.append(link);
  const life = lifespan(person);
  if (life) {
    const span = document.createElement("span");
    span.className = "result-life";
    span.textContent = life;
    head.append(span);
  }
  if (outOf) {
    const badge = document.createElement("span");
    badge.className = "result-score";
    badge.textContent = `${score} of ${outOf} matched`;
    head.append(badge);
  }
  li.append(head);

  const found = matches.filter((m): m is Match => !!m);
  if (found.length) {
    const ul = document.createElement("ul");
    ul.className = "result-matches";
    ul.setAttribute("aria-label", "Matched");
    for (const m of found) {
      const item = document.createElement("li");
      const label = document.createElement("span");
      label.className = "match-label";
      label.textContent = m.label;
      item.append(label, ` ${m.text}`);
      ul.append(item);
    }
    li.append(ul);
  }
  return li;
}

// ---------- wiring ----------

async function main() {
  readUrl();
  renderSortButtons();
  compileFilters();

  let people: Person[];
  summary.textContent = "Loading…";
  try {
    people = await loadPeople();
  } catch (e) {
    summary.textContent = (e as Error).message;
    return;
  }

  const run = () => {
    writeUrl();
    search(people);
  };
  let timer: number | undefined;
  const runSoon = () => {
    clearTimeout(timer);
    timer = window.setTimeout(run, 250);
  };

  form.addEventListener("input", runSoon);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(timer);
    run();
  });
  form.addEventListener("reset", () => {
    sort = undefined;
    // The browser clears the fields after this event.
    setTimeout(run);
  });
  form.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button[data-sort], button[data-clear]");
    if (!button) return;
    if (button.dataset.clear) {
      const filter = FILTERS.find((f) => f.key === button.dataset.clear)!;
      for (const i of filter.inputs) field(i.name).value = "";
      field(filter.inputs[0].name).focus();
    } else {
      const key = button.dataset.sort!;
      const next = NEXT[sort?.key === key ? sort.direction : "none"];
      sort = next === "none" ? undefined : { key, direction: next };
    }
    clearTimeout(timer);
    run();
  });

  // Coming back with the Back button can show the page from the browser's
  // cache, and some browsers (Safari) empty autocomplete="off" fields when
  // they do. The address bar still has the search, so put it back.
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      readUrl();
      search(people);
    }
  });

  search(people);
}

main();
