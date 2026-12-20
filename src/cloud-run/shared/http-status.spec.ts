import { describe, expect, it } from "vitest";
import { HttpStatus } from "./http-status.js";

describe("HttpStatus", () => {
  it("provides named constants for the HTTP statuses used by the application", () => {
    expect(HttpStatus).toEqual({
      Ok: 200,
      NoContent: 204,
      BadRequest: 400,
      NotFound: 404,
      RequestTimeout: 408,
      Conflict: 409,
      TooManyRequests: 429,
      InternalServerError: 500,
      ServiceUnavailable: 503,
    });
  });
});
