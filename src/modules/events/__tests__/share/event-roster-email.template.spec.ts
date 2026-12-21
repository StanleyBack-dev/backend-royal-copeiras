import { buildEventRosterEmail } from "../../../mails/templates/operations/event-roster-email.template";

describe("buildEventRosterEmail", () => {
  const base = {
    eventNumber: "EVT-1",
    customerName: "Ana <script>",
    days: [
      {
        label: "Domingo, 05/09/2027",
        time: "16:00 às 23:00",
        location: "Espaço",
        positions: [
          {
            label: "Copeira",
            people: [
              { name: "Bia", isReserve: false, confirmed: true },
              { name: "Carla", isReserve: true, confirmed: false },
            ],
          },
        ],
      },
    ],
  };

  it("escapes names and lists the team", () => {
    const email = buildEventRosterEmail(base);

    expect(email.subject).toBe(
      "Equipe do evento EVT-1 — Ana <script> (Domingo, 05/09/2027)",
    );
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("Ana &lt;script&gt;");
    expect(email.text).toContain("  - Carla (reserva, a confirmar)");
    expect(email.text).toContain("Horário: 16:00 às 23:00");
  });

  it("greets a listed employee and highlights their role", () => {
    const email = buildEventRosterEmail({
      ...base,
      recipientName: "Bia",
      recipientRoles: ["Copeira — Domingo, 05/09/2027"],
    });

    expect(email.html).toContain("Olá, Bia!");
    expect(email.html).toContain("Você está na lista como");
    expect(email.text).toContain("  - Copeira — Domingo, 05/09/2027");
  });
});
