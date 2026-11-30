import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdempotencyKeyEntity } from "./entities/idempotency-key.entity";
import { IdempotencyKeyStoreService } from "./services/idempotency-key-store.service";
import { IdempotencyService } from "./services/idempotency.service";

@Module({
  imports: [TypeOrmModule.forFeature([IdempotencyKeyEntity])],
  providers: [IdempotencyKeyStoreService, IdempotencyService],
  exports: [IdempotencyService, IdempotencyKeyStoreService],
})
export class IdempotencyModule {}
