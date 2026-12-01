import { Args, Field, InputType, Mutation, Resolver } from "@nestjs/graphql";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { SuccessResponseDto } from "../../../../common/responses/dtos/success-response.dto";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildSuccessResponse } from "../../../../common/responses/helpers/response.helper";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { IdempotencyKey } from "../../../idempotency/decorators/idempotency-key.decorator";
import { IdempotencyScope } from "../../../idempotency/enums/idempotency-scope.enum";
import { IdempotencyService } from "../../../idempotency/services/idempotency.service";
import { SendContractSignatureRequestService } from "../../services/pdf/send-contract-signature-request.service";

@InputType()
export class SendContractSignatureRequestInputDto {
  @Field()
  @IsUUID()
  idContracts!: string;
}

@Resolver(() => SuccessResponseDto)
export class SendContractSignatureRequestResolver {
  constructor(
    private readonly sendContractSignatureRequestService: SendContractSignatureRequestService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Mutation(() => SuccessResponseDto, {
    name: "sendContractSignatureRequest",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async sendContractSignatureRequest(
    @CurrentUser() user: unknown,
    @Args("input") input: SendContractSignatureRequestInputDto,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    const userId = (user as { idUsers: string }).idUsers;
    const payload = { idContracts: input.idContracts };

    await this.idempotencyService.execute(
      {
        userId,
        scope: IdempotencyScope.SEND_CONTRACT_SIGNATURE_REQUEST,
        key: idempotencyKey,
        payload,
      },
      () => this.sendContractSignatureRequestService.execute(userId, payload),
    );

    return buildSuccessResponse(RESPONSE_MESSAGES.contracts.signatureRequested);
  }
}
