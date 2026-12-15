// @ts-check
import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import { linkRewriter } from "./src/lib/link-rewriter.mjs";
import { tableLayout } from "./src/lib/table-layout.mjs";

const base = "/family-tree";

export default defineConfig({
  site: "https://colinangusmackay.github.io",
  base,
  // Emit people/i123.html rather than people/i123/index.html so URLs stay
  // exactly as they were under Jekyll (GitHub Pages serves them without .html).
  build: { format: "file" },
  trailingSlash: "never",
  markdown: {
    processor: satteri({
      mdastPlugins: [linkRewriter({ base })],
      hastPlugins: [tableLayout],
    }),
  },
});
