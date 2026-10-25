/** Public launch waitlist. Marketing CTAs point here; /signup stays for direct testing only. */
export const WAITLIST_URL = "https://join.nairacloud.xyz";

/**
 * This app's own origin. Referral share links point at `/signup?ref=<code>`,
 * which the signup page reads into the signup request — the waitlist site does
 * not forward a referral code.
 */
export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz";
