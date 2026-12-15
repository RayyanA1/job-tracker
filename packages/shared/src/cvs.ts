export type CvProfileEntry = {
  id: string;
  name: string;
  kind: 'role' | 'achievement' | 'project' | 'skill' | 'education';
  fields: Record<string, string>;
  roleId?: string | undefined;
  skills: string[];
  evidence: string[];
};

export type CvProfile = {
  name: string;
  location: string;
  email: string;
  phone: string;
  links: string;
  headlines: string[];
  background: string;
  interests: string;
  focus?: string;
  entries: CvProfileEntry[];
};

export type JobPosting = {
  url: string;
  company: string;
  title: string;
  description: string;
};

export type CvClaim = { text: string; sources: { id: string; text: string }[] };
export type CvBullet = { claim: CvClaim; project?: string; priority?: number };
export type CvDocument = {
  name: string;
  contact: string[];
  links: string;
  headline: string;
  summary: CvClaim[];
  skills: string[];
  experience: {
    employer: string;
    title: string;
    dates: string;
    bullets: CvBullet[];
  }[];
  projects: CvBullet[];
  education: string[];
};

export type CvVersion = {
  id: string;
  name: string;
  createdAt: string;
  kind: 'generated' | 'imported';
  company: string;
  title: string;
  url: string;
};

export type CvDraft = {
  id: string;
  document: CvDocument;
  trimmed: boolean;
};

export type Requirement = {
  id: string;
  quote: string;
  category: 'mandatory' | 'core' | 'preferred';
};
export type Passage = CvClaim & { id: string };
export type Coverage = Requirement & {
  status: 'demonstrated' | 'partial' | 'missing';
  passageIds: string[];
  explanation: string;
  omittedSources: CvClaim['sources'];
};
export type Assessment = {
  summary?: string | null;
  requirements: Coverage[];
  passages: Passage[];
  score: number | null;
};
export type ReviewedDraft = CvDraft & {
  details?: RevisionDetails | null;
  sessionId: string;
  revision: number;
  assessment: Assessment;
};
export type SessionSummary = { id: string; title: string; company: string };
export type SessionHistory = {
  posting: JobPosting;
  revisions: ReviewedDraft[];
};
export type RevisionFeedback = {
  requestId: string;
  parentId: string;
  text: string;
  experience: string;
  requirementId: string | null;
};
export type SessionFact = {
  id: string;
  text: string;
  roleId: string | null;
  replaces: string[];
};
export type RevisionDetails = {
  feedback: RevisionFeedback;
  facts: SessionFact[];
  unmet: string[];
};
export type ProfileAssociation = {
  kind: 'achievement' | 'project';
  name: string;
  roleId: string | null;
};
