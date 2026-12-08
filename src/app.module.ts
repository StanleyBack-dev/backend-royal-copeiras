// LIBS
import { Module } from "@nestjs/common";
import { APP_PIPE } from "@nestjs/core";
import { GraphQLModule } from "@nestjs/graphql";
import { ApolloDriver, ApolloDriverConfig } from "@nestjs/apollo";

// INTERCEPTORS
import { formatGraphqlError } from "./common/exceptions/graphql-error.formatter";
import { InputValidationPipe } from "./common/validation/input-validation.pipe";
import { RequestInfoInterceptor } from "./common/interceptors/request-info.interceptors";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { CustomersModule } from "./modules/customers/customers.module";
import { EmployeesModule } from "./modules/employees/employees.module";
import { LeadsModule } from "./modules/leads/leads.module";
import { ContractsModule } from "./modules/contracts/contracts.module";
import { CompanyProfileModule } from "./modules/company-profile/company-profile.module";
import { MailModule } from "./modules/mails/mail.module";
import { AppConfigModule } from "./config/config.module";
import { DatabaseModule } from "./database/database.module";
import { BudgetsModule } from "./modules/budgets/budgets.module";
import { PdfGeneratorModule } from "./modules/pdf-generator/pdf-generator.module";
import { SignatureModule } from "./modules/signature/signature.module";
import { EventsModule } from "./modules/events/events.module";
import { PositionsModule } from "./modules/positions/positions.module";
import { SuppliesModule } from "./modules/supplies/supplies.module";
import { FilterOptionsModule } from "./modules/filter-options/filter-options.module";
import { IdempotencyModule } from "./modules/idempotency/idempotency.module";
import { PublicIntakeModule } from "./modules/public-intake/public-intake.module";
import { MaintenanceModule } from "./modules/maintenance/maintenance.module";
import { AppController } from "./app.controller";

import { PaymentsModule } from "./modules/payments/payments.module";
import { RateLimitGuard } from "./common/guards/rate-limit.guard";

@Module({
  controllers: [AppController],
  imports: [
    AppConfigModule,
    DatabaseModule,
    MailModule,
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      // In memory. src/graphql/schema.gql comes from `npm run schema:generate`.
      autoSchemaFile: true,
      sortSchema: true,
      playground: true,
      context: ({ req, res }) => ({ req, res }),
      formatError: formatGraphqlError,
    }),
    AuthModule,
    UsersModule,
    CustomersModule,
    EmployeesModule,
    LeadsModule,
    ContractsModule,
    CompanyProfileModule,
    BudgetsModule,
    PdfGeneratorModule,
    SignatureModule,
    EventsModule,
    PositionsModule,
    SuppliesModule,
    FilterOptionsModule,
    PaymentsModule,
    PublicIntakeModule,
    IdempotencyModule,
    MaintenanceModule,
  ],
  providers: [
    RateLimitGuard,
    RequestInfoInterceptor,
    { provide: APP_PIPE, useClass: InputValidationPipe },
  ],
})
export class AppModule {}
