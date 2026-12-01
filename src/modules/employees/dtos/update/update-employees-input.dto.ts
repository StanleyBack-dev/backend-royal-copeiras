import { InputType, Field } from "@nestjs/graphql";
import {
  ValidateIf,
  IsOptional,
  IsString,
  IsEmail,
  IsBoolean,
  Length,
  Matches,
  IsEnum,
} from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { EmployeeGender } from "../../enums/employee-gender.enum";

@InputType()
export class UpdateEmployeesInputDto {
  @Field()
  @IsUUID()
  idEmployees!: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @ValidateIf(
    (_, value) => value !== null && value !== undefined && value !== "",
  )
  @IsString()
  @Matches(/^\d{11}$/, {
    message: "Documento deve ser CPF com 11 dígitos",
  })
  document?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  phone?: string;

  @Field(() => EmployeeGender, { nullable: true })
  @IsOptional()
  @IsEnum(EmployeeGender)
  gender?: EmployeeGender;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idPositions?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
