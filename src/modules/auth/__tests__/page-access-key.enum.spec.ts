import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import {
  ALL_PAGE_ACCESS_KEYS,
  PageAccessKey,
} from "../enums/page-access-key.enum";

const MIGRATIONS_DIR = join(__dirname, "../../../database/migrations");

/** In the database enum since it was created, before the migrations. */
const ORIGINAL_KEYS: PageAccessKey[] = [
  PageAccessKey.DASHBOARD,
  PageAccessKey.LEADS,
  PageAccessKey.BUDGETS,
  PageAccessKey.CONTRACTS,
  PageAccessKey.CLIENTS,
  PageAccessKey.EMPLOYEES,
  PageAccessKey.USERS,
  PageAccessKey.EVENTS,
];

describe("PageAccessKey", () => {
  const migrations = readdirSync(MIGRATIONS_DIR)
    .map((file) => readFileSync(join(MIGRATIONS_DIR, file), "utf8"))
    .filter((migration) =>
      migration.includes("tb_user_page_access_page_key_enum"),
    );

  it.each(ALL_PAGE_ACCESS_KEYS.filter((key) => !ORIGINAL_KEYS.includes(key)))(
    "should have a migration adding %s to the database enum",
    (key) => {
      expect(
        migrations.some((migration) =>
          migration.includes(`ADD VALUE '${key}'`),
        ),
      ).toBe(true);
    },
  );
});
