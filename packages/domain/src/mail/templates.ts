export function otpEmail(name: string | null, otp: string): { subject: string; html: string; text: string } {
  return {
    subject: 'Verify your NairaCloud email',
    text: `Hi ${name ?? 'there'}, your verification code is ${otp}. It expires in 10 minutes.`,
    html: `<p>Hi ${name ?? 'there'},</p><p>Your verification code is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p>`,
  };
}

export function passwordResetEmail(url: string): { subject: string; html: string; text: string } {
  return {
    subject: 'Reset your NairaCloud password',
    text: `Reset your password: ${url}\nThis link expires in 30 minutes.`,
    html: `<p>Click to reset your password:</p><p><a href="${url}">${url}</a></p><p>This link expires in 30 minutes.</p>`,
  };
}

export function instanceStatusEmail(
  hostname: string,
  status: string,
): { subject: string; html: string; text: string } {
  return {
    subject: `Instance ${hostname} is now ${status}`,
    text: `Your instance ${hostname} is now ${status}.`,
    html: `<p>Your instance <strong>${hostname}</strong> is now <strong>${status}</strong>.</p>`,
  };
}

export function paymentFailedEmail(
  hostname: string,
  graceEndsAt: Date,
): { subject: string; html: string; text: string } {
  return {
    subject: `Payment failed for ${hostname}`,
    text: `We could not charge your card for ${hostname}. Grace period ends ${graceEndsAt.toISOString()}.`,
    html: `<p>We could not charge your card for <strong>${hostname}</strong>.</p><p>Grace period ends ${graceEndsAt.toUTCString()}.</p>`,
  };
}

export function suspensionEmail(hostname: string): { subject: string; html: string; text: string } {
  return {
    subject: `Instance ${hostname} suspended`,
    text: `Your instance ${hostname} has been suspended due to unpaid invoices.`,
    html: `<p>Your instance <strong>${hostname}</strong> has been suspended due to unpaid invoices.</p>`,
  };
}
