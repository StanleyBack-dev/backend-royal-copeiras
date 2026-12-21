import { registerEnumType } from "@nestjs/graphql";

export enum EventRosterStatus {
  INVITED = "invited",
  CONFIRMED = "confirmed",
  DECLINED = "declined",
}

registerEnumType(EventRosterStatus, {
  name: "EventRosterStatus",
});
