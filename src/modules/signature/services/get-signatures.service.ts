import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Brackets, Repository, SelectQueryBuilder } from "typeorm";
import { PaginatedResult } from "../../../common/responses/interfaces/response.interface";
import {
  calculateHasNextPage,
  calculateTotalPages,
  resolvePagination,
} from "../../../common/responses/helpers/pagination.helper";
import { AuthPermission } from "../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { CustomersEntity } from "../../customers/entities/customers.entity";
import { SignatureEntity } from "../entities/signature.entity";
import { GetSignaturesInputDto } from "../dtos/get-signatures-input.dto";
import { GetSignaturesResponseDto } from "../dtos/get-signatures-response.dto";

@Injectable()
export class GetSignaturesService {
  constructor(
    @InjectRepository(SignatureEntity)
    private readonly signaturesRepository: Repository<SignatureEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  /**
   * Pages by contract, not by signer: the signers of a contract are updated at
   * different times, so paging them one by one would split the contract. The
   * filters choose the contracts and every signer of those is returned.
   */
  async findAll(
    userId: string,
    input?: GetSignaturesInputDto,
  ): Promise<PaginatedResult<GetSignaturesResponseDto>> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.READ_BUDGETS,
    );

    const { page, limit, skip } = resolvePagination(input?.page, input?.limit);

    const total = await this.countContracts(input);
    const contractIds = await this.findContractIds(skip, limit, input);
    const items = await this.findSigners(contractIds);

    return {
      items: items.map(GetSignaturesResponseDto.fromEntity),
      total,
      currentPage: page,
      limit,
      totalPages: calculateTotalPages(limit, total),
      hasNextPage: calculateHasNextPage(page, limit, total),
    };
  }

  private async countContracts(input?: GetSignaturesInputDto): Promise<number> {
    const row = await this.filteredQuery(input)
      .select("COUNT(DISTINCT signature.idContracts)", "total")
      .getRawOne<{ total: string }>();

    return Number(row?.total ?? 0);
  }

  private async findContractIds(
    skip: number,
    limit: number,
    input?: GetSignaturesInputDto,
  ): Promise<string[]> {
    const rows = await this.filteredQuery(input)
      .select("signature.idContracts", "idContracts")
      .groupBy("signature.idContracts")
      .orderBy("MAX(signature.updatedAt)", "DESC")
      .addOrderBy("signature.idContracts", "ASC")
      .offset(skip)
      .limit(limit)
      .getRawMany<{ idContracts: string }>();

    return rows.map((row) => row.idContracts);
  }

  private async findSigners(contractIds: string[]): Promise<SignatureEntity[]> {
    if (contractIds.length === 0) return [];

    const signers = await this.signaturesRepository
      .createQueryBuilder("signature")
      .leftJoinAndSelect("signature.contract", "contract")
      .leftJoinAndSelect("contract.customer", "customer")
      .leftJoinAndSelect("contract.lead", "lead")
      .where("signature.idContracts IN (:...contractIds)", { contractIds })
      .orderBy("signature.updatedAt", "DESC")
      .addOrderBy("signature.idSignatures", "ASC")
      .getMany();

    // The sort is stable: inside a contract, the latest signer stays first.
    const position = new Map(contractIds.map((id, index) => [id, index]));
    return signers.sort(
      (a, b) =>
        (position.get(a.idContracts) ?? 0) - (position.get(b.idContracts) ?? 0),
    );
  }

  private filteredQuery(
    input?: GetSignaturesInputDto,
  ): SelectQueryBuilder<SignatureEntity> {
    const query = this.signaturesRepository
      .createQueryBuilder("signature")
      .leftJoin("signature.contract", "contract")
      .leftJoin("contract.lead", "lead");

    if (input?.idContracts) {
      query.andWhere("signature.idContracts = :idContracts", {
        idContracts: input.idContracts,
      });
    }

    if (input?.idCustomers) {
      // A contract only gets its customer when it is signed: the ones still
      // pending are found by the document of their lead.
      const customerDocument = query
        .subQuery()
        .select("wanted.document")
        .from(CustomersEntity, "wanted")
        .where("wanted.idCustomers = :idCustomers")
        .getQuery();

      query.andWhere(
        new Brackets((qb) => {
          qb.where("contract.idCustomers = :idCustomers").orWhere(
            `lead.document = ${customerDocument}`,
          );
        }),
        { idCustomers: input.idCustomers },
      );
    }

    if (input?.status) {
      query.andWhere("signature.status = :status", { status: input.status });
    }

    if (input?.contractStatus) {
      query.andWhere("contract.status = :contractStatus", {
        contractStatus: input.contractStatus,
      });
    }

    return query;
  }
}
