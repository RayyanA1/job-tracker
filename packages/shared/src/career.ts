import { z } from 'zod';

const note = z.string().trim().max(5000);
const titles = z.array(z.string().trim().min(1).max(200)).max(100);
export const careerSchema = z.strictObject({
  goal: note,
  ambition: note,
  priorityRoles: titles,
  otherRoles: titles,
  location: note,
  workMode: z.enum(['Flexible', 'Remote only', 'Hybrid', 'On-site']),
  constraints: note,
  startMonth: z.union([
    z.literal(''),
    z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  ]),
  compensation: note,
  travel: note,
  skills: note,
  development: note,
  narrative: note,
  examples: note,
  writingStyle: note,
});
export type Career = z.infer<typeof careerSchema>;
export const emptyCareer: Career = {
  goal: '',
  ambition: '',
  priorityRoles: [],
  otherRoles: [],
  location: '',
  workMode: 'Flexible',
  constraints: '',
  startMonth: '',
  compensation: '',
  travel: '',
  skills: '',
  development: '',
  narrative: '',
  examples: '',
  writingStyle: '',
};
