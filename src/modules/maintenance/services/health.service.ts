import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { HealthReport } from "../interfaces/health-report.interface";

/** What a deploy needs to know: an unreachable database throws (500). */
@Injectable()
export class HealthService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async check(): Promise<HealthReport> {
    // By the 14 digits that end the name. TypeORM keeps only the last 13 of them
    // in "timestamp", so an old 13-digit migration would look like the newest.
    const rows: Array<{ name: string }> = await this.dataSource.query(
      `SELECT name FROM migrations
       ORDER BY substring(name from '[0-9]{14}$') DESC NULLS LAST LIMIT 1`,
    );

    return { lastMigration: rows[0]?.name ?? null };
  }
}
