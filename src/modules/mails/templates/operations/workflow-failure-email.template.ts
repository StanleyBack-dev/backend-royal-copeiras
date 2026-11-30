import { escapeHtml } from "../../utils/escape-html.util";
import { renderStandardEmailLayout } from "../layout/standard-email-layout.template";

interface WorkflowFailureEmailInput {
  name: string;
  repository: string;
  workflow: string;
  job: string;
  branch: string;
  runUrl: string;
}

export function buildWorkflowFailureEmail(input: WorkflowFailureEmailInput) {
  const subject = `Falha no GitHub Actions: ${input.workflow || "workflow"}`;
  const rows = [
    ["Projeto", input.repository],
    ["Workflow", input.workflow],
    ["Etapa", input.job],
    ["Branch", input.branch],
  ].filter(([, value]) => value);

  return {
    subject,
    html: renderStandardEmailLayout({
      title: subject,
      preheader: "Uma execução automática falhou.",
      heading: "Uma execução automática falhou",
      greeting: `Olá, ${input.name}.`,
      contentHtml: rows
        .map(
          ([label, value]) =>
            `<p style="margin:0 0 6px 0;"><strong>${label}:</strong> ${escapeHtml(value)}</p>`,
        )
        .join(""),
      ctaLabel: input.runUrl ? "Ver a execução" : undefined,
      ctaUrl: input.runUrl || undefined,
      footerNote:
        "Você recebe este aviso porque é administrador geral do sistema.",
    }),
    text: [
      "Uma execução automática falhou.",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      input.runUrl,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
