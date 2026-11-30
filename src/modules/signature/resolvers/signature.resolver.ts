import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { PageAccessKey } from "../../auth/enums/page-access-key.enum";
import { RequirePageAccess } from "../../auth/decorators/require-page-access.decorator";
import { RESPONSE_MESSAGES } from "../../../common/responses/catalogs/response-messages.catalog";
import {
  buildPaginatedListResponse,
  buildDataResponse,
  buildSuccessResponse,
} from "../../../common/responses/helpers/response.helper";
import { SuccessResponseDto } from "../../../common/responses/dtos/success-response.dto";
import { CancelSignatureRequestInputDto } from "../dtos/cancel-signature-request-input.dto";
import { CreateSignatureRequestInputDto } from "../dtos/create-signature-request-input.dto";
import { CreateSignatureRequestMutationResponseDto } from "../dtos/create-signature-request-mutation-response.dto";
import { GetSignatureStatusInputDto } from "../dtos/get-signature-status-input.dto";
import { GetSignatureStatusMutationResponseDto } from "../dtos/get-signature-status-mutation-response.dto";
import { CancelSignatureRequestService } from "../services/cancel-signature-request.service";
import { CreateSignatureRequestService } from "../services/create-signature-request.service";
import { GetSignatureStatusService } from "../services/get-signature-status.service";
import { GetSignaturesInputDto } from "../dtos/get-signatures-input.dto";
import { GetSignaturesListResponseDto } from "../dtos/get-signatures-list-response.dto";
import { IdempotencyKey } from "../../idempotency/decorators/idempotency-key.decorator";
import { IdempotencyScope } from "../../idempotency/enums/idempotency-scope.enum";
import { IdempotencyService } from "../../idempotency/services/idempotency.service";
import { GetSignaturesService } from "../services/get-signatures.service";

@Resolver(() => CreateSignatureRequestMutationResponseDto)
export class SignatureResolver {
  constructor(
    private readonly createSignatureRequestService: CreateSignatureRequestService,
    private readonly getSignatureStatusService: GetSignatureStatusService,
    private readonly cancelSignatureRequestService: CancelSignatureRequestService,
    private readonly getSignaturesService: GetSignaturesService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Query(() => GetSignaturesListResponseDto, { name: "getSignatures" })
  @RequirePageAccess(PageAccessKey.BUDGETS)
  async getSignatures(
    @CurrentUser() user: unknown,
    @Args("input", { nullable: true }) input?: GetSignaturesInputDto,
  ) {
    const signatures = await this.getSignaturesService.findAll(
      (user as { idUsers: string }).idUsers,
      input,
    );

    return buildPaginatedListResponse(
      signatures,
      RESPONSE_MESSAGES.signatures.listed,
    );
  }

  @Mutation(() => CreateSignatureRequestMutationResponseDto, {
    name: "createSignatureRequest",
  })
  @RequirePageAccess(PageAccessKey.BUDGETS)
  async createSignatureRequest(
    @CurrentUser() user: unknown,
    @Args("input") input: CreateSignatureRequestInputDto,
    @IdempotencyKey() idempotencyKey?: string,
  ) {
    const data = await this.idempotencyService.execute(
      {
        userId: (user as { idUsers: string }).idUsers,
        scope: IdempotencyScope.CREATE_SIGNATURE_REQUEST,
        key: idempotencyKey,
        payload: input,
      },
      () => this.createSignatureRequestService.execute(input),
    );
    return buildDataResponse(data, RESPONSE_MESSAGES.signatures.requestCreated);
  }

  @Mutation(() => GetSignatureStatusMutationResponseDto, {
    name: "getSignatureStatus",
  })
  @RequirePageAccess(PageAccessKey.BUDGETS)
  async getSignatureStatus(@Args("input") input: GetSignatureStatusInputDto) {
    const data = await this.getSignatureStatusService.execute(input.requestId);
    return buildDataResponse(data, RESPONSE_MESSAGES.signatures.statusFetched);
  }

  @Mutation(() => SuccessResponseDto, {
    name: "cancelSignatureRequest",
  })
  @RequirePageAccess(PageAccessKey.BUDGETS)
  async cancelSignatureRequest(
    @Args("input") input: CancelSignatureRequestInputDto,
  ) {
    const outcome = await this.cancelSignatureRequestService.execute(
      input.requestId,
    );
    return buildSuccessResponse(
      outcome === "cancelled"
        ? RESPONSE_MESSAGES.signatures.cancelled
        : RESPONSE_MESSAGES.signatures.cancellationScheduled,
    );
  }
}
