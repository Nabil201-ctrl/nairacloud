/** Single source for FAQ answers shown on / and /pricing. Keep them factual. */
export const FAQ_ITEMS = [
  { q: "Why might a plan show as limited?", a: "We run a two-server cloud for now. Larger plans take a bigger slice of that capacity, so a plan may temporarily show as limited when hardware is full. Seats reopen as servers free up." },
  { q: "What happens if I exceed my plan?", a: "Nothing stops silently. Every plan includes an active-user, traffic and compute allowance; usage above those is billed at the plan's overage rates. Upgrade any time to reset the allowance, and failed payments get a 3-day grace period." },
  { q: "Can I point a domain at my server?", a: "Yes. Create an A record to the node public IP on your instance page. Preview apps with an SSH tunnel any time. For public HTTP/HTTPS on ports 80 and 443, open a support ticket and we publish those ports on the node — then Caddy or nginx inside your instance can serve your domain with Let's Encrypt." },
  { q: "Do you offer backups?", a: "Yes — manual full-disk backups are included on every plan (up to 3 per instance). From the instance Backups tab, create an archive; it is stored on our control plane so it survives rebuilds and moves. Use Restore to put a snapshot back on the cluster." },
  { q: "What payment methods do you accept?", a: "Card payments. Every charge is in naira, with a receipt and an invoice in your dashboard to match." },
];
