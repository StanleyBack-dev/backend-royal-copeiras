import { Args, Field, InputType, Mutation, Resolver } from "@nestjs/graphql";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { SuccessResponseDto } from "../../../../common/responses/dtos/success-response.dto";
import { buildSuccessResponse } from "../../../../common/responses/helpers/response.helper";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { IdempotencyKey } from "../../../idempotency/decorators/idempotency-key.decorator";
import { IdempotencyScope } from "../../../idempotency/enums/idempotency-scope.enum";
import { IdempotencyService } from "../../../idempotency/services/idempotency.service";
import { ConfirmContractSignatureService } from "../../services/pdf/confirm-contract-signature.service";

@InputType()
export class ConfirmContractSignatureInputDto {
  @Field()
  @IsUUID()
  idContracts!: string;
}

@Resolver(() => SuccessResponseDto)
export class ConfirmContractSignatureResolver {
  constructor(
    private readonly confirmContractSignatureService: ConfirmContractSignatureService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Mutation(() => SuccessResponseDto, {
    name: "confirmContractSignature",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async confirmContractSignature(
    @CurrentUser() user: unknown,
    @Args("input") input: ConfirmContractSignatureInputDto,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    const userId = (user as { idUsers: string }).idUsers;
    const payload = { idContracts: input.idContracts };

    await this.idempotencyService.execute(
      {
        userId,
        scope: IdempotencyScope.CONFIRM_CONTRACT_SIGNATURE,
        key: idempotencyKey,
        payload,
      },
      () => this.confirmContractSignatureService.execute(userId, payload),
    );

    return buildSuccessResponse(RESPONSE_MESSAGES.contracts.signatureConfirmed);
  }
}
