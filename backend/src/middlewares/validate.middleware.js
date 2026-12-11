import { AppError } from './error.middleware.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const err = new AppError('Invalid request payload', 400, 'VALIDATION_ERROR');
      err.details = parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(err);
    }
    req.body = parsed.data;
    return next();
  };
}
