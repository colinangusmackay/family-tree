// Client-side behaviour shared by every page.

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

// Mark external links in the page content and open them in a new tab.
function markExternalLinks() {
  const siteOrigin = window.location.origin;
  document.querySelectorAll<HTMLAnchorElement>(".page-content a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href") ?? "";
    if (!href.includes("//")) return;
    try {
      if (new URL(href, window.location.href).origin === siteOrigin) return;
    } catch {
      return;
    }
    const icon = document.createElement("span");
    icon.className = "ext-link fas fa-external-link-alt";
    icon.setAttribute("aria-hidden", "true");
    anchor.append(icon);
    anchor.target = "_blank";
    anchor.rel = "noopener";
  });
}

interface OnThisDayData {
  Months: { Days: { Events?: { Description: string }[] | null }[] }[];
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Rotate through today's "on this day" events from the generator's JSON.
async function showOnThisDay() {
  const container = document.querySelector<HTMLElement>(".on-this-day");
  const content = document.querySelector<HTMLElement>(".on-this-day-content");
  if (!container || !content) return;

  const response = await fetch(`${base}/gedcom-info/on-this-day.json`);
  if (!response.ok) return;
  const data: OnThisDayData = await response.json();

  const today = new Date();
  const entries = data.Months[today.getMonth()]?.Days[today.getDate() - 1]?.Events ?? [];
  if (entries.length === 0) return;

  const items = entries.map((entry, index) => {
    // Descriptions are Markdown fragments containing [text](url) links.
    const html = escapeHtml(entry.Description).replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      (_, text, href) => `<a href="${href}">${text}</a>`,
    );
    const div = document.createElement("div");
    div.innerHTML = html;
    // All entries stay in the layout (stacked on top of each other, see
    // global.css) so the banner keeps the height of the longest one.
    div.className = "on-this-day-entry";
    if (index !== 0) div.inert = true;
    content.append(div);
    return div;
  });
  container.style.display = "block";

  if (items.length > 1) {
    let current = 0;
    setInterval(() => {
      items[current].inert = true;
      current = (current + 1) % items.length;
      items[current].inert = false;
    }, 6000);
  }
}

markExternalLinks();
showOnThisDay().catch((err) => console.warn("Could not load 'on this day' data", err));
