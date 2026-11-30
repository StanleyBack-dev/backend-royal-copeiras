import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { UserEntity } from "../../users/entities/user.entity";
import { IdempotencyKeyStatus } from "../enums/idempotency-key-status.enum";

@Entity("tb_idempotency_keys")
@Index(
  "uq_idempotency_keys_user_scope_key",
  ["idUsers", "scope", "idempotencyKey"],
  { unique: true },
)
@Index("idx_idempotency_keys_expires_at", ["expiresAt"])
export class IdempotencyKeyEntity {
  @PrimaryGeneratedColumn("uuid", { name: "idtb_idempotency_keys" })
  idIdempotencyKeys!: string;

  @ManyToOne(() => UserEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "idtb_users" })
  user!: UserEntity;

  @Column({ name: "idtb_users", type: "uuid" })
  idUsers!: string;

  @Column({ name: "scope", type: "varchar", length: 80 })
  scope!: string;

  @Column({ name: "idempotency_key", type: "varchar", length: 120 })
  idempotencyKey!: string;

  @Column({ name: "request_fingerprint", type: "varchar", length: 64 })
  requestFingerprint!: string;

  @Column({ name: "status", type: "varchar", length: 20 })
  status!: IdempotencyKeyStatus;

  @Column({ name: "response_body", type: "jsonb", nullable: true })
  responseBody?: unknown;

  @Column({ name: "lock_token", type: "uuid", nullable: true })
  lockToken?: string | null;

  @Column({ name: "locked_until", type: "timestamp", nullable: true })
  lockedUntil?: Date | null;

  @Column({ name: "attempts", type: "int", default: 1 })
  attempts!: number;

  @Column({ name: "expires_at", type: "timestamp" })
  expiresAt!: Date;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}
