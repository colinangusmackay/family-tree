// Sätteri (Astro's Markdown processor) plugin that fixes up links in Markdown:
//  * `something.md` links (relative to the current file) become the target
//    file's permalink URL, mirroring what jekyll-relative-links used to do.
//  * Root-relative links (`/indexes/by-family-name`) get the site base path
//    (`/family-tree`) prepended.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPermalinkMap } from "./permalinks.mjs";

export function linkRewriter({ base }) {
  const basePath = base.replace(/\/$/, "");

  function rewrite(url, fileURL) {
    if (!url || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("#") || url.startsWith("//")) {
      return url;
    }

    if (url.startsWith("/")) {
      return url.startsWith(`${basePath}/`) ? url : basePath + url;
    }

    const [pathPart, hash] = url.split("#", 2);
    if (!pathPart.endsWith(".md") || !fileURL) return url;

    let decoded = pathPart;
    try { decoded = decodeURIComponent(pathPart); } catch { /* keep as is */ }
    const target = path.resolve(path.dirname(fileURLToPath(fileURL)), decoded);
    const permalink = getPermalinkMap().get(target);
    if (!permalink) {
      console.warn(`[link-rewriter] No permalink for ${url} (in ${fileURLToPath(fileURL)})`);
      return url;
    }
    return basePath + permalink + (hash ? `#${hash}` : "");
  }

  const visit = (node, ctx) => {
    const updated = rewrite(node.url, ctx.fileURL);
    if (updated !== node.url) ctx.setProperty(node, "url", updated);
  };

  return { name: "link-rewriter", link: visit, image: visit, definition: visit };
}
