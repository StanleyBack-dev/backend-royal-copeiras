import { Repository } from "typeorm";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { GetSignaturesService } from "../services/get-signatures.service";

const signer = (idSignatures: string, idContracts: string) =>
  Object.assign(new SignatureEntity(), {
    idSignatures,
    idContracts,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-01T10:00:00Z"),
  });

const buildQuery = (results: Record<string, jest.Mock>) => {
  const query: Record<string, jest.Mock> = { ...results };
  for (const method of [
    "leftJoin",
    "leftJoinAndSelect",
    "select",
    "where",
    "andWhere",
    "groupBy",
    "orderBy",
    "addOrderBy",
    "offset",
    "limit",
  ]) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  return query;
};

describe("GetSignaturesService", () => {
  const setup = (total: string, ids: string[], signers: SignatureEntity[]) => {
    const count = buildQuery({
      getRawOne: jest.fn().mockResolvedValue({ total }),
    });
    const contracts = buildQuery({
      getRawMany: jest
        .fn()
        .mockResolvedValue(ids.map((idContracts) => ({ idContracts }))),
    });
    const rows = buildQuery({ getMany: jest.fn().mockResolvedValue(signers) });
    const createQueryBuilder = jest
      .fn()
      .mockReturnValueOnce(count)
      .mockReturnValueOnce(contracts)
      .mockReturnValueOnce(rows);
    const service = new GetSignaturesService(
      { createQueryBuilder } as unknown as Repository<SignatureEntity>,
      {
        assertPermissionForUserId: jest.fn(),
      } as unknown as AuthorizationService,
    );
    return { service, count, contracts, rows, createQueryBuilder };
  };

  it("pages by contract and keeps the signers of each one together", async () => {
    const { service, contracts, rows } = setup(
      "3",
      ["a", "b"],
      [
        signer("b1", "b"),
        signer("a1", "a"),
        signer("b2", "b"),
        signer("a2", "a"),
      ],
    );

    const result = await service.findAll("user", { page: 1, limit: 2 });

    expect(result.items.map((item) => item.idSignatures)).toEqual([
      "a1",
      "a2",
      "b1",
      "b2",
    ]);
    expect(result).toMatchObject({
      total: 3,
      totalPages: 2,
      hasNextPage: true,
    });
    expect(contracts.offset).toHaveBeenCalledWith(0);
    expect(contracts.limit).toHaveBeenCalledWith(2);
    expect(rows.limit).not.toHaveBeenCalled();
  });

  it("filters the contracts by status, not the signers shown", async () => {
    const { service, count, contracts, rows } = setup(
      "1",
      ["a"],
      [signer("a1", "a"), signer("a2", "a")],
    );

    const result = await service.findAll("user", {
      status: SignatureStatus.PENDING,
    });

    for (const query of [count, contracts]) {
      expect(query.andWhere).toHaveBeenCalledWith(
        "signature.status = :status",
        { status: SignatureStatus.PENDING },
      );
    }
    expect(rows.andWhere).not.toHaveBeenCalled();
    expect(result.items).toHaveLength(2);
  });

  it("filters the contracts by their own status", async () => {
    const { service, count, contracts, rows } = setup(
      "1",
      ["a"],
      [signer("a1", "a")],
    );

    await service.findAll("user", {
      contractStatus: ContractStatus.PENDING_SIGNATURE,
    });

    for (const query of [count, contracts]) {
      expect(query.andWhere).toHaveBeenCalledWith(
        "contract.status = :contractStatus",
        { contractStatus: ContractStatus.PENDING_SIGNATURE },
      );
    }
    expect(rows.andWhere).not.toHaveBeenCalled();
  });

  it("does not look for signers when no contract matches", async () => {
    const { service, createQueryBuilder } = setup("0", [], []);

    const result = await service.findAll("user");

    expect(result).toMatchObject({ items: [], total: 0, totalPages: 0 });
    expect(createQueryBuilder).toHaveBeenCalledTimes(2);
  });
});
