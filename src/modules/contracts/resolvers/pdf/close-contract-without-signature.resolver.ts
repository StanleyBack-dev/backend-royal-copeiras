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
import { CloseContractWithoutSignatureService } from "../../services/pdf/close-contract-without-signature.service";

@InputType()
export class CloseContractWithoutSignatureInputDto {
  @Field()
  @IsUUID()
  idContracts!: string;
}

@Resolver(() => SuccessResponseDto)
export class CloseContractWithoutSignatureResolver {
  constructor(
    private readonly closeContractWithoutSignatureService: CloseContractWithoutSignatureService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Mutation(() => SuccessResponseDto, {
    name: "closeContractWithoutSignature",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async closeContractWithoutSignature(
    @CurrentUser() user: unknown,
    @Args("input") input: CloseContractWithoutSignatureInputDto,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    const userId = (user as { idUsers: string }).idUsers;
    const payload = { idContracts: input.idContracts };

    await this.idempotencyService.execute(
      {
        userId,
        scope: IdempotencyScope.CLOSE_CONTRACT_WITHOUT_SIGNATURE,
        key: idempotencyKey,
        payload,
      },
      () => this.closeContractWithoutSignatureService.execute(userId, payload),
    );

    return buildSuccessResponse(
      RESPONSE_MESSAGES.contracts.closedWithoutSignature,
    );
  }
}
