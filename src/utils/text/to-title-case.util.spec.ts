import { toTitleCase } from "./to-title-case.util";

describe("toTitleCase", () => {
  it.each([
    ["MARIA DA SILVA E SOUZA", "Maria da Silva e Souza"],
    ["  josé   dos santos ", "José dos Santos"],
    ["ÂNGELA D'ÁVILA", "Ângela D'Ávila"],
    ["ana-maria", "Ana-Maria"],
    ["ROYAL COPEIRAS LTDA", "Royal Copeiras Ltda"],
    ["EXEMPLO EVENTOS ME", "Exemplo Eventos ME"],
    ["EXEMPLO S/A", "Exemplo S/A"],
    ["RUA XV DE NOVEMBRO, 12a", "Rua XV de Novembro, 12A"],
    ["PEDRO II", "Pedro II"],
    ["rua 6, sn, polo", "Rua 6, SN, Polo"],
    ["buffet exemplo - são paulo - sp", "Buffet Exemplo - São Paulo - SP"],
    ["CAMPINAS/SP", "Campinas/SP"],
    ["DA VINCI", "Da Vinci"],
    ["VIVIANE XAVIER", "Viviane Xavier"],
    ["", ""],
  ])("should write %p as %p", (typed, expected) => {
    expect(toTitleCase(typed)).toBe(expected);
  });

  it("should not change what is already right", () => {
    const name = "Maria da Silva - São Paulo, SP";

    expect(toTitleCase(name)).toBe(name);
  });
});
