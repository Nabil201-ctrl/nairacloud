const brand = 'NairaCloud';

function wrap(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#0A0A0B;color:#F4F4F6;font-family:system-ui,-apple-system,Segoe UI,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0A0A0B;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" style="max-width:560px;background:#121214;border:1px solid #27272A;border-radius:12px;padding:28px;">
            <tr><td style="font-size:13px;letter-spacing:0.12em;text-transform:uppercase;color:#00D9A0;font-weight:700;">${brand}</td></tr>
            <tr><td style="padding-top:16px;font-size:22px;font-weight:700;color:#F4F4F6;">${title}</td></tr>
            <tr><td style="padding-top:16px;font-size:15px;line-height:1.6;color:#A1A1AA;">${bodyHtml}</td></tr>
            <tr><td style="padding-top:28px;font-size:12px;color:#71717A;">If you did not expect this email, you can ignore it.</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function otpEmail(name: string | null, otp: string): { subject: string; html: string; text: string } {
  const greeting = name ?? 'there';
  return {
    subject: 'Verify your NairaCloud email',
    text: `Hi ${greeting}, your verification code is ${otp}. It expires in 10 minutes.`,
    html: wrap(
      'Verify your email',
      `<p>Hi ${greeting},</p><p>Your verification code is <strong style="color:#F4F4F6;letter-spacing:0.2em;">${otp}</strong>.</p><p>It expires in 10 minutes.</p>`,
    ),
  };
}

export function passwordResetEmail(url: string): { subject: string; html: string; text: string } {
  return {
    subject: 'Reset your NairaCloud password',
    text: `Reset your password: ${url}\nThis link expires in 30 minutes.`,
    html: wrap(
      'Reset your password',
      `<p>Click the button below to choose a new password. This link expires in 30 minutes.</p>
       <p style="padding-top:8px;"><a href="${url}" style="display:inline-block;background:#00D9A0;color:#0A0A0B;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px;">Reset password</a></p>
       <p style="padding-top:16px;font-size:12px;word-break:break-all;">Or paste this link into your browser:<br/>${url}</p>`,
    ),
  };
}

export function instanceStatusEmail(
  hostname: string,
  status: string,
): { subject: string; html: string; text: string } {
  return {
    subject: `Instance ${hostname} is now ${status}`,
    text: `Your instance ${hostname} is now ${status}.`,
    html: wrap(
      'Instance status update',
      `<p>Your instance <strong style="color:#F4F4F6;">${hostname}</strong> is now <strong style="color:#F4F4F6;">${status}</strong>.</p>`,
    ),
  };
}

export function orderPlacedEmail(input: {
  name: string | null;
  hostname: string;
  planName: string;
}): { subject: string; html: string; text: string } {
  const greeting = input.name ?? 'there';
  return {
    subject: `Order received — ${input.hostname}`,
    text: `Hi ${greeting}, we have received your NairaCloud order for ${input.hostname} (${input.planName}). It has been seen and noted, and your instance will be live shortly. You will get an email the moment it is ready.`,
    html: wrap(
      'Order received',
      `<p>Hi ${greeting},</p>
       <p>We have received your order for <strong style="color:#F4F4F6;">${input.hostname}</strong> (${input.planName}).</p>
       <p>It has been seen and noted, and your instance will be live <strong style="color:#F4F4F6;">shortly</strong>. You will get an email the moment it is ready.</p>
       <p>Thank you for choosing NairaCloud.</p>`,
    ),
  };
}

export function paymentFailedEmail(
  hostname: string,
  graceEndsAt: Date,
): { subject: string; html: string; text: string } {
  return {
    subject: `Payment failed for ${hostname}`,
    text: `We could not charge your card for ${hostname}. Grace period ends ${graceEndsAt.toISOString()}.`,
    html: wrap(
      'Payment failed',
      `<p>We could not charge your card for <strong style="color:#F4F4F6;">${hostname}</strong>.</p>
       <p>Grace period ends <strong style="color:#F4F4F6;">${graceEndsAt.toUTCString()}</strong>. Update your payment method to avoid suspension.</p>`,
    ),
  };
}

export function suspensionEmail(hostname: string): { subject: string; html: string; text: string } {
  return {
    subject: `Instance ${hostname} suspended`,
    text: `Your instance ${hostname} has been suspended due to unpaid invoices.`,
    html: wrap(
      'Instance suspended',
      `<p>Your instance <strong style="color:#F4F4F6;">${hostname}</strong> has been suspended due to unpaid invoices.</p>
       <p>Settle the outstanding balance in billing to restore service.</p>`,
    ),
  };
}

export function abuseSuspensionEmail(hostname: string | null): { subject: string; html: string; text: string } {
  const accountWide = !hostname;
  return {
    subject: accountWide ? 'Account suspended — Acceptable Use Policy' : `Instance ${hostname} suspended — Acceptable Use Policy`,
    text: accountWide
      ? `Your account has been suspended for violating our Acceptable Use Policy. Reply to this email to appeal; an engineer will review it.`
      : `Your instance ${hostname} has been suspended for violating our Acceptable Use Policy. Reply to this email to appeal; an engineer will review it.`,
    html: wrap(
      accountWide ? 'Account suspended' : 'Instance suspended',
      accountWide
        ? `<p>Your account has been suspended for violating our <strong style="color:#F4F4F6;">Acceptable Use Policy</strong>.</p>
           <p>If you believe this is a mistake, simply reply to this email and an engineer will review your case.</p>`
        : `<p>Your instance <strong style="color:#F4F4F6;">${hostname}</strong> has been suspended for violating our <strong style="color:#F4F4F6;">Acceptable Use Policy</strong>.</p>
           <p>If you believe this is a mistake, simply reply to this email and an engineer will review your case.</p>`,
    ),
  };
}

export function welcomeEmail(name: string | null, loginUrl: string): {
  subject: string;
  html: string;
  text: string;
} {
  const greeting = name ?? 'there';
  return {
    subject: 'Welcome to NairaCloud',
    text: `Hi ${greeting}, your NairaCloud account is ready. Sign in at ${loginUrl}`,
    html: wrap(
      'Welcome aboard',
      `<p>Hi ${greeting},</p><p>Your NairaCloud account is ready. Deploy instances priced in naira and manage them from your dashboard.</p>
       <p style="padding-top:8px;"><a href="${loginUrl}" style="display:inline-block;background:#00D9A0;color:#0A0A0B;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px;">Sign in</a></p>`,
    ),
  };
}

export function invoiceEmail(input: {
  name: string | null;
  number: string;
  amountNgn: number;
  currency?: string;
  planName: string;
  hostname: string;
  paidAt: Date;
  dashboardUrl: string;
}): { subject: string; html: string; text: string } {
  const greeting = input.name ?? 'there';
  const currency = input.currency ?? 'NGN';
  const formatted = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(input.amountNgn);
  const paid = input.paidAt.toUTCString();
  return {
    subject: `Invoice ${input.number} — NairaCloud`,
    text: `Hi ${greeting}, you have been charged ${formatted} for ${input.planName} (${input.hostname}). Invoice ${input.number}, paid on ${paid}. View your invoice at ${input.dashboardUrl}`,
    html: wrap(
      `Invoice ${input.number}`,
      `<p>Hi ${greeting},</p>
       <p>Thank you for your payment. Here is the receipt for your recent purchase.</p>
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0A0A0B;border:1px solid #27272A;border-radius:8px;padding:16px;">
         <tr><td style="padding:6px 0;color:#71717A;">Invoice number</td><td align="right" style="padding:6px 0;color:#F4F4F6;font-weight:700;">${input.number}</td></tr>
         <tr><td style="padding:6px 0;color:#71717A;">Plan</td><td align="right" style="padding:6px 0;color:#F4F4F6;">${input.planName}</td></tr>
         <tr><td style="padding:6px 0;color:#71717A;">Instance</td><td align="right" style="padding:6px 0;color:#F4F4F6;">${input.hostname}</td></tr>
         <tr><td style="padding:6px 0;color:#71717A;">Amount</td><td align="right" style="padding:6px 0;color:#F4F4F6;">${formatted}</td></tr>
         <tr><td style="padding:6px 0;color:#71717A;">Paid on</td><td align="right" style="padding:6px 0;color:#F4F4F6;">${paid}</td></tr>
       </table>
       <p style="padding-top:16px;">View and download all your invoices from the dashboard.</p>
       <p style="padding-top:8px;"><a href="${input.dashboardUrl}" style="display:inline-block;background:#00D9A0;color:#0A0A0B;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px;">Open billing dashboard</a></p>`,
    ),
  };
}
