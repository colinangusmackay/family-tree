// Served as /search-data.json: the data behind the header quick search and the
// search page. Built from gedcom-info/search-index.json.
import { buildSearchData } from "../lib/search-data.mjs";

export function GET() {
  return new Response(JSON.stringify(buildSearchData()), {
    headers: { "Content-Type": "application/json" },
  });
}
