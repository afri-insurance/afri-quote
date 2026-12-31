import type { AuthEmail } from "./auth-mailer";

/** Look shared by the account emails. Every text comes from us, only the link needs escaping. */
export function buildAuthEmail(content: {
  to: string;
  subject: string;
  message: string;
  button: string;
  link: string;
  note: string;
}): AuthEmail {
  const { to, subject, message, button, link, note } = content;
  return {
    to,
    subject,
    text: [
      "Bonjour,",
      "",
      message,
      "",
      link,
      "",
      note,
      "",
      "Cordialement,",
      "L'équipe Afri Insurance",
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto">
        <p>Bonjour,</p>
        <p>${message}</p>
        <p style="margin:32px 0">
          <a
            href="${link.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"
            style="display:inline-block;padding:12px 28px;background:#1a56db;color:#fff;border-radius:6px;text-decoration:none;font-weight:bold;font-size:15px"
          >
            ${button}
          </a>
        </p>
        <p><small style="color:#6b7280">${note}</small></p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
        <p style="color:#6b7280;font-size:13px">Cordialement,<br/>L'équipe Afri Insurance</p>
      </div>
    `,
  };
}
