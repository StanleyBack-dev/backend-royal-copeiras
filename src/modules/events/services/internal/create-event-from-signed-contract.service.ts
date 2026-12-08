import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";
import { ContractsEntity } from "../../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../../contracts/enums/contract-status.enum";
import { BudgetsEntity } from "../../../budgets/entities/budgets.entity";
import { BudgetItemType } from "../../../budgets/enums/budget-item-type.enum";
import { EventEntity } from "../../entities/event.entity";
import { EventStatus } from "../../enums/event-status.enum";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";

@Injectable()
export class CreateEventFromSignedContractService {
  constructor(
    @InjectRepository(EventEntity)
    private readonly eventsRepository: Repository<EventEntity>,
    @InjectRepository(EventAssignmentEntity)
    private readonly eventAssignmentsRepository: Repository<EventAssignmentEntity>,
    @InjectRepository(ContractsEntity)
    private readonly contractsRepository: Repository<ContractsEntity>,
    @InjectRepository(BudgetsEntity)
    private readonly budgetsRepository: Repository<BudgetsEntity>,
  ) {}

  async execute(
    contractId: string,
    manager?: EntityManager,
  ): Promise<EventEntity | null> {
    const eventsRepo = manager
      ? manager.getRepository(EventEntity)
      : this.eventsRepository;
    const eventAssignmentsRepo = manager
      ? manager.getRepository(EventAssignmentEntity)
      : this.eventAssignmentsRepository;
    const contractsRepo = manager
      ? manager.getRepository(ContractsEntity)
      : this.contractsRepository;
    const budgetsRepo = manager
      ? manager.getRepository(BudgetsEntity)
      : this.budgetsRepository;

    const existing = await eventsRepo.findOne({
      where: { idContracts: contractId },
    });
    if (existing) {
      const contract = await contractsRepo.findOne({
        where: { idContracts: contractId },
      });
      let shouldPersist = false;

      if (!existing.eventNumber) {
        existing.eventNumber = await this.generateEventNumber(eventsRepo);
        shouldPersist = true;
      }

      if (contract && existing.idCustomers !== contract.idCustomers) {
        existing.idCustomers = contract.idCustomers;
        shouldPersist = true;
      }

      if (shouldPersist) {
        await eventsRepo.save(existing);
      }

      return existing;
    }

    const contract = await contractsRepo.findOne({
      where: { idContracts: contractId },
    });

    if (
      !contract ||
      ![
        ContractStatus.SIGNED,
        ContractStatus.CLOSED_WITHOUT_SIGNATURE,
      ].includes(contract.status)
    ) {
      return null;
    }

    const budget = await budgetsRepo.findOne({
      where: { idBudgets: contract.idBudgets },
      relations: { items: { position: true } },
    });

    if (!budget) {
      return null;
    }

    const eventNumber = await this.generateEventNumber(eventsRepo);

    const createdEvent = await eventsRepo.save(
      eventsRepo.create({
        eventNumber,
        idUsers: contract.idUsers,
        idContracts: contract.idContracts,
        idBudgets: contract.idBudgets,
        idLeads: contract.idLeads,
        idCustomers: contract.idCustomers,
        status: EventStatus.SCHEDULED,
        overtimeMinutes: 0,
      }),
    );

    const assignments: EventAssignmentEntity[] = [];
    // Only staffing lines need people on the event: material/consumable lines
    // (SUPPLY), lines without a position (e.g. extra hours) and positions that
    // are not people are billed to the client but never get a slot.
    const sortedItems = (budget.items ?? [])
      .filter(
        (item) =>
          item.itemType !== BudgetItemType.SUPPLY &&
          item.position?.allocatesStaff === true,
      )
      .sort((left, right) => left.sortOrder - right.sortOrder);

    for (const item of sortedItems) {
      const quantity =
        Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 1;
      for (let index = 0; index < quantity; index += 1) {
        assignments.push(
          eventAssignmentsRepo.create({
            idEvents: createdEvent.idEvents,
            idBudgetItems: item.idBudgetItems,
            allocationIndex: index + 1,
            employeePayment: 0,
            isActive: true,
          }),
        );
      }
    }

    if (assignments.length > 0) {
      await eventAssignmentsRepo.save(assignments);
    }

    return createdEvent;
  }

  private async generateEventNumber(
    eventsRepo: Repository<EventEntity>,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `EVT-${year}`;

    // Held until the transaction ends, so two contracts activated together
    // never pick the same number. The highest one is used, not the count: a
    // removed event would make the count repeat a number that exists.
    await eventsRepo.query(
      `SELECT pg_advisory_xact_lock(hashtext('tb_events.event_number'))`,
    );
    const [{ last }]: Array<{ last: number }> = await eventsRepo.query(
      `
        SELECT COALESCE(MAX(split_part(event_number, '-', 3)::int), 0) AS last
        FROM tb_events
        WHERE event_number ~ $1
      `,
      [`^${prefix}-[0-9]+$`],
    );

    const sequence = String(last + 1).padStart(5, "0");
    return `${prefix}-${sequence}`;
  }
}
