import { http, type Response } from "@google-cloud/functions-framework";
import { handlePrivateApiRequest as handleHelloRequest } from "./hello";
import { handlePrivateApiRequest as handlePlaidApiRequest } from "./private-api";
import { createPrivateApiRuntime } from "./google-services";

const runtime = createPrivateApiRuntime();

http("privateApi", async (request, response) => {
  if (request.path === "/hello") {
    const result = handleHelloRequest(request.method ?? "", request.path);
    send(response, result.statusCode, result.headers, result.body);
    return;
  }
  const result = await handlePlaidApiRequest(
    {
      method: request.method ?? "",
      path: request.path,
      body: typeof request.body === "string" ? request.body : JSON.stringify(request.body ?? null),
    },
    runtime,
  );
  send(response, result.statusCode, result.headers, result.body);
});

function send(
  response: Response,
  statusCode: number,
  headers: Record<string, string>,
  body: string,
): void {
  response.statusCode = statusCode;
  for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
  response.end(body);
}
