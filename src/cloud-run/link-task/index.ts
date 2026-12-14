import { http } from "@google-cloud/functions-framework";
import { createLinkTaskDependencies } from "./google-services";
import { handleLinkCompletionTask, parseLinkTaskPayload } from "./link-completion";
import { handleTransactionSyncTask, parseTransactionSyncTaskPayload } from "./transaction-sync";

const runtime = createLinkTaskDependencies();

http("plaidLinkTask", async (request, response) => {
  if (request.method === "POST" && request.path === "/plaid/link-completion") {
    const body = parseLinkTaskPayload(request.body);
    const retryCountHeader = request.get("X-CloudTasks-TaskRetryCount");
    const retryCount = retryCountHeader === undefined ? 0 : Number(retryCountHeader);
    if (body === null || !Number.isInteger(retryCount) || retryCount < 0) {
      response.status(400).send("Invalid task.");
      return;
    }
    const host = request.get("host");
    if (!host || !/^[A-Za-z0-9.-]+$/.test(host) || !host.endsWith(".run.app")) {
      response.status(503).send("The task service URL is unavailable.");
      return;
    }
    const transactionSyncTaskUrl = `https://${host}/plaid/tasks/transaction-sync`;
    const result = await handleLinkCompletionTask(
      { body, retryCount },
      runtime,
      transactionSyncTaskUrl,
    );
    response.status(result.statusCode).end(result.body);
    return;
  }

  if (request.method === "POST" && request.path === "/plaid/tasks/transaction-sync") {
    const payload = parseTransactionSyncTaskPayload(request.body);
    if (payload === null) {
      response.status(400).send("Invalid task.");
      return;
    }
    const result = await handleTransactionSyncTask(payload, runtime.transactionSync);
    response.status(result.statusCode).end(result.body);
    return;
  }
  response.status(404).end();
});
