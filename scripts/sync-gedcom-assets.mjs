// Copies the generator's non-Markdown output (JSON data for charts, search and
// "on this day", plus media) into public/ so it is served at
// /family-tree/gedcom-info/... exactly as before. The Markdown files are
// rendered by Astro instead. public/gedcom-info is git-ignored.

import fs from "node:fs";
import path from "node:path";
import { gedcomDir, projectRoot } from "../src/lib/permalinks.mjs";

const dest = path.join(projectRoot, "public", "gedcom-info");

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(gedcomDir, dest, {
  recursive: true,
  filter: (src) => fs.statSync(src).isDirectory() || !src.endsWith(".md"),
});

let count = 0;
(function countFiles(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) countFiles(path.join(dir, e.name));
    else count++;
  }
})(dest);
console.log(`Copied ${count} GEDCOM asset files to public/gedcom-info`);
