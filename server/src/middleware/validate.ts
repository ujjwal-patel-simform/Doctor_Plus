import type { RequestHandler } from 'express';
import { z } from 'zod';

interface Schemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

/**
 * Every route that takes input must use this. Handlers read the checked values
 * from res.locals.input, not from req.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, res, next) => {
    const input: Record<string, unknown> = {};
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: [part, ...issue.path].join('.'),
          message: issue.message,
        }));
        res.status(400).json({
          error: { code: 'invalid_request', message: 'Some details are not valid.', details },
        });
        return;
      }
      input[part] = result.data;
    }
    res.locals['input'] = input;
    next();
  };
}
