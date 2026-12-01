import { Field, Float, InputType } from "@nestjs/graphql";
import { IsBoolean, IsNumber, IsOptional, Min } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class UpdateEventAssignmentInputDto {
  @Field()
  @IsUUID()
  idEventAssignments!: string;

  @Field()
  @IsUUID()
  idEmployees!: string;

  @Field(() => Float)
  @IsNumber()
  @Min(0)
  employeePayment!: number;

  @Field(() => Float, { nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  overtimeHourlyPayment?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
