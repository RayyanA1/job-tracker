import type {
  ApplicationInput,
  Career,
  Source,
  Funded,
  SearchSettings,
  AssessmentResult,
} from '@tracker/shared';

export type Listing = Source & {
  title: string;
  url: string;
  apply: string;
  location: string;
  description: string;
  pay: string;
  published: string;
};
export const normal = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export function canonical(raw: string) {
  const url = URL.parse(raw);
  if (!url) return '';
  url.hash = '';
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|gh_src|ref$|source$|lever-source|ashby_jid$)/i.test(key))
      url.searchParams.delete(key);
  url.searchParams.sort();
  return url.href.replace(/\/(apply|application)\/?$|\/$/, '');
}
export function duplicate(
  items: Pick<ApplicationInput, 'company' | 'role' | 'jobLink'>[],
  job: Listing,
) {
  return items.some(
    (a) =>
      [canonical(job.url), canonical(job.apply)].includes(
        canonical(a.jobLink),
      ) ||
      (normal(a.company) === normal(job.name) &&
        normal(a.role) === normal(job.title)),
  );
}
export function recent(date: string, days: number, now = new Date()) {
  const age = Date.parse(now.toISOString().slice(0, 10)) - Date.parse(date);
  return age >= 0 && age < days * 86400000;
}
export function supported(
  company: Omit<Funded, 'checked'>,
  page: string,
  settings: SearchSettings,
  now: Date,
) {
  const text = normal(page);
  const d = new Date(company.date);
  const dates = [
    company.date,
    ...['en-US', 'en-GB'].flatMap((locale) =>
      ['long', 'short'].map((month) =>
        d.toLocaleDateString(locale, {
          day: 'numeric',
          month: month as 'long' | 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }),
      ),
    ),
  ];
  return (
    normal(company.evidence).length >= 15 &&
    text.includes(normal(company.stage)) &&
    recent(company.date, settings.days, now) &&
    dates.some((date) => text.includes(normal(date))) &&
    text.includes(normal(company.name)) &&
    normal(company.evidence).includes(normal(company.name)) &&
    /rais|fund|financ|invest|secured|round/i.test(company.evidence) &&
    text.includes(normal(company.evidence)) &&
    settings.stages
      .split(',')
      .some((stage) => normal(stage) === normal(company.stage))
  );
}
export function rank(job: Listing, career: Career) {
  const title = normal(job.title);
  const fits = (v: string) =>
    (' ' + title + ' ').includes(' ' + normal(v) + ' ');
  const priority = career.priorityRoles.some(fits);
  if (
    !priority &&
    !career.otherRoles.some(fits) &&
    (career.priorityRoles.length + career.otherRoles.length > 0 ||
      !/engineer|solutions consultant/.test(title))
  )
    return 0;
  const place = job.location + ' ' + job.title;
  if (!eligibleLocation(job, career)) return 0;
  if (
    career.workMode === 'Remote only' &&
    /hybrid|on[- ]?site|in.office/i.test(place)
  )
    return 0;
  return (
    (priority ? 10 : 1) +
    (/remote/i.test(place) ? 2 : 0) +
    (/\bUK\b|United Kingdom|EMEA|Europe|worldwide/i.test(place) ? 3 : 0)
  );
}
function eligibleLocation(job: Listing, career: Career) {
  const place = normal(job.location + ' ' + job.title);
  const text = place + ' ' + normal(job.description);
  if (
    career.workMode === 'Remote only' &&
    (!/\bremote\b|work from (anywhere|home)|home based/.test(text) ||
      /mandatory (office|hybrid)|hybrid only|on site only|not remote/.test(
        text,
      ))
  )
    return false;
  if (!/\buk\b|united kingdom/i.test(career.location)) return true;
  if (
    /\b(us|usa|united states|canada|eu) only\b|\b(excluding|except) (the )?(uk|united kingdom)\b/.test(
      text,
    )
  )
    return false;
  const uk =
    /\buk\b|united kingdom|worldwide|anywhere in the world|global remote/;
  if (uk.test(place)) return true;
  if (
    /\b(us|usa|united states|canada|latam|apac|germany|france|netherlands|spain|india|australia|brazil)\b/.test(
      place,
    ) &&
    !/emea|europe/.test(place)
  )
    return false;
  return uk.test(text);
}
export function safeMatch(
  job: Listing,
  result: AssessmentResult,
  career: Career,
) {
  const text = normal(job.location + ' ' + job.description);
  const quote = normal(result.evidence);
  if (
    !result.strong ||
    !result.eligible ||
    result.priority < 4 ||
    quote.length < 5 ||
    !text.includes(quote)
  )
    return false;
  return eligibleLocation(job, career);
}

export function titleMatch(job: Listing): AssessmentResult {
  return {
    strong: false,
    eligible: false,
    priority: 1,
    technical: 'Title match only',
    career: '',
    transfer: '',
    entrepreneurship: '',
    potential: '',
    eligibility: 'Check eligibility and start date manually.',
    gap: '',
    positioning: '',
    evidence: job.location,
  };
}
