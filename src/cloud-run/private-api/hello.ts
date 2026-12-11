export type PrivateApiResponse = {
  statusCode: 200 | 404;
  headers: Record<string, string>;
  body: string;
};

export function handlePrivateApiRequest(method: string, path: string): PrivateApiResponse {
  if (method !== "GET" || path !== "/hello") {
    return { statusCode: 404, headers: {}, body: "" };
  }

  return {
    statusCode: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: "Hello from Common Cents",
  };
}
