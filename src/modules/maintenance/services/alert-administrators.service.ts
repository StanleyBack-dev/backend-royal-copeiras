import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { WorkflowFailureEmailService } from "../../mails/services/workflow-failure-email.service";
import { UserEntity } from "../../users/entities/user.entity";
import { UserGroup } from "../../users/enums/user-group.enum";
import { WorkflowFailure } from "../interfaces/workflow-failure.interface";

@Injectable()
export class AlertAdministratorsService {
  private readonly logger = new Logger(AlertAdministratorsService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly email: WorkflowFailureEmailService,
  ) {}

  /** One address that fails does not keep the others from being told. */
  async execute(failure: WorkflowFailure): Promise<{ notified: number }> {
    const administrators = await this.users.find({
      where: { group: UserGroup.ADMIN_MASTER, status: true },
    });

    let notified = 0;
    for (const { name, email } of administrators) {
      try {
        await this.email.send({ name, email }, failure);
        notified += 1;
      } catch (error) {
        this.logger.error(
          "An administrator could not be alerted",
          (error as Error | undefined)?.stack,
        );
      }
    }
    return { notified };
  }
}
