import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { z } from 'zod';
import type { Funded, Source } from '@tracker/shared';
import {
  fetchJobPosting,
  fetchPublicPage,
} from '../../cvs/clients/job-posting.client.ts';
import { preparePostingSource } from '../../cvs/parsing/job-posting-source.ts';
import { type Listing, normal } from '../entities/matching.ts';

export function board(raw: string) {
  const url = URL.parse(raw);
  if (!url || url.protocol !== 'https:') return;
  const name = url.pathname.split('/')[1];
  if (!name || !/^[-\w.]+$/.test(name) || name === '.' || name === '..') return;
  const host = url.hostname;
  if (host === 'jobs.ashbyhq.com')
    return {
      kind: 'ashby',
      endpoint:
        'https://api.ashbyhq.com/posting-api/job-board/' +
        name +
        '?includeCompensation=true',
    };
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(host))
    return {
      kind: 'greenhouse',
      endpoint:
        'https://boards-api.greenhouse.io/v1/boards/' +
        name +
        '/jobs?content=true',
    };
  if (/^jobs(\.eu)?\.lever\.co$/.test(host))
    return {
      kind: 'lever',
      endpoint:
        'https://' +
        host.replace('jobs.', 'api.') +
        '/v0/postings/' +
        name +
        '?mode=json',
    };
}
const link = z.url({ protocol: /^https$/ }).refine((raw) => {
  const url = URL.parse(raw);
  return !!url && !url.username && !url.password && !url.port;
});
const text = z.string().nullish();
const gh = z.object({
  title: z.string(),
  absolute_url: link,
  content: z.string(),
  location: z.object({ name: z.string() }),
  first_published: text,
});
const ash = z.object({
  title: z.string(),
  jobUrl: link,
  applyUrl: link,
  descriptionPlain: z.string(),
  location: z.string(),
  isListed: z.boolean(),
  isRemote: z.boolean().optional(),
  publishedAt: text,
  compensation: z.object({ compensationTierSummary: text }).nullish(),
  secondaryLocations: z.array(z.object({ location: z.string() })).optional(),
});
const lever = z.object({
  text: z.string(),
  hostedUrl: link,
  applyUrl: link,
  descriptionPlain: z.string(),
  categories: z.object({ location: text }),
  workplaceType: text,
  additionalPlain: text,
  lists: z.array(z.object({ content: z.string() })).optional(),
  salaryDescriptionPlain: text,
});
const plain = (html: string) => preparePostingSource(html).pageText;
export function parseBoard(
  source: Source,
  kind: string,
  payload: unknown,
): Listing[] {
  if (kind === 'lever')
    return z
      .array(lever)
      .parse(payload)
      .map((j) => ({
        ...source,
        title: j.text,
        url: j.hostedUrl,
        apply: j.applyUrl,
        location: [j.categories.location, j.workplaceType]
          .filter(Boolean)
          .join(' · '),
        description: [
          j.descriptionPlain,
          ...(j.lists ?? []).map((l) => plain(l.content)),
          j.additionalPlain,
        ]
          .filter(Boolean)
          .join('\n'),
        pay: j.salaryDescriptionPlain ?? '',
        published: '',
      }));
  if (kind === 'ashby')
    return z
      .object({ jobs: z.array(ash) })
      .parse(payload)
      .jobs.filter((j) => j.isListed)
      .map((j) => ({
        ...source,
        title: j.title.trim(),
        url: j.jobUrl,
        apply: j.applyUrl,
        description: j.descriptionPlain,
        location: [
          j.location,
          ...(j.secondaryLocations ?? []).map((l) => l.location),
          j.isRemote && !/remote/i.test(j.location) ? 'Remote' : '',
        ]
          .filter(Boolean)
          .join(' · '),
        pay: j.compensation?.compensationTierSummary ?? '',
        published: j.publishedAt ?? '',
      }));
  return z
    .object({ jobs: z.array(gh) })
    .parse(payload)
    .jobs.map((j) => ({
      ...source,
      title: j.title,
      url: j.absolute_url,
      apply: j.absolute_url,
      location: j.location.name,
      description: plain(plain(j.content)),
      pay: '',
      published: j.first_published ?? '',
    }));
}
function* elements(
  node: DefaultTreeAdapterTypes.Node,
): Generator<DefaultTreeAdapterTypes.Element> {
  if ('tagName' in node) yield node;
  if ('childNodes' in node) for (const c of node.childNodes) yield* elements(c);
}
export function links(html: string, base: string) {
  const result = new Set<string>();
  for (const node of elements(parse(html))) {
    if (!['a', 'iframe'].includes(node.tagName)) continue;
    const href = node.attrs.find(
      (a) => a.name === 'href' || a.name === 'src',
    )?.value;
    const url = href && URL.parse(href, base);
    if (url && url.protocol === 'https:') result.add(url.href);
  }
  return [...result];
}
export async function announcement(source: string) {
  const { html, url } = await fetchPublicPage(source);
  const page = preparePostingSource(html).pageText;
  const dates = [...elements(parse(html))].flatMap((el) => {
    if (el.tagName === 'time')
      return el.attrs
        .filter((a) => a.name === 'datetime')
        .map((a) => a.value.slice(0, 10));
    if (
      el.tagName === 'meta' &&
      el.attrs.some((a) => a.value === 'article:published_time')
    )
      return el.attrs
        .filter((a) => a.name === 'content')
        .map((a) => a.value.slice(0, 10));
    return [];
  });
  return { page: page + '\n' + dates.join(' '), url };
}
export async function employerPage(lead: Omit<Funded, 'checked'>) {
  const site = await fetchPublicPage(lead.website);
  const urls = links(site.html, site.url);
  const careers =
    urls.find((u) => board(u)) ??
    urls.find(
      (u) =>
        /\/(careers?|jobs|join-us)(\/|$|[?#])/i.test(u) ||
        /^(jobs|careers)\./.test(new URL(u).hostname),
    );
  if (careers) return careers;
  if (
    board(lead.careers) &&
    normal(new URL(lead.careers).pathname.split('/')[1]!).replaceAll(
      ' ',
      '',
    ) === normal(lead.name).replaceAll(' ', '')
  )
    return lead.careers;
  if (lead.careers && new URL(lead.careers).origin === new URL(site.url).origin)
    return lead.careers;
  if (!site.url.startsWith('https:')) throw new Error('Insecure employer page');
  return site.url;
}
async function apiJobs(
  source: Source,
  api: NonNullable<ReturnType<typeof board>>,
) {
  const res = await fetch(api.endpoint, {
    signal: AbortSignal.timeout(20000),
    redirect: 'error',
  });
  if (!res.ok) throw new Error('Board returned HTTP ' + res.status);
  if (!res.body) throw new Error('Empty board response');
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = res.body.getReader();
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    length += chunk.length;
    if (length > 30000000) {
      await reader.cancel();
      throw new Error('Board response exceeds 30 MB');
    }
    chunks.push(chunk);
  }
  return parseBoard(
    source,
    api.kind,
    JSON.parse(Buffer.concat(chunks).toString()),
  );
}
function content(node: DefaultTreeAdapterTypes.Node): string {
  if ('value' in node) return node.value;
  return 'childNodes' in node
    ? node.childNodes.map(content).join(' ').trim()
    : '';
}
export function plainVacancy(
  markup: string,
  page: string,
  source: Source,
): Listing | undefined {
  const nodes = [...elements(parse(markup))];
  const heading = nodes.find((n) => n.tagName === 'h1');
  const title = heading && content(heading);
  if (
    !title ||
    title.length > 200 ||
    /^(careers|jobs|open roles|open positions)$/i.test(title)
  )
    return;
  const description = plain(markup);
  if (
    !normal(description).includes(normal(source.name)) ||
    description.length < 200 ||
    /no longer (available|accepting|open)|position (has been filled|is closed)|applications (are )?closed/i.test(
      description,
    )
  )
    return;
  const application = nodes
    .find(
      (n) =>
        n.tagName === 'a' && /^(apply|submit application)\b/i.test(content(n)),
    )
    ?.attrs.find((a) => a.name === 'href')?.value;
  const href = application && URL.parse(application, page);
  const yc = links(markup, page).find((url) =>
    /^https:\/\/www\.ycombinator\.com\/companies\/[^/]+\/jobs\/[^/]+/.test(url),
  );
  const apply =
    href && href.protocol === 'https:' && application !== '#' ? href.href : yc;
  if (!apply || !link.safeParse(apply).success) return;
  return {
    ...source,
    title,
    url: page,
    apply,
    location: '',
    description,
    pay: '',
    published: '',
  };
}
const posting = z.object({
  '@type': z.literal('JobPosting'),
  title: z.string(),
  description: z.string(),
  hiringOrganization: z.object({ name: z.string() }),
  validThrough: text,
  datePosted: text,
  jobLocationType: text,
});
export async function getJobs(
  source: Source,
): Promise<{ jobs: Listing[]; complete: boolean }> {
  const api = board(source.careers);
  if (api) return { jobs: await apiJobs(source, api), complete: true };
  const { html, url: base } = await fetchPublicPage(source.careers);
  const urls = links(html, base);
  const external = urls.map(board).find((a) => a);
  if (external)
    return { jobs: await apiJobs(source, external), complete: true };
  const origin = new URL(base).origin;
  const pages = urls
    .filter(
      (url) =>
        new URL(url).origin === origin &&
        /\/(jobs?|careers?|positions?|openings?)\/.+/i.test(
          new URL(url).pathname,
        ),
    )
    .slice(0, 8);
  const jobs: Listing[] = [];
  for (const page of [source.careers, ...pages]) {
    const markup =
      page === source.careers
        ? html
        : await fetchJobPosting(page).catch(() => '');
    if (!/apply (now|for|to|on)|application form/i.test(markup)) continue;
    const before = jobs.length;
    for (const el of elements(parse(markup))) {
      if (
        el.tagName !== 'script' ||
        !el.attrs.some((a) => a.value === 'application/ld+json')
      )
        continue;
      const body = el.childNodes[0];
      if (!body || !('value' in body)) continue;
      try {
        const j = posting.parse(JSON.parse(body.value));
        if (
          normal(j.hiringOrganization.name) !== normal(source.name) ||
          (j.validThrough && Date.parse(j.validThrough) < Date.now())
        )
          continue;
        jobs.push({
          ...source,
          title: j.title,
          description: plain(j.description),
          url: page,
          apply: page,
          location: j.jobLocationType === 'TELECOMMUTE' ? 'Remote' : '',
          pay: '',
          published: j.datePosted ?? '',
        });
      } catch {
        continue;
      }
    }
    if (
      jobs.length === before &&
      page !== source.careers &&
      !markup.includes('JobPosting')
    ) {
      const job = plainVacancy(markup, page, source);
      if (job) jobs.push(job);
    }
  }
  if (!jobs.length)
    throw new Error('No supported public board or verifiable job markup');
  return { jobs, complete: false };
}
