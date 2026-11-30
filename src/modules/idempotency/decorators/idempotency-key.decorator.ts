import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { GqlExecutionContext } from "@nestjs/graphql";
import { IDEMPOTENCY_KEY_HEADER } from "../constants/idempotency.constant";
import { normalizeIdempotencyKey } from "../utils/normalize-idempotency-key.util";

export const IdempotencyKey = createParamDecorator(
  (_: unknown, context: ExecutionContext): string | undefined => {
    const { req } = GqlExecutionContext.create(context).getContext<{
      req: { headers: Record<string, string | string[] | undefined> };
    }>();

    return normalizeIdempotencyKey(req.headers[IDEMPOTENCY_KEY_HEADER]);
  },
);
