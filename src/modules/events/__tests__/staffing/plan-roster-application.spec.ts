import {
  planRosterApplication,
  type RosterApplicationHolder,
  type RosterApplicationSlot,
} from "../../validators/staffing/plan-roster-application";

function slot(
  idEventAssignments: string,
  overrides: Partial<RosterApplicationSlot> = {},
): RosterApplicationSlot {
  return {
    idEventAssignments,
    idBudgetItems: "copeira",
    eventDateIndex: 0,
    allocationIndex: 1,
    idEmployees: null,
    ...overrides,
  };
}

function holder(
  idEmployees: string,
  overrides: Partial<RosterApplicationHolder> = {},
): RosterApplicationHolder {
  return {
    idBudgetItems: "copeira",
    idEmployees,
    eventDateIndex: 0,
    createdAt: new Date("2026-12-21T10:00:00Z"),
    employeeActive: true,
    ...overrides,
  };
}

describe("planRosterApplication", () => {
  it("fills the lowest empty slots of the position, in the order added", () => {
    const plan = planRosterApplication(
      [
        slot("s2", { allocationIndex: 2 }),
        slot("s1", { allocationIndex: 1 }),
        slot("s3", { allocationIndex: 3 }),
      ],
      [
        holder("late", { createdAt: new Date("2026-12-21T12:00:00Z") }),
        holder("early"),
      ],
    );

    expect(plan.fills).toEqual([
      { idEventAssignments: "s1", idEmployees: "early" },
      { idEventAssignments: "s2", idEmployees: "late" },
    ]);
    expect(plan.openSlots).toBe(1);
  });

  it("keeps filled slots and skips people already in a slot that day", () => {
    const plan = planRosterApplication(
      [
        slot("taken", { idEmployees: "maria" }),
        slot("free", { allocationIndex: 2 }),
        slot("other-line", { idBudgetItems: "garcom", idEmployees: "ana" }),
      ],
      [holder("maria"), holder("ana")],
    );

    expect(plan.fills).toEqual([]);
    expect(plan.alreadyInSlots).toBe(2);
    expect(plan.openSlots).toBe(1);
  });

  it("counts holders without a free slot and inactive employees", () => {
    const plan = planRosterApplication(
      [slot("only")],
      [
        holder("first"),
        holder("second", { createdAt: new Date("2026-12-21T11:00:00Z") }),
        holder("gone", { employeeActive: false }),
      ],
    );

    expect(plan.fills).toEqual([
      { idEventAssignments: "only", idEmployees: "first" },
    ]);
    expect(plan.withoutSlot).toBe(1);
    expect(plan.skippedInactive).toBe(1);
    expect(plan.openSlots).toBe(0);
  });

  it("lets the same person fill a slot on another day", () => {
    const plan = planRosterApplication(
      [
        slot("day0", { idEmployees: "maria" }),
        slot("day1", { idBudgetItems: "copeira-d1", eventDateIndex: 1 }),
      ],
      [holder("maria", { idBudgetItems: "copeira-d1", eventDateIndex: 1 })],
    );

    expect(plan.fills).toEqual([
      { idEventAssignments: "day1", idEmployees: "maria" },
    ]);
  });

  it("is harmless when applied again", () => {
    const slots = [slot("s1"), slot("s2", { allocationIndex: 2 })];
    const holders = [holder("a"), holder("b")];
    const first = planRosterApplication(slots, holders);
    const filled = slots.map((item) => ({
      ...item,
      idEmployees:
        first.fills.find(
          (fill) => fill.idEventAssignments === item.idEventAssignments,
        )?.idEmployees ?? null,
    }));

    const second = planRosterApplication(filled, holders);

    expect(second.fills).toEqual([]);
    expect(second.alreadyInSlots).toBe(2);
  });
});
