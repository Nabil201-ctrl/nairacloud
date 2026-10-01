import nodemailer from "nodemailer";

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.MAILTRAP_HOST ?? "sandbox.smtp.mailtrap.io";
  const port = Number(process.env.MAILTRAP_PORT ?? 2525);
  const user = process.env.MAILTRAP_USER;
  const pass = process.env.MAILTRAP_PASS;

  if (!user || !pass) {
    console.warn("Mailtrap credentials not configured, emails will be logged only");
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    auth: { user, pass },
    secure: port === 465,
  });

  return transporter;
}

export async function sendWaitlistConfirmation(email: string, name?: string, position?: number) {
  const transporter = getTransporter();

  const subject = "You're on the NairaCloud waitlist 🚀";
  const text = `
Hi${name ? ` ${name}` : ""},

Thanks for joining the NairaCloud waitlist!${position ? ` You're #${position} on the list.` : ""}

We'll email you when early access opens. In the meantime, feel free to check out nairacloud.xyz

— The NairaCloud team
  `.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#1e2024;color:#f0f1f3;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;padding:40px 20px;">
    <tr>
      <td style="text-align:center;padding-bottom:32px;">
        <img src="https://nairacloud.xyz/logo.png" alt="NairaCloud" width="160" style="display:block;margin:0 auto;">
      </td>
    </tr>
    <tr>
      <td style="background:#1f2126;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:32px;">
        <h1 style="margin:0 0 16px;font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#f0f1f3;">You're on the list${name ? `, ${name}` : ""} 🎉</h1>
        <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#a8adb5;">Thanks for joining the NairaCloud waitlist.${position ? ` You're <strong style="color:#4ec9b0;">#${position}</strong> on the list.` : ""}</p>
        <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#a8adb5;">We'll email you when early access opens. In the meantime, feel free to check out our site.</p>
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
          <tr>
            <td style="background:#4ec9b0;border-radius:8px;padding:14px 28px;">
              <a href="https://nairacloud.xyz" style="color:#000000;font-weight:600;font-size:15px;text-decoration:none;display:block;">Visit NairaCloud →</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="text-align:center;padding-top:24px;font-size:12px;color:#6e747d;">
        <p style="margin:0 0 8px;">© ${new Date().getFullYear()} NairaCloud. All rights reserved.</p>
        <p style="margin:0;"><a href="https://nairacloud.xyz" style="color:#6e747d;text-decoration:none;">nairacloud.xyz</a> · Your cloud. Built for Nigeria.</p>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  if (!transporter) {
    console.log("[MAIL] Would send waitlist confirmation to:", email);
    console.log("[MAIL] Subject:", subject);
    console.log("[MAIL] Text:", text);
    return { ok: true, preview: true };
  }

  try {
    const info = await transporter.sendMail({
      from: "NairaCloud <waitlist@nairacloud.xyz>",
      to: email,
      subject,
      text,
      html,
    });
    console.log("[MAIL] Sent waitlist confirmation:", info.messageId);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.error("[MAIL] Failed to send waitlist confirmation:", err);
    return { ok: false, error: String(err) };
  }
}