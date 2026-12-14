function loadJson(filename, callback) {
  var xobj = new XMLHttpRequest();
  xobj.overrideMimeType("application/json");
  xobj.open('GET', filename, true);
  xobj.onreadystatechange = function () {
    if (xobj.readyState == 4 && xobj.status == "200") {
      var actualJson = JSON.parse(xobj.responseText);
      callback(actualJson);
    }
  };
  xobj.send(null);
}

function autoBox() {
  document.body.appendChild(this);
  const { x, y, width, height } = this.getBBox();
  document.body.removeChild(this);
  return [x, y, width, height];
}

function wrap(nodes, width) {
  nodes.each(function () {
    var text = d3.select(this),
      words = text.text().split(/\s+/).reverse(),
      word,
      line = [],
      lineNumber = 0,
      lineHeight = 1.1, // ems
      y = text.attr("y"),
      dy = 1;
    tspan = text.text(null).append("tspan").attr("x", width / 2).attr("y", y).attr("dy", dy + "em");
    while (word = words.pop()) {
      line.push(word);
      tspan.text(line.join(" "));
      const computedLength = tspan.node().getComputedTextLength();
      if (computedLength > width) {
        line.pop();
        tspan.text(line.join(" "));
        line = [word];
        if (tspan.text() != "")
          tspan = text.append("tspan").attr("x", width / 2).attr("y", y).attr("dy", ++lineNumber * lineHeight + dy + "em").text(word);
      }
    }
  });
}

function drawHierarchyChart(options) {
  const dataFile = options.dataFile;
  const peopleDir = options.peopleDir;

  const zebraStripe = "#FFE", zebraStripeAlt = "#EFE";
  const maleColour = "#77F", femaleColour = "#F9F", nonBinaryColour = "#9F9";
  const treeWidth = 300;
  const columnWidth = 100;
  const columns = [
    {
      label: "Birth",
      value: d => d.DateOfBirth,
      x: treeWidth + columnWidth
    },
    {
      label: "Death",
      value: d => d.DateOfDeath,
      x: treeWidth + (2 * columnWidth)
    }
  ];
  const width = treeWidth + (columnWidth * columns.length);

  function title(row) {
    const data = row.data;
    const relationship = data.Relationship != 'Self' ? ` ${data.Relationship} of` : "";
    const person = `${data.Name} (${data.DateOfBirth} - ${data.DateOfDeath})${relationship}`;
    return person;
  }

  function shouldBeLink(data) {
    return data.Name != "X" || data.Relationship != "Self";
  }

  console.log("Loading " + dataFile)
  loadJson(dataFile, function (data) {
    const root = (function () { let i = 0; return d3.hierarchy(data, options.nextLevel).eachBefore(d => d.index = i++); })();
    const nodeSize = 17;
    const nodes = root.descendants();
    // Content spans x = 0 (the root's circle) to x = width (the right-aligned
    // last column). Pad both sides by half a row so the zebra stripes and the
    // text sit inside the viewBox with equal space left and right.
    const padding = nodeSize / 2;
    const svg = d3.create("svg")
      .attr("viewBox", [-padding, -nodeSize * 3 / 2, width + (2 * padding), (nodes.length + 1) * nodeSize])
      .attr("font-family", "sans-serif")
      .attr("font-size", 10);

    svg.append("g")
      .attr("stroke", "none")
      .selectAll("rect")
      .data(root.descendants())
      .join("rect")
      .attr("x", -padding)
      .attr("y", (d, i) => (i * nodeSize) - (nodeSize / 2))
      .attr("height", nodeSize)
      .attr("width", width + (2 * padding))
      .attr("fill", (d, i) => i % 2 == 0 ? zebraStripe : zebraStripeAlt)


    const link = svg.append("g")
      .attr("fill", "none")
      .attr("stroke", "#999")
      .selectAll("path")
      .data(root.links())
      .join("path")
      .attr("d", d => `
              M${d.source.depth * nodeSize},${d.source.index * nodeSize}
              V${d.target.index * nodeSize}
              h${nodeSize}
            `);

    const node = svg.append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("transform", d => `translate(0,${d.index * nodeSize})`);

    node.append("circle")
      .attr("cx", d => d.depth * nodeSize)
      .attr("r", 2.5)
      .attr("fill", d => d.data.Gender == "Male"
        ? maleColour
        : d.data.Gender == "Female"
          ? femaleColour
          : nonBinaryColour);

    node.filter(d => shouldBeLink(d.data))
      .append("a")
      .attr("href", d => peopleDir + d.data.Id)
      .append("text")
      .attr("dy", "0.32em")
      .attr("x", d => d.depth * nodeSize + 6)
      .text(d => d.data.Name);

    node.filter(d => !shouldBeLink(d.data))
      .append("text")
      .attr("dy", "0.32em")
      .attr("x", d => d.depth * nodeSize + 6)
      .text(d => d.data.Name);

    node.append("title")
      .text(d => d.ancestors()
        .map(d => title(d))
        .join("\n"));

    for (const { label, value, x } of columns) {
      svg.append("text")
        .attr("dy", "0.32em")
        .attr("y", -nodeSize)
        .attr("x", x)
        .attr("text-anchor", "end")
        .attr("font-weight", "bold")
        .text(label);

      node.append("text")
        .attr("dy", "0.32em")
        .attr("x", x)
        .attr("text-anchor", "end")
        .attr("fill", d => d.children ? null : "#555")
        .data(root.copy().each(value).descendants())
        .text(d => value(d.data));
    }

    const result = svg.node();
    const div = document.getElementById(options.destinationElementId);
    div.appendChild(result);
  });

}

function drawAncestorChart(dataDir, peopleDir) {
  drawHierarchyChart({
    dataFile: dataDir + "ancestors.json",
    peopleDir: peopleDir,
    nextLevel: d => d.Parents,
    destinationElementId: "ancestors"
  })
}

function drawDescendantChart(dataDir, peopleDir) {
  drawHierarchyChart({
    dataFile: dataDir + "descendants.json",
    peopleDir: peopleDir,
    nextLevel: d => d.Children,
    destinationElementId: "descendants"
  })
}

// Immediate family as a stack of "family groups". Each group is a couple (or a
// single parent) with their children below in a grid that wraps after a few
// columns, so large families stay readable:
//   * one group per set of parents the subject was a child of (with siblings),
//   * one group per spouse the subject had (with their children together), plus
//     a group for any children whose other parent isn't known.
// The subject appears in both kinds of group and is highlighted.
//
// Lines: a line drops from the middle of the couple to a horizontal bar above
// the first row of children. With more than one row, a trunk runs down the left
// gutter to a bar above each further row. Lines never cross a box.
function drawImmediateFamilyTree(dataDir, peopleDir) {
  const maleColour = "#EEF", femaleColour = "#FEF", nonBinaryColour = "#EFE";
  const maleColourDark = "#668", femaleColourDark = "#868", nonBinaryColourDark = "#686";
  const lineColour = "#666";

  const nodeWidth = 100;
  const nodeHeight = 75;
  const hGap = 25;          // horizontal gap between boxes
  const gutter = 16;        // space left of the children for the trunk line
  const titleHeight = 22;   // group heading
  const coupleToBus = 30;   // bottom of the couple to the first bar
  const busToRow = 15;      // bar to the top of the row of children below it
  const rowGap = 15;        // below a row of children, before the next bar
  const groupGap = 30;      // between groups

  const container = document.getElementById("immediateFamilyTree");

  // As many columns as fit at roughly full size, between 3 and 5.
  function columnCount() {
    const available = container.clientWidth - 32; // .chart padding
    const fit = Math.floor((available - 2 * gutter + hGap) / (nodeWidth + hGap));
    return Math.max(3, Math.min(5, fit));
  }

  function gender(d, male, female, other) {
    return d.Gender == "Male" ? male : d.Gender == "Female" ? female : other;
  }

  function renderPerson(svg, person, x, y) {
    const node = svg.append("g")
      .datum(person)
      .attr("transform", `translate(${x},${y})`);
    const isSelf = person.RelationToSubject == "self";

    node.append("rect")
      .attr("height", nodeHeight)
      .attr("width", nodeWidth)
      .attr("stroke", d => gender(d, maleColourDark, femaleColourDark, nonBinaryColourDark))
      .attr("stroke-width", isSelf ? 2.5 : 1)
      .attr("opacity", isSelf ? 1 : 0.5)
      .attr("fill", d => gender(d, maleColour, femaleColour, nonBinaryColour));

    const nameParent = person.Name == "X"
      ? node
      : node.append("a").attr("href", peopleDir + person.Id);
    nameParent.append("text")
      .attr("fill", "#000")
      .attr("x", nodeWidth / 2)
      .attr("y", nodeHeight / 20)
      .attr("text-anchor", "middle")
      .attr("font-weight", "bold")
      .text(person.Name)
      .call(wrap, nodeWidth);

    node.append("text")
      .attr("fill", "#000")
      .attr("x", nodeWidth / 2)
      .attr("y", nodeHeight - (nodeHeight / 20))
      .attr("dy", "-1em")
      .attr("text-anchor", "middle")
      .text(person.DateOfDeath);

    node.append("text")
      .attr("fill", "#000")
      .attr("x", nodeWidth / 2)
      .attr("y", nodeHeight - (nodeHeight / 20))
      .attr("dy", "-2.1em")
      .attr("text-anchor", "middle")
      .text(person.DateOfBirth);

    let title = person.Name;
    if (person.RelationToSubject && !isSelf) title += ` (${person.RelationToSubject})`;
    if (person.DateOfBirth) title += `\nBirth: ${person.DateOfBirth}`;
    if (person.DateOfDeath) title += `\nDeath: ${person.DateOfDeath}`;
    node.append("title").text(title);
  }

  function line(svg, points) {
    svg.append("path")
      .attr("d", "M" + points.map(p => p.join(",")).join(" L"))
      .attr("stroke", lineColour)
      .attr("fill", "none");
  }

  // Horizontal sizes of a group. The boxes are centred in the chart; when the
  // children wrap onto more than one row the trunk line sits in a gutter just
  // left of them, so the same space is kept on the right to stay centred.
  function measureGroup(group, columns) {
    const p = group.parents.length;
    const n = group.children.length;
    const gridColumns = Math.min(n, columns);
    const gridWidth = n ? (gridColumns * nodeWidth) + ((gridColumns - 1) * hGap) : 0;
    const coupleWidth = p ? (p * nodeWidth) + ((p - 1) * hGap) : 0;
    const contentWidth = Math.max(gridWidth, coupleWidth);
    const hasTrunk = p > 0 && n > columns;
    return { gridWidth, coupleWidth, contentWidth, requiredWidth: contentWidth + (hasTrunk ? 2 * gutter : 0) };
  }

  // Draws one family group with its top at y, centred in a chart of the given
  // width. Returns the y of its bottom edge.
  function renderGroup(svg, group, y, columns, chartWidth) {
    const { title, parents, children, note } = group;
    const p = parents.length;
    const n = children.length;
    const { gridWidth, coupleWidth, contentWidth } = measureGroup(group, columns);
    const contentLeft = (chartWidth - contentWidth) / 2;
    const trunkX = contentLeft - gutter / 2;
    const coupleLeft = contentLeft + (contentWidth - coupleWidth) / 2;
    const gridLeft = contentLeft + (contentWidth - gridWidth) / 2;

    svg.append("text")
      .attr("x", chartWidth / 2)
      .attr("y", y + 13)
      .attr("text-anchor", "middle")
      .attr("font-size", 11)
      .attr("font-weight", "bold")
      .attr("fill", "#444")
      .text(title);

    const coupleTop = y + titleHeight;
    let bottom = coupleTop;
    let dropX, dropY;

    if (p > 0) {
      parents.forEach((parent, i) => renderPerson(svg, parent, coupleLeft + i * (nodeWidth + hGap), coupleTop));
      if (p == 2) {
        // Couple line between the two boxes; children hang from its middle.
        const lineY = coupleTop + nodeHeight / 2;
        line(svg, [[coupleLeft + nodeWidth, lineY], [coupleLeft + nodeWidth + hGap, lineY]]);
        dropX = coupleLeft + nodeWidth + hGap / 2;
        dropY = lineY;
      } else {
        dropX = coupleLeft + nodeWidth / 2;
        dropY = coupleTop + nodeHeight;
      }
      bottom = coupleTop + nodeHeight;

      if (note) {
        const noteY = coupleTop + nodeHeight + 14;
        svg.append("text")
          .attr("x", n ? dropX + 5 : dropX)
          .attr("y", noteY)
          .attr("font-size", 9)
          .attr("fill", "#555")
          .attr("text-anchor", n ? "start" : "middle")
          .text(note);
        bottom = Math.max(bottom, noteY + 4);
      }
    }

    if (n > 0) {
      const gridTop = p > 0 ? coupleTop + nodeHeight + coupleToBus + busToRow : coupleTop;
      const rows = Math.ceil(n / columns);
      const busYs = [];

      for (let r = 0; r < rows; r++) {
        const rowTop = gridTop + r * (nodeHeight + busToRow + rowGap);
        const rowChildren = children.slice(r * columns, (r + 1) * columns);
        const centres = rowChildren.map((child, i) => {
          const x = gridLeft + i * (nodeWidth + hGap);
          renderPerson(svg, child, x, rowTop);
          return x + nodeWidth / 2;
        });

        if (p > 0) {
          const busY = rowTop - busToRow;
          busYs.push(busY);
          const left = Math.min(centres[0], rows > 1 ? trunkX : centres[0], r == 0 ? dropX : Infinity);
          const right = Math.max(centres[centres.length - 1], r == 0 ? dropX : -Infinity);
          line(svg, [[left, busY], [right, busY]]);
          centres.forEach(cx => line(svg, [[cx, busY], [cx, rowTop]]));
        }
        bottom = rowTop + nodeHeight;
      }

      if (p > 0) {
        line(svg, [[dropX, dropY], [dropX, busYs[0]]]);
        if (rows > 1) line(svg, [[trunkX, busYs[0]], [trunkX, busYs[busYs.length - 1]]]);
      }
    }

    return bottom;
  }

  function sameIds(a, b) {
    return a.length === b.length && a.every((v, i) => v == b[i]);
  }

  function parentGroups(data) {
    const groups = [];
    for (const sibling of data.Siblings) {
      for (const ids of sibling.ParentGroupIds || []) {
        if (ids.length && !groups.some(g => sameIds(g, ids))) groups.push(ids);
      }
    }
    const result = groups.map(ids => {
      const parents = ids
        .map(id => data.Parents.findIndex(p => p.Id == id))
        .filter(i => i >= 0)
        .sort((a, b) => a - b)
        .map(i => data.Parents[i]);
      const children = data.Siblings.filter(s => (s.ParentGroupIds || []).some(g => sameIds(g, ids)));
      return { title: parentsTitle(parents, children.length > 1), parents, children };
    });

    // Siblings recorded without parents. Not worth a group if it's only the subject.
    const unplaced = data.Siblings.filter(s => !(s.ParentGroupIds || []).some(g => g.length));
    if (unplaced.some(s => s.RelationToSubject != "self")) {
      result.push({ title: "Siblings", parents: [], children: unplaced });
    }
    return result;
  }

  function capitalise(text) {
    return text ? text[0].toUpperCase() + text.slice(1) : text;
  }

  // "Parents and siblings", or e.g. "Mother, step-father and siblings" when the
  // group isn't simply the birth parents.
  function parentsTitle(parents, hasSiblings) {
    const relations = parents.map(p => (p.RelationToSubject || "parent").toLowerCase());
    const birthParents = relations.every(r => r == "father" || r == "mother");
    const parts = birthParents && parents.length > 1 ? ["parents"] : relations;
    if (hasSiblings) parts.push("siblings");
    const text = parts.length > 1
      ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1]
      : parts[0];
    return capitalise(text);
  }

  // First four-digit year in a date such as "1/Jun/1925" or "bet' 1844 and 1849".
  function yearOf(date) {
    const match = (date || "").match(/\d{4}/);
    return match ? Number(match[0]) : Infinity;
  }

  function spouseGroups(data, self) {
    // Earliest marriage first; spouses without a marriage date keep their order at the end.
    const spouses = data.Spouses
      .map((spouse, index) => ({ spouse, index }))
      .sort((a, b) => (yearOf(a.spouse.DateOfMarriage) - yearOf(b.spouse.DateOfMarriage)) || (a.index - b.index))
      .map(x => x.spouse);
    const groups = spouses.map(spouse => {
      const children = data.Children.filter(c => (c.ParentIds || []).some(id => id == spouse.Id));
      const relation = capitalise(spouse.RelationToSubject) || "Spouse";
      let note = spouse.DateOfMarriage ? `m. ${spouse.DateOfMarriage}` : "";
      if (spouse.DateOfDivorce) note += `${note ? ", " : ""}div. ${spouse.DateOfDivorce}`;
      return {
        title: children.length ? `${relation} and children` : relation,
        parents: [self, spouse],
        children,
        note,
      };
    });

    const otherChildren = data.Children.filter(c =>
      !(c.ParentIds || []).some(id => data.Spouses.some(s => s.Id == id)));
    if (otherChildren.length) {
      groups.push({ title: "Children (other parent unknown)", parents: [self], children: otherChildren });
    }
    return groups;
  }

  const dataFile = dataDir + "family-tree.json";
  console.log("Loading " + dataFile);
  loadJson(dataFile, function (data) {
    const self = data.Siblings.find(s => s.RelationToSubject == "self");
    let groups = [...parentGroups(data), ...(self ? spouseGroups(data, self) : [])];
    if (groups.length === 0 && self) {
      groups = [{ title: "", parents: [], children: [self] }];
    }

    // The SVG must be in the document while drawing so names can be measured
    // for wrapping (see wrap()).
    const svg = d3.create("svg")
      .attr("font-family", "sans-serif")
      .attr("font-size", 10);
    container.appendChild(svg.node());

    const columns = columnCount();
    const width = Math.max(...groups.map(g => measureGroup(g, columns).requiredWidth));
    let y = 0;
    groups.forEach((group, i) => {
      const bottom = renderGroup(svg, group, y, columns, width);
      y = bottom + (i < groups.length - 1 ? groupGap : 0);
    });

    const padding = 4;
    const viewWidth = width + 2 * padding;
    svg.attr("viewBox", [-padding, -padding, viewWidth, y + 2 * padding])
      .style("width", "100%")
      // Don't blow small families up to giant boxes.
      .style("max-width", `${viewWidth * 1.25}px`)
      .style("display", "block")
      .style("margin", "0 auto"); // centre in the chart panel
  });
}
