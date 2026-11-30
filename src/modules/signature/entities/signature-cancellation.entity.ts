import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { CancellationStatus } from "../enums/cancellation-status.enum";

/** An envelope that must stop existing at the provider. */
@Entity("tb_signature_cancellations")
@Index("uq_signature_cancellations_envelope", ["envelopeId"], { unique: true })
@Index("idx_signature_cancellations_due", ["nextAttemptAt"], {
  where: "status = 'PENDING'",
})
export class SignatureCancellationEntity {
  @PrimaryGeneratedColumn("uuid", { name: "idtb_signature_cancellations" })
  idSignatureCancellations!: string;

  @Column({ name: "envelope_id", type: "varchar", length: 120 })
  envelopeId!: string;

  @Column({
    name: "status",
    type: "varchar",
    length: 20,
    default: CancellationStatus.PENDING,
  })
  status!: CancellationStatus;

  @Column({ name: "attempts", type: "int", default: 0 })
  attempts!: number;

  @Column({
    name: "next_attempt_at",
    type: "timestamp",
    default: () => "now()",
  })
  nextAttemptAt!: Date;

  @Column({ name: "last_error", type: "text", nullable: true })
  lastError?: string | null;

  @Column({ name: "done_at", type: "timestamp", nullable: true })
  doneAt?: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}
