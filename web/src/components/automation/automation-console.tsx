"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import clsx from "clsx";
import { useCallback, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const formSchema = z.object({
  gmail: z.object({
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    refreshToken: z
      .string()
      .trim()
      .min(1, "Refresh token is required"),
    redirectUri: z.string().url().optional(),
    query: z
      .string()
      .trim()
      .min(1, "Search query is required"),
    maxResults: z
      .number()
      .int()
      .min(1, "At least 1 message")
      .max(10, "Maximum 10 messages per run"),
    includeBody: z.boolean().optional(),
    markAsRead: z.boolean().optional(),
  }),
  whatsapp: z.object({
    accountSid: z
      .string()
      .trim()
      .min(1, "Twilio SID is required"),
    authToken: z
      .string()
      .trim()
      .min(1, "Auth token is required"),
    from: z
      .string()
      .trim()
      .min(1, "WhatsApp sender is required")
      .regex(/^whatsapp:\+/, "Include the whatsapp:+123456789 format"),
    to: z
      .string()
      .trim()
      .min(1, "Recipient is required")
      .regex(/^whatsapp:\+/, "Include the whatsapp:+123456789 format"),
  }),
});

type FormValues = z.infer<typeof formSchema>;

const toOptionalString = (value: unknown) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
};

const toTrimmedString = (value: unknown) => {
  if (typeof value !== "string") return value;
  return value.trim();
};

type PreviewResponse = {
  dryRun: true;
  messages: Array<{
    id: string;
    subject: string;
    from: string;
    snippet: string;
    body?: string;
  }>;
};

type SendResponse = {
  dryRun: false;
  dispatched: number;
  results: Array<{
    gmailMessageId: string;
    whatsappMessageSid: string;
  }>;
};

type ServerError = {
  error: string;
  statusCode?: number;
  details?: unknown;
};

const isServerError = (value: unknown): value is ServerError =>
  Boolean(
    value &&
      typeof value === "object" &&
      "error" in value &&
      typeof (value as { error?: unknown }).error === "string",
  );

export function AutomationConsole() {
  const [operation, setOperation] = useState<
    | { type: "preview"; data: PreviewResponse }
    | { type: "send"; data: SendResponse }
    | { type: "error"; data: ServerError }
    | null
  >(null);

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    mode: "onBlur",
    resolver: zodResolver(formSchema),
    defaultValues: {
      gmail: {
        query: "label:important newer_than:1d",
        maxResults: 3,
        includeBody: true,
        markAsRead: false,
      },
    },
  });

  const buildPayload = useCallback(
    (values: FormValues, dryRun: boolean) => {
      const { gmail, whatsapp } = values;

      return {
        dryRun,
        gmail: {
          clientId: gmail.clientId || undefined,
          clientSecret: gmail.clientSecret || undefined,
          redirectUri: gmail.redirectUri || undefined,
          refreshToken: gmail.refreshToken,
          query: gmail.query,
          maxResults:
            typeof gmail.maxResults === "number"
              ? gmail.maxResults
              : Number(gmail.maxResults),
          includeBody: gmail.includeBody,
          markAsRead: gmail.markAsRead,
        },
        whatsapp,
      };
    },
    [],
  );

  const previewMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = buildPayload(values, true);
      const response = await fetch("/api/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = (await response.json()) as ServerError;
        throw errorData;
      }

      return (await response.json()) as PreviewResponse;
    },
    onSuccess: (data) => {
      setOperation({ type: "preview", data });
    },
    onError: (error) => {
      setOperation({
        type: "error",
        data: isServerError(error)
          ? error
          : {
              error:
                error instanceof Error
                  ? error.message
                  : "Unknown error",
            },
      });
    },
  });

  const sendMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = buildPayload(values, false);
      const response = await fetch("/api/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = (await response.json()) as ServerError;
        throw errorData;
      }

      return (await response.json()) as SendResponse;
    },
    onSuccess: (data) => {
      setOperation({ type: "send", data });
    },
    onError: (error) => {
      setOperation({
        type: "error",
        data: isServerError(error)
          ? error
          : {
              error:
                error instanceof Error
                  ? error.message
                  : "Unknown error",
            },
      });
    },
  });

  const isLoading = previewMutation.isPending || sendMutation.isPending;

  const submitPreview = useMemo(
    () => handleSubmit((values) => previewMutation.mutate(values)),
    [handleSubmit, previewMutation],
  );

  const submitSend = useMemo(
    () => handleSubmit((values) => sendMutation.mutate(values)),
    [handleSubmit, sendMutation],
  );

  return (
    <section className="grid gap-10 rounded-3xl border border-white/10 bg-white/[0.04] p-8 backdrop-blur">
      <header className="space-y-2">
        <h2 className="text-2xl font-semibold text-white">
          Configure the automation
        </h2>
        <p className="text-sm leading-relaxed text-white/60">
          Supply OAuth credentials with Gmail API scope `https://www.googleapis.com/auth/gmail.modify`
          and Twilio WhatsApp credentials. Run a dry preview to inspect the
          stitched payload, then dispatch to WhatsApp when you are ready.
        </p>
      </header>

      <form className="grid gap-8">
        <fieldset className="grid gap-5 rounded-2xl border border-white/10 bg-black/20 p-6">
          <legend className="px-2 text-sm font-medium uppercase tracking-wide text-emerald-300">
            Gmail access
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                OAuth client ID
              </label>
              <input
                {...register("gmail.clientId", {
                  setValueAs: toOptionalString,
                })}
                placeholder="Optional — falls back to env"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                OAuth client secret
              </label>
              <input
                {...register("gmail.clientSecret", {
                  setValueAs: toOptionalString,
                })}
                placeholder="Optional — falls back to env"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <label className="text-sm font-medium text-white/80">
                OAuth refresh token *
              </label>
              <textarea
                {...register("gmail.refreshToken", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="Paste a refresh token with Gmail modify scope"
                className={clsx(
                  "min-h-[86px] rounded-xl border bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20",
                  errors.gmail?.refreshToken
                    ? "border-rose-500/60 focus:ring-rose-400/20"
                    : "border-white/10",
                )}
              />
              {errors.gmail?.refreshToken && (
                <p className="text-xs text-rose-300/80">
                  {errors.gmail.refreshToken.message}
                </p>
              )}
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <label className="text-sm font-medium text-white/80">
                OAuth redirect URI
              </label>
              <input
                {...register("gmail.redirectUri", {
                  setValueAs: toOptionalString,
                })}
                placeholder="Optional — defaults to configured redirect"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2">
              <label className="text-sm font-medium text-white/80">
                Gmail search query
              </label>
              <input
                {...register("gmail.query", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="label:important newer_than:1d"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Max messages per run
              </label>
              <input
                type="number"
                min={1}
                max={10}
                {...register("gmail.maxResults", {
                  setValueAs: (value) => {
                    const numeric = Number(value);
                    return Number.isFinite(numeric) ? numeric : undefined;
                  },
                })}
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Include full body
              </label>
              <label className="flex items-center gap-3 text-sm text-white/70">
                <input
                  type="checkbox"
                  {...register("gmail.includeBody", {
                    setValueAs: (value) =>
                      value === true || value === "on",
                  })}
                  className="h-4 w-4 rounded border border-white/30 bg-black/40 accent-emerald-400"
                />
                Attach decoded plain-text body when possible
              </label>
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Mark as read after send
              </label>
              <label className="flex items-center gap-3 text-sm text-white/70">
                <input
                  type="checkbox"
                  {...register("gmail.markAsRead", {
                    setValueAs: (value) =>
                      value === true || value === "on",
                  })}
                  className="h-4 w-4 rounded border border-white/30 bg-black/40 accent-emerald-400"
                />
                Remove UNREAD label once dispatched
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset className="grid gap-5 rounded-2xl border border-white/10 bg-black/20 p-6">
          <legend className="px-2 text-sm font-medium uppercase tracking-wide text-emerald-300">
            Twilio WhatsApp
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Account SID *
              </label>
              <input
                {...register("whatsapp.accountSid", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className={clsx(
                  "rounded-xl border bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20",
                  errors.whatsapp?.accountSid
                    ? "border-rose-500/60 focus:ring-rose-400/20"
                    : "border-white/10",
                )}
              />
              {errors.whatsapp?.accountSid && (
                <p className="text-xs text-rose-300/80">
                  {errors.whatsapp.accountSid.message}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Auth token *
              </label>
              <input
                {...register("whatsapp.authToken", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="Your Twilio auth token"
                className={clsx(
                  "rounded-xl border bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20",
                  errors.whatsapp?.authToken
                    ? "border-rose-500/60 focus:ring-rose-400/20"
                    : "border-white/10",
                )}
              />
              {errors.whatsapp?.authToken && (
                <p className="text-xs text-rose-300/80">
                  {errors.whatsapp.authToken.message}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                WhatsApp from *
              </label>
              <input
                {...register("whatsapp.from", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="whatsapp:+14155238886"
                className={clsx(
                  "rounded-xl border bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20",
                  errors.whatsapp?.from
                    ? "border-rose-500/60 focus:ring-rose-400/20"
                    : "border-white/10",
                )}
              />
              {errors.whatsapp?.from && (
                <p className="text-xs text-rose-300/80">
                  {errors.whatsapp.from.message}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <label className="text-sm font-medium text-white/80">
                Recipient *
              </label>
              <input
                {...register("whatsapp.to", {
                  setValueAs: toTrimmedString,
                })}
                placeholder="whatsapp:+33123456789"
                className={clsx(
                  "rounded-xl border bg-black/30 px-3 py-2 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20",
                  errors.whatsapp?.to
                    ? "border-rose-500/60 focus:ring-rose-400/20"
                    : "border-white/10",
                )}
              />
              {errors.whatsapp?.to && (
                <p className="text-xs text-rose-300/80">
                  {errors.whatsapp.to.message}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={submitPreview}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-400/10 px-5 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {previewMutation.isPending ? "Preparing..." : "Preview run"}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={submitSend}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-5 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sendMutation.isPending ? "Dispatching..." : "Send to WhatsApp"}
          </button>
          {isLoading && (
            <span className="text-sm text-white/50">
              Running automation, please wait…
            </span>
          )}
        </div>
      </form>

      <aside className="grid gap-4 rounded-2xl border border-white/10 bg-black/30 p-6">
        <h3 className="text-lg font-semibold text-white">
          Execution output
        </h3>
        {!operation && (
          <p className="text-sm text-white/50">
            Trigger a preview or live send to inspect the logs, payload, and
            Twilio message identifiers.
          </p>
        )}
        {operation?.type === "preview" && (
          <div className="grid gap-4">
            <p className="text-sm text-emerald-200/80">
              Dry-run completed — no WhatsApp messages sent.
            </p>
            <ul className="grid gap-3 text-sm text-white/80">
              {operation.data.messages.map((message) => (
                <li
                  key={message.id}
                  className="rounded-xl border border-white/10 bg-white/5 p-4"
                >
                  <p className="text-xs uppercase tracking-wide text-emerald-200/60">
                    {message.id}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-white">
                    {message.subject || "(no subject)"}
                  </p>
                  <p className="text-xs text-white/60">{message.from}</p>
                  <p className="mt-3 text-sm text-white/70">{message.snippet}</p>
                  {message.body && (
                    <pre className="mt-3 max-h-56 overflow-y-auto rounded-lg bg-black/60 p-3 text-xs leading-relaxed text-white/70">
                      {message.body}
                    </pre>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {operation?.type === "send" && (
          <div className="grid gap-4">
            <p className="text-sm text-emerald-200/80">
              WhatsApp dispatch successful — {operation.data.dispatched}{" "}
              message(s) sent.
            </p>
            <ul className="grid gap-3 text-sm text-white/80">
              {operation.data.results.map((result) => (
                <li
                  key={result.whatsappMessageSid}
                  className="rounded-xl border border-white/10 bg-white/5 p-4"
                >
                  <p className="text-xs uppercase tracking-wide text-emerald-200/60">
                    Gmail message
                  </p>
                  <p className="text-sm font-medium text-white">
                    {result.gmailMessageId}
                  </p>
                  <p className="mt-3 text-xs uppercase tracking-wide text-emerald-200/60">
                    Twilio SID
                  </p>
                  <p className="text-sm font-medium text-white">
                    {result.whatsappMessageSid}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {operation?.type === "error" && (
          <div className="grid gap-3 rounded-xl border border-rose-500/50 bg-rose-500/10 p-4 text-sm text-rose-100">
            <p className="font-medium">Automation failed</p>
            <p>{operation.data.error}</p>
            {operation.data.statusCode && (
              <p className="text-xs opacity-60">
                Status code: {operation.data.statusCode}
              </p>
            )}
          </div>
        )}
      </aside>
    </section>
  );
}
