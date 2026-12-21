import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { EventEntity } from "./entities/event.entity";
import { EventAssignmentEntity } from "./entities/event-assignment.entity";
import { EventRosterEntryEntity } from "./entities/event-roster-entry.entity";
import { BudgetItemsEntity } from "../budgets/entities/budget-items.entity";
import { ContractsEntity } from "../contracts/entities/contracts.entity";
import { BudgetsEntity } from "../budgets/entities/budgets.entity";
import { EmployeesEntity } from "../employees/entities/employees.entity";
import { CreateEventFromSignedContractService } from "./services/internal/create-event-from-signed-contract.service";
import { GetEventsService } from "./services/get/get-events.service";
import { UpdateEventAssignmentService } from "./services/update/update-event-assignment.service";
import { UpdateEventsService } from "./services/update/update-events.service";
import { GetEventsResolver } from "./resolvers/get/get-events.resolver";
import { UpdateEventAssignmentResolver } from "./resolvers/update/update-event-assignment.resolver";
import { UpdateEventsResolver } from "./resolvers/update/update-events.resolver";
import { GetEventRosterService } from "./services/get/get-event-roster.service";
import { AddEventRosterEntryService } from "./services/create/add-event-roster-entry.service";
import { UpdateEventRosterEntryService } from "./services/update/update-event-roster-entry.service";
import { RemoveEventRosterEntryService } from "./services/delete/remove-event-roster-entry.service";
import { GetEventRosterResolver } from "./resolvers/get/get-event-roster.resolver";
import { AddEventRosterEntryResolver } from "./resolvers/create/add-event-roster-entry.resolver";
import { UpdateEventRosterEntryResolver } from "./resolvers/update/update-event-roster-entry.resolver";
import { RemoveEventRosterEntryResolver } from "./resolvers/delete/remove-event-roster-entry.resolver";
import { ApplyEventRosterService } from "./services/update/apply-event-roster.service";
import { ApplyEventRosterResolver } from "./resolvers/update/apply-event-roster.resolver";
import { SendEventRosterEmailService } from "./services/share/send-event-roster-email.service";
import { SendEventRosterEmailResolver } from "./resolvers/share/send-event-roster-email.resolver";
import { MailModule } from "../mails/mail.module";

@Module({
  imports: [
    AuthModule,
    MailModule,
    TypeOrmModule.forFeature([
      EventEntity,
      EventAssignmentEntity,
      EventRosterEntryEntity,
      BudgetItemsEntity,
      ContractsEntity,
      BudgetsEntity,
      EmployeesEntity,
    ]),
  ],
  providers: [
    CreateEventFromSignedContractService,
    GetEventsService,
    UpdateEventsService,
    UpdateEventAssignmentService,
    GetEventsResolver,
    UpdateEventsResolver,
    UpdateEventAssignmentResolver,
    GetEventRosterService,
    AddEventRosterEntryService,
    UpdateEventRosterEntryService,
    RemoveEventRosterEntryService,
    GetEventRosterResolver,
    AddEventRosterEntryResolver,
    UpdateEventRosterEntryResolver,
    RemoveEventRosterEntryResolver,
    ApplyEventRosterService,
    ApplyEventRosterResolver,
    SendEventRosterEmailService,
    SendEventRosterEmailResolver,
  ],
  exports: [
    CreateEventFromSignedContractService,
    GetEventsService,
    UpdateEventsService,
    UpdateEventAssignmentService,
  ],
})
export class EventsModule {}
