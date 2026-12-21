/** A paid allocation slot, as far as applying the roster cares. */
export interface RosterApplicationSlot {
  idEventAssignments: string;
  idBudgetItems: string;
  eventDateIndex: number;
  allocationIndex: number;
  idEmployees?: string | null;
}

/** A confirmed holder of the roster. */
export interface RosterApplicationHolder {
  idBudgetItems: string;
  idEmployees: string;
  eventDateIndex: number;
  createdAt: Date;
  employeeActive: boolean;
}

export interface RosterApplicationPlan {
  fills: Array<{ idEventAssignments: string; idEmployees: string }>;
  /** Holders already in a slot of that day: applying again changes nothing. */
  alreadyInSlots: number;
  /** Holders left out because their position has no free slot. */
  withoutSlot: number;
  /** Holders left out because the employee was deactivated meanwhile. */
  skippedInactive: number;
  /** Slots still empty after applying. */
  openSlots: number;
}

/**
 * Decides which confirmed holder goes to which empty slot: same position
 * (budget line), lowest slot number first, holders in the order they were
 * added. Filled slots are never touched and nobody gets two slots on one
 * day, so applying twice is harmless.
 */
export function planRosterApplication(
  slots: RosterApplicationSlot[],
  holders: RosterApplicationHolder[],
): RosterApplicationPlan {
  const occupied = new Set(
    slots
      .filter((slot) => slot.idEmployees)
      .map((slot) => `${slot.eventDateIndex}:${slot.idEmployees}`),
  );
  const freeByLine = new Map<string, RosterApplicationSlot[]>();
  for (const slot of [...slots].sort(
    (left, right) => left.allocationIndex - right.allocationIndex,
  )) {
    if (slot.idEmployees) continue;
    const free = freeByLine.get(slot.idBudgetItems) ?? [];
    free.push(slot);
    freeByLine.set(slot.idBudgetItems, free);
  }

  const plan: RosterApplicationPlan = {
    fills: [],
    alreadyInSlots: 0,
    withoutSlot: 0,
    skippedInactive: 0,
    openSlots: 0,
  };

  const ordered = [...holders].sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
  );
  for (const holder of ordered) {
    const dayKey = `${holder.eventDateIndex}:${holder.idEmployees}`;
    if (occupied.has(dayKey)) {
      plan.alreadyInSlots += 1;
      continue;
    }
    if (!holder.employeeActive) {
      plan.skippedInactive += 1;
      continue;
    }

    const slot = freeByLine.get(holder.idBudgetItems)?.shift();
    if (!slot) {
      plan.withoutSlot += 1;
      continue;
    }

    plan.fills.push({
      idEventAssignments: slot.idEventAssignments,
      idEmployees: holder.idEmployees,
    });
    occupied.add(dayKey);
  }

  plan.openSlots = [...freeByLine.values()].reduce(
    (sum, free) => sum + free.length,
    0,
  );
  return plan;
}
