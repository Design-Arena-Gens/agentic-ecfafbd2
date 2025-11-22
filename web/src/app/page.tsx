"use client";

import { AutomationConsole } from "@/components/automation/automation-console";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-16 px-6 py-14 sm:py-20">
      <section className="flex flex-col gap-6">
        <span className="inline-flex max-w-fit items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium uppercase tracking-widest text-emerald-200/80">
          Gmail → WhatsApp bridge
        </span>
        <h1 className="text-4xl font-semibold leading-tight text-white sm:text-5xl">
          Turn important Gmail threads into real-time WhatsApp alerts
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-white/70 sm:text-lg">
          Connect your Gmail inbox, choose the messages you care about, and ship
          them directly to WhatsApp using Twilio. Preview the payload, test the
          delivery, and bring your operations team into the loop in minutes.
        </p>
        <div className="flex flex-wrap gap-3 text-sm text-white/60">
          <span className="rounded-full border border-white/10 px-3 py-1">
            OAuth2 Gmail access
          </span>
          <span className="rounded-full border border-white/10 px-3 py-1">
            Twilio WhatsApp messaging
          </span>
          <span className="rounded-full border border-white/10 px-3 py-1">
            Query-based filtering
          </span>
          <span className="rounded-full border border-white/10 px-3 py-1">
            Dry-run previews
          </span>
        </div>
      </section>
      <AutomationConsole />
    </main>
  );
}
