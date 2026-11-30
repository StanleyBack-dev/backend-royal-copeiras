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
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { SignatureRequestStep } from "../enums/signature-request-step.enum";

@Entity("tb_signature_requests")
@Index("uq_signature_requests_active_contract", ["idContracts"], {
  unique: true,
  where: "is_active",
})
@Index("idx_signature_requests_envelope", ["envelopeId"])
export class SignatureRequestEntity {
  @PrimaryGeneratedColumn("uuid", { name: "idtb_signature_requests" })
  idSignatureRequests!: string;

  @ManyToOne(() => ContractsEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "idtb_contracts" })
  contract!: ContractsEntity;

  @Column({ name: "idtb_contracts", type: "uuid" })
  idContracts!: string;

  @Column({ name: "provider", type: "varchar", length: 80 })
  provider!: string;

  @Column({ name: "content_hash", type: "varchar", length: 64 })
  contentHash!: string;

  @Column({ name: "step", type: "varchar", length: 30 })
  step!: SignatureRequestStep;

  @Column({
    name: "envelope_id",
    type: "varchar",
    length: 120,
    nullable: true,
  })
  envelopeId?: string | null;

  @Column({ name: "signer_ids", type: "jsonb", nullable: true })
  signerIds?: string[] | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @Column({ name: "lock_token", type: "uuid", nullable: true })
  lockToken?: string | null;

  @Column({ name: "locked_until", type: "timestamp", nullable: true })
  lockedUntil?: Date | null;

  @Column({ name: "attempts", type: "int", default: 1 })
  attempts!: number;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}
