// Emails go through Resend. Without RESEND_API_KEY and EMAIL_FROM nothing is
// sent, and the app hides what depends on it (see /config).

export type Mail = { to: string; subject: string; text: string };

export const emailReady = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends and reports. Never throws: a mail problem must not undo the action. */
export async function sendMails(mails: Mail[]): Promise<boolean> {
  if (!mails.length) return true;
  if (!emailReady()) return false;
  try {
    for (let i = 0; i < mails.length; i += 100) {
      const res = await fetch(
        process.env.RESEND_URL ?? "https://api.resend.com/emails/batch",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(
            mails
              .slice(i, i + 100)
              .map((m) => ({ from: process.env.EMAIL_FROM, ...m, to: [m.to] })),
          ),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!res.ok) {
        console.error("Email refused:", res.status);
        return false;
      }
    }
    return true;
  } catch (e) {
    console.error("Email failed:", e instanceof Error ? e.message : e);
    return false;
  }
}
