import { HttpStatus } from "../shared/http-status.js";

export type PrivateApiResponse = {
  statusCode: typeof HttpStatus.Ok | typeof HttpStatus.NotFound;
  headers: Record<string, string>;
  body: string;
};

export function handlePrivateApiRequest(method: string, path: string): PrivateApiResponse {
  if (method !== "GET" || path !== "/hello") {
    return { statusCode: HttpStatus.NotFound, headers: {}, body: "" };
  }

  return {
    statusCode: HttpStatus.Ok,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: "Hello from Common Cents",
  };
}
