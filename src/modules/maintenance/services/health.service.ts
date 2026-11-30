import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { HealthReport } from "../interfaces/health-report.interface";

/** What a deploy needs to know: an unreachable database throws (500). */
@Injectable()
export class HealthService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async check(): Promise<HealthReport> {
    const rows: Array<{ name: string }> = await this.dataSource.query(
      `SELECT name FROM migrations ORDER BY timestamp DESC LIMIT 1`,
    );

    return { lastMigration: rows[0]?.name ?? null };
  }
}
