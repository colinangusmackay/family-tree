// Sätteri (Astro's Markdown processor) HTML plugin for the tables in the
// generated pages:
//  * wraps every table in <div class="table-scroll"> so wide tables scroll
//    sideways on small screens while the table itself fills the page width;
//  * for the generator's own tables, marks the column that should take up the
//    spare width with a `grow-N` class on the table; see global.css.

// The generator's tables, keyed by their full header row, and the column that
// should take up the spare width. Other tables (e.g. ones typed into notes)
// are only wrapped.
const GROW_COLUMN = new Map([
  ["Date|Item|Description|Sources|Notes", "Description"], // Timeline
  ["Date|Residence|Sources & Notes", "Residence"],         // Known Residences
  ["Date|Occupation|Sources & Notes", "Occupation"],       // Known Occupations
  ["Footnote|Source", "Source"],                           // Additional Sources
]);

const isElement = (node, tagName) => node?.type === "element" && node.tagName === tagName;

function headerCells(table) {
  const thead = table.children.find((c) => isElement(c, "thead"));
  const row = thead?.children.find((c) => isElement(c, "tr"));
  return row ? row.children.filter((c) => isElement(c, "th")) : [];
}

export const tableLayout = {
  name: "table-layout",
  element: {
    filter: ["table"],
    visit(table, ctx) {
      const headers = headerCells(table).map((th) => ctx.textContent(th).trim());
      const index = headers.indexOf(GROW_COLUMN.get(headers.join("|")));
      if (index >= 0) {
        const existing = table.properties?.className ?? [];
        ctx.setProperty(table, "className", [...existing, "has-grow", `grow-${index + 1}`]);
      }
      ctx.wrapNode(table, {
        type: "element",
        tagName: "div",
        properties: { className: ["table-scroll"] },
        children: [],
      });
    },
  },
};
