const AppError = require('../utils/AppError');
// validate(schema, 'body'|'query'|'params') replaces the value with the parsed (stripped) result.
module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError('Validation failed', 422, details));
  }
  req[source] = result.data;
  next();
};
