# Colin Mackay's Family Tree

Source for <https://colinangusmackay.github.io/family-tree/>, built with [Astro](https://astro.build/).

## Running locally

Requires Node.js 24 (see `.nvmrc`).

```sh
npm install
npm run dev      # http://localhost:4321/family-tree/
npm run build    # outputs to dist/
npm run preview  # serve the built dist/ folder
npm run clean    # delete build output and caches (needed after editing the Markdown plugins in src/lib/)
```

## Where things live

| Path | What |
| --- | --- |
| `gedcom-info/` | Output of the [Stravaig Gedcom](https://github.com/Stravaig-Projects/Gedcom) generator. Each `.md` file is rendered at the URL in its `permalink:` front matter; links between `.md` files are rewritten to those URLs at build time. The JSON and media files are copied to `public/gedcom-info/` by `scripts/sync-gedcom-assets.mjs` on every `dev`/`build`. |
| `src/content/posts/` | Blog posts, named `YYYY-MM-DD-slug.md` with `title`, `date`, `category` and `tags` front matter. Published at `/:category/:year/:month/:day/:slug`. |
| `src/pages/` | Hand-written pages (home, blog list, sources, search, 404) and the `[...slug].astro` route that renders the generated pages and posts. |
| `src/lib/search-data.mjs`, `src/scripts/search/` | Search. At build time `gedcom-info/search-index.json` is turned into `/search-data.json` (surnames come from `index-by-family-name.md`); the header quick search and the `/search` page load it in the browser. The search page's fields are defined in `src/scripts/search/filters.ts`. |
| `src/layouts/`, `src/components/` | Page chrome: header, footer, person charts. |
| `src/styles/global.css` | The theme. Colours are CSS variables at the top, with a dark-mode set below. |
| `public/assets/` | Static files served as-is (D3 and chart scripts, images). |

Deployment runs from `.github/workflows/gh-pages.yml` on every push to `main`.
