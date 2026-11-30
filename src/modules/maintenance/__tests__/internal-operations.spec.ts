import { Repository } from "typeorm";
import { CronSecretGuard } from "../../../common/guards/cron-secret.guard";
import { SendMailCommand } from "../../mails/contracts/send-mail.command";
import { WorkflowFailureEmailService } from "../../mails/services/workflow-failure-email.service";
import { UserEntity } from "../../users/entities/user.entity";
import { InternalOperationsController } from "../controllers/internal-operations.controller";
import { AlertAdministratorsService } from "../services/alert-administrators.service";
import { HealthService } from "../services/health.service";

const runUrl = "https://github.com/owner/repo/actions/runs/123";

describe("Internal operations routes", () => {
  const sent: SendMailCommand[] = [];
  const send = jest.fn((command: SendMailCommand) => {
    sent.push(command);
    return Promise.resolve();
  });
  const find = jest.fn();
  const controller = new InternalOperationsController(
    {} as HealthService,
    new AlertAdministratorsService(
      { find } as unknown as Repository<UserEntity>,
      new WorkflowFailureEmailService({ send }),
    ),
  );

  beforeEach(() => {
    sent.length = 0;
    find.mockResolvedValue([
      { name: "A", email: "a@example.com" },
      { name: "B", email: "b@example.com" },
    ]);
  });

  it("are guarded as a whole", () => {
    expect(
      Reflect.getMetadata("__guards__", InternalOperationsController),
    ).toEqual([CronSecretGuard]);
  });

  it("tell every active ADMIN_MASTER", async () => {
    const result = await controller.workflowFailed({
      repository: "owner/repo",
      workflow: "Deploy",
      job: "deploy",
      branch: "master",
      runUrl,
    });

    expect(result).toEqual({ notified: 2 });
    expect(find).toHaveBeenCalledWith({
      where: { group: "ADMIN_MASTER", status: true },
    });
    expect(sent.map((command) => command.to.email)).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
    expect(sent[0].subject).toBe("Falha no GitHub Actions: Deploy");
    expect(sent[0].html).toContain(runUrl);
    expect(sent[0].text).toContain("Branch: master");
  });

  it("do not let one address keep the others from being told", async () => {
    send.mockRejectedValueOnce(new Error("bounce"));
    expect(await controller.workflowFailed({ workflow: "x" })).toEqual({
      notified: 1,
    });
  });

  it.each([
    "https://evil.example/actions/runs/1",
    "https://github.com/owner/repo/actions/runs/1?x=<script>",
    "https://github.com.evil.example/o/r/actions/runs/1",
    "javascript:alert(1)",
  ])("never link to %s", async (link) => {
    await controller.workflowFailed({
      workflow: "<img src=x onerror=1>\n".repeat(20),
      runUrl: link,
    });

    expect(sent[0].html).not.toContain(link);
    expect(sent[0].html).not.toContain("<img");
    expect(sent[0].subject).not.toContain("\n");
    expect(sent[0].subject.length).toBeLessThan(160);
  });

  it.each([undefined, null, "text", []])(
    "accept a body of %p",
    async (body) => {
      await expect(controller.workflowFailed(body)).resolves.toEqual({
        notified: 2,
      });
    },
  );
});
