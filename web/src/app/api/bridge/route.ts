import { google } from "googleapis";
import { NextResponse, type NextRequest } from "next/server";
import twilio from "twilio";
import { z } from "zod";

const requestSchema = z.object({
  dryRun: z.boolean().default(true),
  gmail: z.object({
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    redirectUri: z.string().url().optional(),
    refreshToken: z.string().min(1),
    query: z.string().min(1),
    maxResults: z.number().int().min(1).max(10),
    includeBody: z.boolean().default(true),
    markAsRead: z.boolean().default(false),
  }),
  whatsapp: z.object({
    accountSid: z.string().min(1),
    authToken: z.string().min(1),
    from: z.string().min(1),
    to: z.string().min(1),
  }),
});

type GmailPayload = {
  headers?: Array<{ name?: string; value?: string }>;
  parts?: GmailPayload[];
  body?: { data?: string };
  mimeType?: string;
};

type GmailMessage = {
  id?: string;
  payload?: GmailPayload;
  snippet?: string;
  labelIds?: string[];
};

function getHeaderValue(headers: GmailPayload["headers"] | undefined, key: string) {
  if (!headers?.length) return "";
  const header = headers.find(
    (item) => item.name?.toLowerCase() === key.toLowerCase(),
  );
  return header?.value ?? "";
}

function decodeGmailBase64(input?: string) {
  if (!input) return "";
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const buffer = Buffer.from(normalized, "base64");
  return buffer.toString("utf-8");
}

function decodeBody(payload: GmailMessage["payload"] | undefined): string {
  if (!payload) {
    return "";
  }

  if (payload.body?.data) {
    return decodeGmailBase64(payload.body.data);
  }

  const parts = payload.parts ?? [];

  for (const part of parts ?? []) {
    if (part?.mimeType === "text/plain" && part.body?.data) {
      return decodeGmailBase64(part.body.data);
    }
  }

  return "";
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = requestSchema.parse(body);

    const clientId =
      parsed.gmail.clientId ?? process.env.GOOGLE_CLIENT_ID ?? undefined;
    const clientSecret =
      parsed.gmail.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? undefined;
    const redirectUri =
      parsed.gmail.redirectUri ??
      process.env.GOOGLE_REDIRECT_URI ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        {
          error:
            "Missing Google OAuth client. Provide clientId/clientSecret in the request body or environment.",
        },
        { status: 400 },
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri,
    );

    oauth2Client.setCredentials({
      refresh_token: parsed.gmail.refreshToken,
    });

    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    const listResponse = await gmail.users.messages.list({
      userId: "me",
      q: parsed.gmail.query,
      maxResults: parsed.gmail.maxResults,
    });

    const messages = (listResponse.data.messages ?? []) as Array<GmailMessage>;

    if (!messages.length) {
      return NextResponse.json({
        dryRun: parsed.dryRun,
        messages: [],
        dispatched: 0,
        results: [],
      });
    }

    const detailedMessages: Array<GmailMessage> = [];

    for (const message of messages) {
      if (!message.id) {
        continue;
      }

      const fullMessage = await gmail.users.messages.get({
        userId: "me",
        id: message.id,
        format: "full",
      });

      detailedMessages.push(fullMessage.data as GmailMessage);
    }

    const previewPayload = detailedMessages.map((message) => {
      const headers = message.payload?.headers ?? [];
      const subject = getHeaderValue(headers, "subject");
      const from = getHeaderValue(headers, "from");
      const body = parsed.gmail.includeBody
        ? decodeBody(message.payload)
        : undefined;

      return {
        id: message.id ?? "",
        subject,
        from,
        snippet: message.snippet ?? "",
        body,
      };
    });

    if (parsed.dryRun) {
      return NextResponse.json({
        dryRun: true,
        messages: previewPayload,
      });
    }

    const client = twilio(parsed.whatsapp.accountSid, parsed.whatsapp.authToken);

    const results: Array<{
      gmailMessageId: string;
      whatsappMessageSid: string;
    }> = [];

    for (const message of previewPayload) {
      if (!message.id) continue;

      const compiled = [
        "📬 Nouveau message Gmail détecté",
        message.subject ? `Sujet : ${message.subject}` : null,
        message.from ? `Expéditeur : ${message.from}` : null,
        "Aperçu :",
        message.snippet,
        message.body ? "\nContenu :\n" + message.body : null,
      ]
        .filter(Boolean)
        .join("\n");

      const twilioMessage = await client.messages.create({
        from: parsed.whatsapp.from,
        to: parsed.whatsapp.to,
        body: compiled,
      });

      results.push({
        gmailMessageId: message.id,
        whatsappMessageSid: twilioMessage.sid,
      });

      if (parsed.gmail.markAsRead) {
        await gmail.users.messages.modify({
          userId: "me",
          id: message.id,
          requestBody: {
            removeLabelIds: ["UNREAD"],
          },
        });
      }
    }

    return NextResponse.json({
      dryRun: false,
      dispatched: results.length,
      results,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: error.flatten(),
        },
        { status: 400 },
      );
    }

    const statusCode =
      typeof error === "object" && error && "statusCode" in error
        ? Number((error as { statusCode?: number }).statusCode)
        : 500;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unknown server error occurred",
        statusCode,
      },
      { status: statusCode || 500 },
    );
  }
}
