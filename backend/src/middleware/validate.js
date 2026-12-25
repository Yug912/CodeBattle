import { badRequest } from '../utils/HttpError.js';

/** validate(schema, 'body' | 'query' | 'params') — replaces req[where] with parsed data in req.valid */
export const validate = (schema, where = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[where]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return next(badRequest(details[0]?.message ?? 'Invalid request', details));
  }
  req.valid = { ...(req.valid ?? {}), [where]: result.data };
  next();
};
