import { normalizeLeadInput } from "../../validators/base/normalize-lead-input.util";

describe("normalizeLeadInput", () => {
  it("should write the lead as it goes in the documents", () => {
    expect(
      normalizeLeadInput({
        name: "MARIA DA SILVA",
        email: " MARIA@Example.com ",
        addressStreet: "RUA DAS FLORES",
        addressCity: "são paulo",
        addressState: "sp",
        notes: "LIGAR ANTES",
      }),
    ).toEqual({
      name: "Maria da Silva",
      email: "maria@example.com",
      addressStreet: "Rua das Flores",
      addressCity: "São Paulo",
      addressState: "SP",
      notes: "LIGAR ANTES",
    });
  });

  it("should leave alone the fields that did not come or were emptied", () => {
    expect(normalizeLeadInput({ idLeads: "1", legalName: "" })).toEqual({
      idLeads: "1",
      legalName: "",
    });
  });
});
