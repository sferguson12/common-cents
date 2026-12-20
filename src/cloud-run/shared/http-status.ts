export const HttpStatus = {
  Ok: 200,
  NoContent: 204,
  BadRequest: 400,
  NotFound: 404,
  RequestTimeout: 408,
  Conflict: 409,
  TooManyRequests: 429,
  InternalServerError: 500,
  ServiceUnavailable: 503,
} as const;
