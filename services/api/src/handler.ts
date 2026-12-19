import { Health } from "@ptl/shared";
import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
export const handler: APIGatewayProxyHandlerV2<{ ok: true }> = async () =>
  Health.parse({ ok: true });
