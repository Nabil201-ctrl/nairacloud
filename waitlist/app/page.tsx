import Image from "next/image";
import { WaitlistForm } from "@/components/waitlist-form";
import { getWaitlistCount } from "@/lib/mongo";

export const revalidate = 60;

const FEATURES = [
  {
    title: "Priced in naira",
    body: "What you see is what you pay. No dollar card, no FX surprises.",
  },
  {
    title: "Paystack checkout",
    body: "Cards and bank transfers through the flow Nigerians already trust.",
  },
  {
    title: "Online in minutes",
    body: "Pick a plan, pay, get an IP. SSH keys authorized from day one.",
  },
] as const;

const STEPS = [
  { n: "01", label: "Join the list", body: "Drop your email. Takes ten seconds." },
  { n: "02", label: "Get early access", body: "We open seats in waves as capacity grows." },
  { n: "03", label: "Deploy your first box", body: "Pay in naira, SSH in, ship." },
] as const;

const FAQ = [
  {
    q: "When does early access open?",
    a: "We're opening in waves. Join the list and you'll get an email as soon as your seat is ready.",
  },
  {
    q: "How do I pay?",
    a: "Checkout runs on Paystack — local cards and bank transfers, priced in naira.",
  },
  {
    q: "Is this the same as the product waitlist?",
    a: "This is the launch waitlist for early access. Once you're in, you create instances from the dashboard like any other customer.",
  },
  {
    q: "Will you spam me?",
    a: "No. One email when access opens, plus rare product updates you can leave anytime.",
  },
] as const;

function formatCount(n: number): string {
  if (n <= 0) return "Be among the first";
  if (n < 10) return `${n}+ builders already in`;
  return `${n.toLocaleString()}+ builders already in`;
}

export default async function Home() {
  const count = await getWaitlistCount();

  return (
    <div id="top" className="min-h-screen bg-bg text-text font-sans selection:bg-accent/30 selection:text-text">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <div className="flex items-center gap-3">
          <Image
            src="/logo.png"
            alt="NairaCloud"
            width={200}
            height={44}
            priority
            className="h-8 w-auto object-contain object-left sm:h-9"
          />
        </div>
        <div className="flex items-center gap-3">
          {count > 0 && (
            <span className="hidden rounded-full border border-border bg-surface/80 px-3 py-1 font-mono text-[11px] text-text-muted sm:inline">
              <span className="text-accent">{count.toLocaleString()}</span> on the list
            </span>
          )}
          <span className="rounded-full border border-border bg-surface/80 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
            Early access
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-8 sm:px-8 sm:pt-14 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <div className="text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              Launching soon in Nigeria
            </div>

            <h1 className="mt-7 text-4xl font-bold leading-[1.02] tracking-[-0.055em] sm:text-6xl lg:text-[4.25rem]">
              Serious cloud.
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent via-text to-text-muted">No dollar drama.</span>
            </h1>

            <p className="mt-6 mx-auto max-w-xl text-base leading-relaxed text-text-muted sm:text-lg lg:mx-0">
              High-performance compute priced in naira, paid with Paystack, ready
              to SSH in minutes. Join the waitlist for early access.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted lg:justify-start">
              <span>Paystack checkout</span>
              <span className="text-accent">•</span>
              <span>Instant SSH access</span>
              <span className="text-accent">•</span>
              <span>Naira pricing</span>
              <span className="text-accent">•</span>
              <span>Lagos-friendly latency</span>
            </div>
          </div>

          <div id="join" className="mx-auto w-full max-w-xl scroll-mt-24 lg:mx-0">
            <div className="rounded-3xl border border-border bg-card/80 p-5 shadow-xl backdrop-blur-xl sm:p-7">
              <div className="mb-5">
                <h2 className="text-lg font-semibold tracking-tight text-text">Request early access</h2>
                <p className="mt-1 text-sm text-text-muted">
                  {count > 0 ? formatCount(count) : "Be among the first builders in."}
                </p>
              </div>
              <WaitlistForm />
            </div>
          </div>
        </div>

        <section className="mx-auto mt-20 grid max-w-5xl gap-4 sm:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <article
              key={feature.title}
              className="group rounded-2xl border border-border bg-surface/50 p-5 transition hover:border-border-hover hover:bg-surface sm:p-6"
            >
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-accent transition group-hover:border-accent/40">
                {i === 0 && (
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <circle cx="9" cy="9" r="7" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M9 5v8M6.5 7.5h5M6.5 10.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                )}
                {i === 1 && (
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <rect x="2.5" y="4.5" width="13" height="9" rx="2" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M2.5 7.5h13" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                )}
                {i === 2 && (
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <path d="M3 12.5L7.5 8l3 3 4.5-5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M12 5.5h3.5V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <h2 className="text-base font-semibold tracking-tight text-text">{feature.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">{feature.body}</p>
            </article>
          ))}
        </section>

        <section className="mx-auto mt-16 max-w-5xl">
          <div className="mb-8 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">How it works</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
              From waitlist to SSH in three steps
            </h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.n}
                className="relative rounded-2xl border border-border bg-surface/40 p-5 sm:p-6"
              >
                <span className="font-mono text-sm text-accent">{step.n}</span>
                <h3 className="mt-3 text-base font-semibold text-text">{step.label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-muted">{step.body}</p>
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden
                    className="absolute -right-3 top-1/2 hidden -translate-y-1/2 text-accent/40 sm:block"
                  >
                    →
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto mt-16 max-w-4xl overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-surface via-card to-bg p-6 sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Built for builders</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                Your next VPS should feel local — in currency, latency, and support.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-base">
                NairaCloud is cloud infrastructure for Nigerian teams: transparent billing,
                Paystack payments, and engineers who answer tickets in your timezone.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-black/50 p-4 font-mono text-xs leading-6 text-text-muted shadow-xl">
              <div className="mb-3 flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-text-muted">
                <span className="h-2 w-2 rounded-full bg-red-400/80" />
                <span className="h-2 w-2 rounded-full bg-amber-400/80" />
                <span className="h-2 w-2 rounded-full bg-accent/80" />
                <span className="ml-2">ssh session</span>
              </div>
              <p>
                <span className="text-accent">$</span> ssh root@nairacloud-box
              </p>
              <p className="text-text-muted"># authenticated · key already authorized</p>
              <p>
                <span className="text-accent">$</span> uptime
              </p>
              <p>14:02:11 up 2 min, 1 user, load 0.08</p>
              <p>
                <span className="text-accent">$</span>
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto mt-20 max-w-3xl">
          <div className="mb-8 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">FAQ</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text">Common questions</h2>
          </div>
          <div className="space-y-3">
            {FAQ.map((item) => (
              <details
                key={item.q}
                className="group rounded-2xl border border-border bg-surface/40 px-5 py-4 open:bg-surface/70"
              >
                <summary className="cursor-pointer list-none text-sm font-medium text-text marker:content-none [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="font-mono text-accent transition group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-xl text-center">
          <div className="rounded-3xl border border-border bg-card/60 px-6 py-8 shadow-xl sm:px-10">
            <h2 className="text-xl font-semibold tracking-tight text-text sm:text-2xl">
              Ready when Nigeria is.
            </h2>
            <p className="mt-2 text-sm text-text-muted">
              Grab a seat before the next wave opens.
            </p>
            <a
              href="#join"
              className="press mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-text px-6 py-3 text-sm font-semibold text-bg hover:bg-text/90 transition"
            >
              Request early access
            </a>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 border-t border-border px-5 py-8 text-xs text-text-muted sm:flex-row sm:px-8">
        <p>© {new Date().getFullYear()} NairaCloud. All rights reserved.</p>
        <div className="flex items-center gap-4">
          <a href="https://nairacloud.xyz" className="transition hover:text-text">
            nairacloud.xyz
          </a>
          <span className="font-mono uppercase tracking-[0.12em]">Your cloud. Built for Nigeria.</span>
        </div>
      </footer>
    </div>
  );
}