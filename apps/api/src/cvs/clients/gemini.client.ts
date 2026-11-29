import { z } from 'zod';
import { logger } from '../../utils/logger.ts';
import { CvError } from '../cv.errors.ts';

export type Generate = <T>(
  instruction: string,
  input: unknown,
  schema: z.ZodType<T>,
  stage?: 'draft' | 'verification',
) => Promise<T>;

type GeminiOptions = {
  model?: string;
  maxOutputTokens?: number;
  thinkingLevel?: 'MINIMAL' | undefined;
};

export function createGeminiGenerator({
  model,
  maxOutputTokens,
  thinkingLevel,
}: GeminiOptions = {}): Generate {
  return async (instruction, input, schema, stage) => {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key)
      throw new CvError(
        'provider-unavailable',
        'Set GEMINI_API_KEY in .env and restart the tracker.',
      );
    const modelId =
      model || process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash';
    const requestThinkingLevel =
      stage === 'verification' && modelId === 'gemini-3.8-flash'
        ? 'LOW'
        : thinkingLevel;
    const startedAt = performance.now();
    const signal = AbortSignal.timeout(40_000);
    let upstreamStatus: number | undefined;
    let succeeded = false;
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
        {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [
              { role: 'user', parts: [{ text: JSON.stringify(input) }] },
            ],
            generationConfig: {
              maxOutputTokens,
              thinkingConfig: requestThinkingLevel
                ? { thinkingLevel: requestThinkingLevel }
                : undefined,
              responseMimeType: 'application/json',
              responseJsonSchema: z.toJSONSchema(schema, {
                override: ({ jsonSchema }) => {
                  delete jsonSchema.$schema;
                  delete jsonSchema.minLength;
                  delete jsonSchema.maxLength;
                },
              }),
            },
          }),
        },
      );
      upstreamStatus = response.status;
      if (response.status === 429)
        throw new CvError(
          'provider-rate-limited',
          'Gemini is rate limited. Try again shortly.',
        );
      if (!response.ok)
        throw new CvError(
          'provider-failed',
          `Gemini returned an error (${response.status}). Check your key and model settings.`,
          { kind: 'http-error', upstreamStatus },
        );
      const payload = (await response.json()) as {
        candidates?: {
          content?: { parts?: { text?: string; thought?: boolean }[] };
        }[];
      };
      const answer = payload.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? '')
        .join('');
      const result = schema.parse(JSON.parse(answer || 'null'));
      succeeded = true;
      return result;
    } catch (error) {
      if (error instanceof CvError) throw error;
      if (signal.aborted)
        throw new CvError(
          'provider-failed',
          'Gemini took too long to respond. Try again.',
          { kind: 'timeout' },
        );
      throw new CvError(
        'provider-failed',
        'Gemini could not return a valid response. Try again.',
        upstreamStatus === undefined
          ? { kind: 'request-failed' }
          : { kind: 'invalid-response', upstreamStatus },
      );
    } finally {
      if (stage)
        logger.info(
          {
            stage,
            model: modelId,
            elapsedMs: Math.round(performance.now() - startedAt),
            succeeded,
          },
          'Gemini CV request finished',
        );
    }
  };
}

export const generateWithGemini = createGeminiGenerator();
