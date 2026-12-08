import { Repository } from "typeorm";
import { PositionsEntity } from "../entities/positions.entity";
import { CreatePositionsValidator } from "../validators/create/create-positions.validator";
import { UpdatePositionsValidator } from "../validators/update/update-positions.validator";

function makeRepo(found: PositionsEntity | null) {
  return {
    findOne: jest.fn().mockResolvedValue(found),
    create: jest.fn((data: Partial<PositionsEntity>) => data),
    save: jest.fn((data: PositionsEntity) => Promise.resolve(data)),
  } as unknown as jest.Mocked<Repository<PositionsEntity>>;
}

describe("positions validators: allocatesStaff", () => {
  it("creates a position with the given allocatesStaff", async () => {
    const repo = makeRepo(null);

    const created = await CreatePositionsValidator.validateAndCreate(
      "user-1",
      { name: "Kits de banheiro", isActive: true, allocatesStaff: false },
      repo,
    );

    expect(created.allocatesStaff).toBe(false);
  });

  it("updates allocatesStaff when it is given", async () => {
    const record = Object.assign(new PositionsEntity(), {
      idPositions: "position-1",
      allocatesStaff: true,
    });
    const repo = makeRepo(record);

    const updated = await UpdatePositionsValidator.validateAndUpdate(
      { idPositions: "position-1", allocatesStaff: false },
      repo,
    );

    expect(updated.allocatesStaff).toBe(false);
  });

  it("keeps allocatesStaff when it is not given", async () => {
    const record = Object.assign(new PositionsEntity(), {
      idPositions: "position-1",
      allocatesStaff: false,
    });
    const repo = makeRepo(record);

    const updated = await UpdatePositionsValidator.validateAndUpdate(
      { idPositions: "position-1", isActive: true },
      repo,
    );

    expect(updated.allocatesStaff).toBe(false);
    expect(updated.isActive).toBe(true);
  });
});
