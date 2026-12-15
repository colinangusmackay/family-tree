// Header quick search: find a person by name as you type.
// Arrow keys move through the suggestions, Enter opens one, Escape closes.
// The last suggestion is always a link to the full search page.

import { lifespan, loadPeople, primaryName, quickSearch, type Person } from "./engine";

const input = document.querySelector<HTMLInputElement>("#quick-search-input");
const listbox = document.querySelector<HTMLUListElement>("#quick-search-list");
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

if (input && listbox) {
  let people: Person[] | undefined;
  let loadError = "";
  let active = -1;

  const options = () => [...listbox.querySelectorAll<HTMLLIElement>("[role=option]")];

  function setActive(index: number) {
    const all = options();
    active = all.length ? (index + all.length) % all.length : -1;
    all.forEach((o, i) => o.setAttribute("aria-selected", String(i === active)));
    if (active >= 0) {
      input!.setAttribute("aria-activedescendant", all[active].id);
      all[active].scrollIntoView({ block: "nearest" });
    } else input!.removeAttribute("aria-activedescendant");
  }

  function open(show: boolean) {
    listbox!.hidden = !show;
    input!.setAttribute("aria-expanded", String(show));
    if (!show) setActive(-1);
  }

  function option(id: string, href: string, build: (a: HTMLAnchorElement) => void): HTMLLIElement {
    const li = document.createElement("li");
    li.id = id;
    li.setAttribute("role", "option");
    const a = document.createElement("a");
    a.href = href;
    a.tabIndex = -1;
    build(a);
    li.append(a);
    return li;
  }

  function render() {
    const query = input!.value.trim();
    const items: HTMLLIElement[] = [];

    if (query && !people) {
      const note = document.createElement("li");
      note.className = "quick-search-note";
      note.textContent = loadError || "Loading…";
      items.push(note);
    } else if (query && people) {
      const results = quickSearch(people, query);
      results.forEach(({ person, matchedName }, i) => {
        items.push(
          option(`quick-search-${i}`, base + person.url, (a) => {
            const name = document.createElement("span");
            name.className = "qs-name";
            name.textContent = primaryName(person);
            a.append(name);
            const extra = [
              matchedName !== person.names[0] ? `as ${matchedName.text}` : "",
              lifespan(person),
            ].filter(Boolean);
            if (extra.length) {
              const small = document.createElement("span");
              small.className = "qs-detail";
              small.textContent = extra.join(" · ");
              a.append(small);
            }
          }),
        );
      });
      if (!results.length) {
        const note = document.createElement("li");
        note.className = "quick-search-note";
        note.textContent = "No names match.";
        items.push(note);
      }
    }

    items.push(
      option("quick-search-advanced", `${base}/search`, (a) => {
        a.className = "qs-advanced";
        a.textContent = "Advanced search (dates and places) →";
      }),
    );
    listbox!.replaceChildren(...items);
    open(true);
    // Highlight the first person so Enter goes straight to them.
    setActive(query && people && options().length > 1 ? 0 : -1);
  }

  async function ensureLoaded() {
    if (people || loadError) return;
    try {
      people = await loadPeople();
    } catch (e) {
      loadError = (e as Error).message;
    }
    if (document.activeElement === input) render();
  }

  input.addEventListener("focus", () => {
    ensureLoaded();
    render();
  });
  input.addEventListener("input", render);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (listbox.hidden) render();
      else setActive(active + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter") {
      const target = options()[active]?.querySelector("a");
      if (target) {
        e.preventDefault();
        location.href = target.href;
      }
    } else if (e.key === "Escape") {
      if (!listbox.hidden) {
        e.preventDefault();
        open(false);
      } else input.value = "";
    }
  });
  // Close when focus or a click goes elsewhere (mousedown keeps focus while choosing).
  listbox.addEventListener("mousedown", (e) => e.preventDefault());
  input.addEventListener("blur", () => open(false));
}
