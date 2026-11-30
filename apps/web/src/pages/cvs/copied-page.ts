// "Copy page" bookmarklet: run on a job posting in your own browser to copy the
// page's URL and HTML, then paste it into the tracker. Used for sites whose bot
// protection blocks the server-side fetch.
const copyPage = `(() => {
  const text = JSON.stringify({ jobTracker: 1, url: location.href, html: document.documentElement.outerHTML });
  const done = () => alert('Posting copied. Paste it into Job Tracker.');
  const fallback = () => {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    done();
  };
  navigator.clipboard ? navigator.clipboard.writeText(text).then(done, fallback) : fallback();
})()`;

export const copyPageBookmarklet =
  'javascript:' + encodeURIComponent(copyPage.replace(/\s*\n\s*/g, ''));

export type CopiedPage = { url: string; html: string };

export function parseCopiedPage(text: string): CopiedPage | null {
  try {
    const value: unknown = JSON.parse(text);
    if (
      value &&
      typeof value === 'object' &&
      'jobTracker' in value &&
      'url' in value &&
      'html' in value &&
      typeof value.url === 'string' &&
      /^https?:\/\//i.test(value.url) &&
      typeof value.html === 'string' &&
      value.html
    ) {
      return { url: value.url, html: value.html };
    }
  } catch {
    // Not a copied page.
  }
  return null;
}
