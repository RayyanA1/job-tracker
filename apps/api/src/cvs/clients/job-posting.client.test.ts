import { EventEmitter } from 'node:events';
import { request, type ClientRequest, type IncomingMessage } from 'node:http';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { fetchJobPosting, publicAddress } from './job-posting.client.ts';

vi.mock('node:http', () => ({ request: vi.fn() }));

describe('job posting client', () => {
  it('ends the request so the server can send the HTML response', async () => {
    const html = '<main>Backend Engineer</main>';
    const end = vi.fn();
    vi.mocked(request).mockImplementationOnce((_url, _options, onResponse) => {
      end.mockImplementation(() => {
        const response = Object.assign(new PassThrough(), {
          statusCode: 200,
          headers: { 'content-type': 'text/html' },
        });
        onResponse?.(response as unknown as IncomingMessage);
        response.end(html);
      });
      return Object.assign(new EventEmitter(), {
        end,
      }) as unknown as ClientRequest;
    });

    const result = fetchJobPosting('http://93.184.215.14/jobs/test');
    expect(end).toHaveBeenCalledOnce();
    await expect(result).resolves.toBe(html);
  });

  it.each([
    '127.0.0.1',
    '169.254.1.2',
    '192.168.10.10',
    '::1',
    '::ffff:10.12.13.14',
    'fe80::1',
    '64:ff9b::1',
  ])('blocks non-public network address %s', (address) => {
    expect(publicAddress(address)).toBe(false);
  });
});
