import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";

@Entity("tb_signature_webhook_events")
@Index("uq_signature_webhook_events_delivery", ["deliveryKey"], {
  unique: true,
})
@Index("idx_signature_webhook_events_envelope", ["envelopeId"])
export class SignatureWebhookEventEntity {
  @PrimaryGeneratedColumn("uuid", { name: "idtb_signature_webhook_events" })
  idSignatureWebhookEvents!: string;

  @Column({ name: "delivery_key", type: "varchar", length: 200 })
  deliveryKey!: string;

  @Column({ name: "event_name", type: "varchar", length: 80 })
  eventName!: string;

  @Column({ name: "envelope_id", type: "varchar", length: 120, nullable: true })
  envelopeId?: string | null;

  @Column({ name: "payload", type: "jsonb" })
  payload!: unknown;

  @Column({ name: "status", type: "varchar", length: 20 })
  status!: WebhookEventStatus;

  @Column({ name: "attempts", type: "int", default: 1 })
  attempts!: number;

  @Column({ name: "last_error", type: "text", nullable: true })
  lastError?: string | null;

  @Column({ name: "processed_at", type: "timestamp", nullable: true })
  processedAt?: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}
