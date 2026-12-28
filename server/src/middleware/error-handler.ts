import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Not found.' } });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  // Errors from the body parser carry a 4xx status. Their messages can quote
  // the request, so they are neither logged nor returned.
  const status: unknown = (error as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res
      .status(status)
      .json({ error: { code: 'bad_request', message: 'The request could not be read.' } });
    return;
  }
  console.error(error);
  res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong.' } });
};
