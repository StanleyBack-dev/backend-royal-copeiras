import { escapeHtml } from "../../utils/escape-html.util";
import { EMAIL_BRAND } from "../layout/email-brand";
import { renderStandardEmailLayout } from "../layout/standard-email-layout.template";

interface EventRosterEmailPerson {
  name: string;
  isReserve: boolean;
  confirmed: boolean;
}

interface EventRosterEmailInput {
  eventNumber: string;
  customerName?: string;
  days: Array<{
    label: string;
    time?: string;
    location?: string;
    positions: Array<{ label: string; people: EventRosterEmailPerson[] }>;
  }>;
  /** The listed employee this copy goes to, if any. */
  recipientName?: string;
  /** Where the recipient is listed, highlighted at the top. */
  recipientRoles?: string[];
}

function personSuffix(person: EventRosterEmailPerson): string {
  const parts = [
    person.isReserve ? "reserva" : "",
    person.confirmed ? "" : "a confirmar",
  ].filter(Boolean);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

export function buildEventRosterEmail(input: EventRosterEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const title = input.customerName
    ? `Equipe do evento ${input.eventNumber} — ${input.customerName}`
    : `Equipe do evento ${input.eventNumber}`;
  const firstDay = input.days[0]?.label;
  const subject = firstDay ? `${title} (${firstDay})` : title;

  const rolesHtml = input.recipientRoles?.length
    ? `<div style="background:${EMAIL_BRAND.cardBackground};border:1px solid ${EMAIL_BRAND.accent};border-radius:10px;padding:12px 16px;margin:0 0 16px 0;">
        <p style="margin:0 0 6px 0;font-size:13px;font-weight:700;color:${EMAIL_BRAND.accentDark};">Você está na lista como</p>
        ${input.recipientRoles
          .map(
            (role) =>
              `<p style="margin:0;font-size:14px;color:${EMAIL_BRAND.text};">${escapeHtml(role)}</p>`,
          )
          .join("")}
      </div>`
    : "";

  const daysHtml = input.days
    .map((day) => {
      const meta = [day.time, day.location]
        .filter(Boolean)
        .map((value) => escapeHtml(value as string))
        .join(" · ");
      const positions = day.positions
        .map(
          (position) => `
          <p style="margin:10px 0 4px 0;font-size:14px;font-weight:700;color:${EMAIL_BRAND.text};">${escapeHtml(position.label)}</p>
          <ul style="margin:0;padding-left:18px;font-size:14px;color:${EMAIL_BRAND.text};">
            ${position.people
              .map(
                (person) =>
                  `<li>${escapeHtml(person.name)}<span style="color:${EMAIL_BRAND.textMuted};">${escapeHtml(personSuffix(person))}</span></li>`,
              )
              .join("")}
          </ul>`,
        )
        .join("");
      return `
        <div style="background:${EMAIL_BRAND.surface};border:1px solid ${EMAIL_BRAND.border};border-radius:10px;padding:14px 16px;margin:0 0 12px 0;">
          <p style="margin:0;font-size:15px;font-weight:700;color:${EMAIL_BRAND.accentDark};">${escapeHtml(day.label)}</p>
          ${meta ? `<p style="margin:2px 0 0 0;font-size:13px;color:${EMAIL_BRAND.textMuted};">${meta}</p>` : ""}
          ${positions}
        </div>`;
    })
    .join("");

  const contentHtml = `
    <p style="margin:0 0 14px 0;color:${EMAIL_BRAND.textMuted};">Segue a equipe prevista para o evento${input.customerName ? ` de <strong style="color:${EMAIL_BRAND.text};">${escapeHtml(input.customerName)}</strong>` : ""}.</p>
    ${rolesHtml}
    ${daysHtml}
  `;

  const html = renderStandardEmailLayout({
    title: subject,
    preheader: subject,
    heading: title,
    greeting: input.recipientName ? `Olá, ${input.recipientName}!` : "Olá!",
    contentHtml,
    footerNote:
      "Você recebeu este e-mail porque está na equipe deste evento ou foi incluído pela Royal Copeiras.",
  });

  const lines: string[] = [
    input.recipientName ? `Olá, ${input.recipientName}!` : "Olá!",
    "",
    `${title}`,
  ];
  if (input.recipientRoles?.length) {
    lines.push(
      "",
      "Você está na lista como:",
      ...input.recipientRoles.map((role) => `  - ${role}`),
    );
  }
  for (const day of input.days) {
    lines.push("", day.label);
    if (day.time) lines.push(`Horário: ${day.time}`);
    if (day.location) lines.push(`Local: ${day.location}`);
    for (const position of day.positions) {
      lines.push(`${position.label}:`);
      position.people.forEach((person) =>
        lines.push(`  - ${person.name}${personSuffix(person)}`),
      );
    }
  }

  return { subject, html, text: lines.join("\n") };
}
