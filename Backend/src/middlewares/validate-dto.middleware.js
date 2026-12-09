const VALID_SOURCES = new Set(['body', 'query', 'params']);

/**
 * Express middleware factory that validates `req[source]` against a Zod schema.
 * - Replaces `req[source]` (and stores in `req.validated[source]`) with the
 *   sanitized, whitelisted output so unknown/mass-assignment fields are stripped.
 * - Returns HTTP 400 with structured `{ message, errors }` on validation failure.
 * - Forwards unexpected runtime errors to centralized Express error middleware.
 *
 * @param {import('zod').ZodTypeAny} schema - Zod schema to parse the request segment.
 * @param {'body' | 'query' | 'params'} [source='body'] - Request property to validate.
 * @returns {import('express').RequestHandler}
 */
function validateDto(schema, source = 'body') {
  if (!schema || typeof schema.safeParse !== 'function') {
    throw new TypeError('validateDto requires a valid Zod schema with safeParse().');
  }
  if (!VALID_SOURCES.has(source)) {
    throw new RangeError(`Invalid validation source "${source}". Expected one of: body, query, params.`);
  }

  return (req, res, next) => {
    try {
      const rawInput = req[source] ?? {};
      const result = schema.safeParse(rawInput);

      if (!result.success) {
        return res.status(400).json({
          message: 'Validation failed',
          errors: result.error.issues.map((issue) => ({
            field: issue.path.length > 0 ? issue.path.join('.') : source,
            message: issue.message,
          })),
        });
      }

      req.validated = {
        ...(req.validated || {}),
        [source]: result.data,
      };

      // In Express 5, `req.query` is a read-only getter on IncomingMessage.prototype;
      // define an own writable property so controllers reading `req.query` get the sanitized DTO.
      if (source === 'query') {
        Object.defineProperty(req, 'query', {
          value: result.data,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      } else {
        req[source] = result.data;
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { validateDto };
