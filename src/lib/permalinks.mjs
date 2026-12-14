// Builds a map from Markdown source file -> site URL (without the base path).
//
// The GEDCOM generator writes Markdown files that link to each other by file
// name (e.g. `./@123@-john-smith-b1850-d1900.md`) and declare their public URL
// in a `permalink:` front matter field. This map lets the Markdown plugin
// rewrite those file links to the permalink URLs at build time.

import fs from "node:fs";
import path from "node:path";

// npm scripts run from the project folder. (import.meta.url can't be used:
// pages that import this file are bundled into dist/ before they run.)
export const projectRoot = process.cwd();
export const gedcomDir = path.join(projectRoot, "gedcom-info");
export const postsDir = path.join(projectRoot, "src/content/posts");

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.name.endsWith(".md")) files.push(full);
  }
  return files;
}

function readFrontMatterField(file, field) {
  // Only the front matter block is needed; read the start of the file.
  const head = fs.readFileSync(file, "utf8").replace(/^﻿/, "").slice(0, 2000);
  const match = head.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return undefined;
  const line = match[1].split(/\r?\n/).find((l) => l.startsWith(`${field}:`));
  return line?.slice(field.length + 1).trim().replace(/^["']|["']$/g, "");
}

// Post URLs follow Jekyll's default: /:category/:year/:month/:day/:slug
// The date is taken from the file name (YYYY-MM-DD-slug.md).
export function postUrl(fileName, category) {
  const m = path.basename(fileName, ".md").match(/^(\d{4})-(\d{2})-(\d{2})-(.+)$/);
  if (!m) throw new Error(`Post file name must start with a date: ${fileName}`);
  const [, y, mo, d, slug] = m;
  return `/${category}/${y}/${mo}/${d}/${slug}`;
}

let cache;
export function getPermalinkMap() {
  if (cache) return cache;
  cache = new Map();
  if (fs.existsSync(gedcomDir)) {
    for (const file of walk(gedcomDir)) {
      const permalink = readFrontMatterField(file, "permalink");
      if (permalink) cache.set(file, permalink);
    }
  }
  if (fs.existsSync(postsDir)) {
    for (const file of walk(postsDir)) {
      cache.set(file, postUrl(file, readFrontMatterField(file, "category") ?? "articles"));
    }
  }
  return cache;
}
