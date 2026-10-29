/** Public launch waitlist decommissioned — marketing CTAs now point to login/signup. */
export const LOGIN_URL = "/login";
export const SIGNUP_URL = "/signup";

/**
 * This app's own origin. Referral share links point at `/signup?ref=<code>`,
 * which the signup page reads into the signup request.
 */
export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz";
