// Shared helpers for App Router route handlers: consistent JSON envelopes and
// typed-error → HTTP mapping. Route handlers stay thin (CLAUDE.md): validate
// input with zod, call a service, map errors here.
import { NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonError(status: number, message: string, extra?: unknown): NextResponse {
  return NextResponse.json({ error: message, detail: extra ?? null }, { status });
}

/** Parse + validate a JSON request body against a schema, or throw HttpError(422). */
export async function parseJsonBody<Output, Def extends import('zod').ZodTypeDef, Input>(
  req: Request,
  schema: ZodType<Output, Def, Input>,
): Promise<Output> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, 'invalid JSON body');
  }
  try {
    return schema.parse(raw);
  } catch (err) {
    if (err instanceof ZodError) {
      throw new HttpError(422, 'validation failed', err.issues);
    }
    throw err;
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Map a thrown error to a response. Use in every route's catch block. */
export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return jsonError(err.status, err.message, err.detail);
  }
  const message = err instanceof Error ? err.message : 'internal error';
  return jsonError(500, message);
}
