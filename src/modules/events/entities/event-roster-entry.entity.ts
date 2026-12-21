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
import { EventEntity } from "./event.entity";
import { BudgetItemsEntity } from "../../budgets/entities/budget-items.entity";
import { EmployeesEntity } from "../../employees/entities/employees.entity";
import { EventRosterStatus } from "../enums/event-roster-status.enum";

/**
 * One person on the pre-event roster: who is expected to work a staffing line
 * (position + event day) before the paid allocation slots are filled.
 * `event_date_index` copies the line's day so the database itself keeps one
 * roster entry per employee per event day.
 *
 * The copy is safe because budget lines change only while the budget is a
 * draft (they are deleted and recreated, which cascades to the roster). If
 * lines of an approved budget ever become editable, keep this column in step
 * with `tb_budget_items.event_date_index`.
 */
@Entity("tb_event_roster_entries")
@Index(
  "uq_event_roster_employee_day",
  ["idEvents", "idEmployees", "eventDateIndex"],
  {
    unique: true,
  },
)
@Index("idx_event_roster_employee", ["idEmployees"])
@Index("idx_event_roster_budget_item", ["idBudgetItems"])
export class EventRosterEntryEntity {
  @PrimaryGeneratedColumn("uuid", { name: "idtb_event_roster_entries" })
  idEventRosterEntries!: string;

  @ManyToOne(() => EventEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "idtb_events" })
  event!: EventEntity;

  @Column({ name: "idtb_events", type: "uuid" })
  idEvents!: string;

  @ManyToOne(() => BudgetItemsEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "idtb_budget_items" })
  budgetItem!: BudgetItemsEntity;

  @Column({ name: "idtb_budget_items", type: "uuid" })
  idBudgetItems!: string;

  @ManyToOne(() => EmployeesEntity, { onDelete: "CASCADE" })
  @JoinColumn({ name: "idtb_employees" })
  employee!: EmployeesEntity;

  @Column({ name: "idtb_employees", type: "uuid" })
  idEmployees!: string;

  @Column({ name: "event_date_index", type: "int", default: 0 })
  eventDateIndex!: number;

  @Column({
    name: "status",
    type: "enum",
    enum: EventRosterStatus,
    enumName: "tb_event_roster_entries_status_enum",
    default: EventRosterStatus.INVITED,
  })
  status!: EventRosterStatus;

  @Column({ name: "is_reserve", type: "boolean", default: false })
  isReserve!: boolean;

  @Column({ name: "notes", type: "text", nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamp" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamp" })
  updatedAt!: Date;
}
