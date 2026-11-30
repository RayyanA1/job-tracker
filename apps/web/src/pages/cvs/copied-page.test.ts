import { describe, expect, it } from 'vitest';
import { copyPageBookmarklet, parseCopiedPage } from './copied-page';

describe('copied page', () => {
  it('reads the URL and HTML copied by the bookmarklet', () => {
    const text = JSON.stringify({
      jobTracker: 1,
      url: 'https://jobs.example.com/1',
      html: '<main>Engineer</main>',
    });
    expect(parseCopiedPage(text)).toEqual({
      url: 'https://jobs.example.com/1',
      html: '<main>Engineer</main>',
    });
  });

  it.each([
    'https://jobs.example.com/1',
    'Job description text',
    JSON.stringify({ url: 'https://a.example', html: '<p></p>' }),
    JSON.stringify({ jobTracker: 1, url: 'file:///x', html: '<p></p>' }),
    JSON.stringify({ jobTracker: 1, url: 'https://a.example', html: '' }),
  ])('ignores clipboard text that is not a copied page: %s', (text) => {
    expect(parseCopiedPage(text)).toBeNull();
  });

  it('produces a single-line bookmarklet that copies the page', () => {
    expect(copyPageBookmarklet).toMatch(/^javascript:/);
    const code = decodeURIComponent(copyPageBookmarklet.slice(11));
    expect(code).not.toContain('\n');
    expect(code).toContain('document.documentElement.outerHTML');
  });
});
