export const SITE_TITLE = "Colin Mackay's Family Tree";
export const SITE_DESCRIPTION = "The family tree of Colin Mackay.";
export const CONTACT_EMAIL = "github@colinmackay.scot";
export const GITHUB_REPO = "https://github.com/colinangusmackay/family-tree";
export const TIME_ZONE = "Europe/London";

/** Prefix a site-root path with the configured base path (/family-tree). */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return base + (path.startsWith("/") ? path : `/${path}`);
}

/** e.g. "Sun, 3 May, 2020 at 01:58" (UK time), matching the old Jekyll site. */
export function formatPostDate(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.weekday}, ${parts.day} ${parts.month}, ${parts.year} at ${parts.hour}:${parts.minute}`;
}
