import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { GetListFilterOptionsResolver } from "./resolvers/get-list-filter-options.resolver";
import { GetListFilterOptionsService } from "./services/get-list-filter-options.service";

@Module({
  imports: [AuthModule],
  providers: [GetListFilterOptionsService, GetListFilterOptionsResolver],
})
export class FilterOptionsModule {}
