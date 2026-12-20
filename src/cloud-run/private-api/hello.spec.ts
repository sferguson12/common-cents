import { describe, expect, it } from "vitest";
import { HttpStatus } from "../shared/http-status.js";
import { handlePrivateApiRequest } from "./hello";

describe("private API hello endpoint", () => {
  it("returns the fixed non-cacheable hello response", () => {
    const response = handlePrivateApiRequest("GET", "/hello");

    expect(response).toEqual({
      statusCode: HttpStatus.Ok,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: "Hello from Common Cents",
    });
  });

  it.each([
    ["GET", "/other"],
    ["POST", "/hello"],
  ] as const)("returns 404 for %s %s", (method, path) => {
    expect(handlePrivateApiRequest(method, path)).toEqual({
      statusCode: HttpStatus.NotFound,
      headers: {},
      body: "",
    });
  });
});
