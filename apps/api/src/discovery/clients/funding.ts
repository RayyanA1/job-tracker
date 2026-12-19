import { fetchJobPosting } from '../../cvs/clients/job-posting.client.ts';
import { preparePostingSource } from '../../cvs/parsing/job-posting-source.ts';
import { normal, recent } from '../entities/matching.ts';
import { links } from './boards.ts';
import type { SearchSettings } from '@tracker/shared';

const index = 'https://www.finsmes.com/';
export function headlines(html: string, s: SearchSettings, now: Date) {
  const lines = preparePostingSource(html).pageText.split(/\n+/);
  const urls = links(html, index).filter((u) =>
    /^https:\/\/www\.finsmes\.com\/\d{4}\/\d{2}\/.+\.html$/.test(u),
  );
  return lines
    .flatMap((title, i) => {
      const parts =
        /^(.+?) (?:Raises|Secures|Closes) (.+?) (?:in )?(Pre[- ]?Seed|Seed|Series [A-Z]) (?:Round|Funding)/i.exec(
          title,
        );
      const stamp = lines[i + 2];
      if (
        !parts ||
        !stamp ||
        !/^\w+ \d{1,2}, \d{4}$/.test(stamp) ||
        !Number.isFinite(Date.parse(stamp))
      )
        return [];
      const date = new Date(stamp + ' UTC').toISOString().slice(0, 10);
      const stage = s.stages
        .split(',')
        .find((stage) => normal(stage) === normal(parts[3]!))
        ?.trim();
      const url = urls.find(
        (u) =>
          normal(new URL(u).pathname.split('/').pop()!.slice(0, -5)) ===
          normal(title),
      );
      if (!url || !stage || !recent(date, s.days, now)) return [];
      return [
        {
          name: parts[1]!,
          amount: parts[2]!,
          stage,
          date,
          announcement: url,
          evidence: title,
        },
      ];
    })
    .slice(0, 8);
}
export async function fundingIndex(s: SearchSettings, now: Date) {
  return headlines(await fetchJobPosting(index), s, now);
}
