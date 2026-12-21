import { Field, Int, ObjectType } from "@nestjs/graphql";
import { RosterApplicationPlan } from "../../validators/staffing/plan-roster-application";

@ObjectType()
export class ApplyEventRosterResponseDto {
  static fromPlan(
    idEvents: string,
    plan: RosterApplicationPlan,
  ): ApplyEventRosterResponseDto {
    const dto = new ApplyEventRosterResponseDto();
    dto.idEvents = idEvents;
    dto.filledSlots = plan.fills.length;
    dto.alreadyInSlots = plan.alreadyInSlots;
    dto.withoutSlot = plan.withoutSlot;
    dto.skippedInactive = plan.skippedInactive;
    dto.openSlots = plan.openSlots;
    return dto;
  }

  @Field()
  idEvents!: string;

  /** Slots that received a confirmed holder now. */
  @Field(() => Int)
  filledSlots!: number;

  @Field(() => Int)
  alreadyInSlots!: number;

  @Field(() => Int)
  withoutSlot!: number;

  @Field(() => Int)
  skippedInactive!: number;

  @Field(() => Int)
  openSlots!: number;
}
