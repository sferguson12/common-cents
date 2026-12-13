import { http, type Response } from "@google-cloud/functions-framework";
import { createWebhookRuntime } from "./google-services";
import { handlePlaidWebhookRequest } from "./webhook";

const runtime = createWebhookRuntime();

http("plaidWebhook", async (request, response) => {
  if (request.method !== "POST" || request.path !== "/plaid/webhook") {
    response.status(404).end();
    return;
  }
  const rawBody = request.rawBody;
  if (!rawBody) {
    response.status(400).send("Invalid webhook.");
    return;
  }
  const result = await handlePlaidWebhookRequest(
    { rawBody, verificationHeader: request.get("Plaid-Verification") ?? "" },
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
