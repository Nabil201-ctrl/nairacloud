import axios from "axios";

const MAILTRAP_API_TOKEN = process.env.MAILTRAP_API_TOKEN;
const EMAIL_FROM = process.env.EMAIL_FROM ?? "NairaCloud <noreply@nairacloud.xyz>";

function parseFromAddress(raw: string): { email: string; name?: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) {
    const name = match[1]?.replace(/^["']|["']$/g, "").trim();
    return name ? { email: match[2].trim(), name } : { email: match[2].trim() };
  }
  return { email: raw.trim() };
}

export async function sendWaitlistConfirmation(email: string, name?: string, position?: number) {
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

  if (!MAILTRAP_API_TOKEN) {
    console.warn("[MAIL] MAILTRAP_API_TOKEN not configured, logging only");
    console.log("[MAIL] Would send waitlist confirmation to:", email);
    console.log("[MAIL] Subject:", subject);
    console.log("[MAIL] Text:", text);
    return { ok: true, preview: true };
  }

  try {
    const payload = {
      from: parseFromAddress(EMAIL_FROM),
      to: [{ email }],
      subject,
      html,
      text,
      category: "Transactional",
    };

    const { data } = await axios.post("https://send.api.mailtrap.io/api/send", payload, {
      headers: {
        Authorization: `Bearer ${MAILTRAP_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      timeout: 15_000,
    });

    console.log("[MAIL] Sent waitlist confirmation:", data?.message_ids ?? data);
    return { ok: true, messageId: data?.message_ids ?? data };
  } catch (err: unknown) {
    const axiosErr = err as { response?: { data?: unknown }; message?: string };
    const detail = axiosErr.response?.data ?? axiosErr.message ?? String(err);
    console.error("[MAIL] Failed to send waitlist confirmation:", detail);
    return { ok: false, error: String(detail) };
  }
}