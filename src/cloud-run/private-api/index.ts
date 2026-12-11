import { http } from "@google-cloud/functions-framework";
import { handlePrivateApiRequest } from "./hello";

http("plaidPrivateApi", (request, response) => {
  const result = handlePrivateApiRequest(request.method ?? "", request.path);
  response.statusCode = result.statusCode;
  for (const [name, value] of Object.entries(result.headers)) {
    response.setHeader(name, value);
  }
  response.end(result.body);
});
