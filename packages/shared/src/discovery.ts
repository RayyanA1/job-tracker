import { z } from 'zod';
const url = z
  .url({ protocol: /^https$/ })
  .max(2000)
  .refine((v) => {
    const u = URL.parse(v);
    return !!u && !u.username && !u.password && !u.port;
  });
export const sourceSchema = z.object({
  name: z.string().trim().min(1).max(150),
  careers: url,
});
export const searchSchema = z.object({
  daily: z.boolean(),
  web: z.boolean(),
  ai: z.boolean(),
  days: z.number().int().min(1).max(365),
  stages: z.string().trim().min(1).max(300),
  sectors: z.string().trim().min(1).max(500),
  companySize: z.string().max(150),
  minimum: z.string().max(100),
  limit: z.number().int().min(1).max(30),
  boards: z.array(sourceSchema).max(30),
});
export type SearchSettings = z.infer<typeof searchSchema>;
export const defaults: SearchSettings = {
  daily: false,
  web: true,
  ai: true,
  days: 90,
  stages: 'Pre-seed, Seed, Series A, Series B, Series C',
  sectors: 'AI, fintech, developer tools, SaaS, infrastructure',
  companySize: 'Prefer smaller, growing teams',
  minimum: '',
  limit: 12,
  boards: [
    { name: 'PostHog', careers: 'https://jobs.ashbyhq.com/posthog' },
    {
      name: 'Grafana Labs',
      careers: 'https://job-boards.greenhouse.io/grafanalabs',
    },
    {
      name: 'Canonical',
      careers: 'https://job-boards.greenhouse.io/canonical',
    },
  ],
};
export type Source = z.infer<typeof sourceSchema>;
export const fundingSchema = sourceSchema.extend({
  website: url,
  announcement: url,
  date: z.iso.date(),
  stage: z.string().max(100),
  amount: z.string().max(100),
  investors: z.string().max(400),
  product: z.string().max(500),
  size: z.string().max(100),
  evidence: z.string().min(15).max(400),
});
export type Funded = z.infer<typeof fundingSchema> & { checked: string };
export const assessmentSchema = z.object({
  strong: z.boolean(),
  eligible: z.boolean(),
  priority: z.number().int().min(1).max(5),
  technical: z.string(),
  career: z.string(),
  transfer: z.string(),
  entrepreneurship: z.string(),
  potential: z.string(),
  eligibility: z.string(),
  gap: z.string(),
  positioning: z.string(),
  evidence: z.string(),
});
export type AssessmentResult = z.infer<typeof assessmentSchema>;
export type Match = {
  id: string;
  source: string;
  url: string;
  apply: string;
  checked: string;
  published: string;
  assessment: AssessmentResult;
  unread: boolean;
  closed: boolean;
};
export type SearchRun = {
  started: string;
  finished: string;
  state: 'Running' | 'Complete' | 'Partial' | 'Failed';
  issues: string[];
  checked: number;
  added: number;
  funded: number;
  calls: number;
  boards: number;
};
export type Discovery = {
  settings: SearchSettings;
  companies: Funded[];
  matches: Match[];
  runs: SearchRun[];
  hasKey: boolean;
};
