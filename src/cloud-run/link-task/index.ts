import { http } from "@google-cloud/functions-framework";
import { createLinkTaskDependencies } from "./google-services";
import { handleLinkCompletionTask, parseLinkTaskPayload } from "./link-completion";

const runtime = createLinkTaskDependencies();

http("plaidLinkTask", async (request, response) => {
  if (request.method !== "POST" || request.path !== "/plaid/link-completion") {
    response.status(404).end();
    return;
  }
  const body = parseLinkTaskPayload(request.body);
  const retryCountHeader = request.get("X-CloudTasks-TaskRetryCount");
  const retryCount = retryCountHeader === undefined ? 0 : Number(retryCountHeader);
  if (body === null || !Number.isInteger(retryCount) || retryCount < 0) {
    response.status(400).send("Invalid task.");
    return;
  }
  const result = await handleLinkCompletionTask({ body, retryCount }, runtime);
  response.status(result.statusCode).end(result.body);
});
