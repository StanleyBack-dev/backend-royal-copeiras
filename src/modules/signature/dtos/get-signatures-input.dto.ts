import { Field, InputType } from "@nestjs/graphql";
import { IsEnum, IsOptional } from "class-validator";
import { IsUUID } from "../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../common/responses/dtos/pagination-input.dto";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { SignatureStatus } from "../enums/signature-status.enum";

@InputType()
export class GetSignaturesInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idContracts?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idCustomers?: string;

  @Field(() => SignatureStatus, { nullable: true })
  @IsOptional()
  @IsEnum(SignatureStatus)
  status?: SignatureStatus;

  /** Only the contracts in this status, with all of their signers. */
  @Field(() => ContractStatus, { nullable: true })
  @IsOptional()
  @IsEnum(ContractStatus)
  contractStatus?: ContractStatus;
}
