import { missingVoiceSettings, voiceProvider } from "../_shared/voiceProvider.ts";
import { openAiFailure } from "../_shared/openAiFailure.ts";
import { z } from "npm:zod@4";
import { isSupportedWav, MAX_WAV_BYTES } from "../_shared/wav.ts";

import { aiCaller, aiJson as json, aiPreflight, chargeAiQuota } from "../_shared/aiAccess.ts";

const transcription = z.object({ text: z.string().trim().min(1) });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return aiPreflight();
  if (request.method !== "POST") return json({ error: "method" }, 405);
  const caller = await aiCaller(request);
  if (caller.error) return caller.error;
  const provider = voiceProvider("transcribe", (name) => Deno.env.get(name));
  if (!provider) {
    // Setting names only, never values, so the owner can see what to add in Edge Function secrets.
    console.error("voice setup incomplete, missing:", missingVoiceSettings("transcribe", (name) => Deno.env.get(name)).join(", "));
    return json({ error: "configuration" }, 503);
  }

  if (request.headers.get("content-type") !== "audio/wav" || !request.body) {
    return json({ error: "audio" }, 415);
  }
  if (Number(request.headers.get("content-length")) > MAX_WAV_BYTES) {
    return json({ error: "limit" }, 413);
  }

  const bytes = new Uint8Array(MAX_WAV_BYTES);
  let size = 0;
  const reader = request.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > MAX_WAV_BYTES) {
        void reader.cancel().catch(() => {});
        return json({ error: "limit" }, 413);
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } catch {
    return json({ error: "audio" }, 400);
  } finally {
    reader.releaseLock();
  }
  const audio = bytes.buffer.slice(0, size);
  if (!isSupportedWav(audio)) return json({ error: "audio" }, 400);

  const denied = await chargeAiQuota(caller);
  if (denied) return denied;

  const form = new FormData();
  form.set("file", new Blob([audio], { type: "audio/wav" }), "recording.wav");
  form.set("model", provider.model);
  // The worker's chosen interface language; anything else falls back to Hindi.
  const requested = new URL(request.url).searchParams.get("language");
  const language = ["en", "kn", "ta", "te", "mr", "bn"].includes(requested ?? "") ? requested! : "hi";
  form.set("language", language);

  try {
    const response = await fetch(provider.url, {
      method: "POST",
      headers: provider.headers,
      redirect: "error",
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return json({ error: await openAiFailure(response, "upstream") }, 502);
    const result = transcription.safeParse(await response.json());
    if (!result.success) return json({ error: "emptyTranscript" }, 502);
    return json({ text: result.data.text });
  } catch {
    return json({ error: "upstream" }, 502);
  }
});
