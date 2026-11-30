export type CvErrorCode =
  | 'invalid-input'
  | 'conflict'
  | 'not-found'
  | 'invalid-content'
  | 'provider-rate-limited'
  | 'provider-failed'
  | 'provider-unavailable';

type ProviderFailure =
  | { kind: 'http-error' | 'invalid-response'; upstreamStatus: number }
  | { kind: 'timeout' | 'request-failed' };

export class CvError extends Error {
  constructor(
    public readonly code: CvErrorCode,
    message: string,
    public readonly providerFailure?: ProviderFailure,
  ) {
    super(message);
  }
}

export function unreadablePosting() {
  return new CvError(
    'invalid-content',
    'Could not read this posting. Paste the job description to continue.',
  );
}
