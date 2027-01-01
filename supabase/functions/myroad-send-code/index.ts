// Spedisce per email il codice che collega un dispositivo a un profilo di My Road. Le credenziali
// SMTP restano sul server, in reporting_config: la tabella è di GestionaleTabacchi, che condivide il
// database e la casella di posta. Qui si legge soltanto.
// verify_jwt è disattivato perché il gioco usa una chiave publishable, che non è un JWT: l'abuso è
// frenato dai limiti di invio in myroad_reserve_code.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const MAX_REQUEST_CHARS = 2_000;
const EMAIL_PATTERN = /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]{2,}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 32 simboli, quindi un byte modulo 32 è uniforme. Mancano 0, 1, I e O, facili da confondere.
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 12;

// Il gioco gira su più origini (Pages, Pi, exe, APK) e la richiesta non usa cookie.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
};

const reply = (status: string, code: number) => Response.json({ status }, { status: code, headers: CORS_HEADERS });

function createCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  const symbols = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
  return symbols.replace(/(.{4})(?=.)/g, "$1-");
}

function buildMessage(code: string, nickname: string | null): string {
  return [
    nickname ? `Ecco il codice del tuo profilo "${nickname}":` : "Ecco il codice per salvare il tuo profilo:",
    "",
    `    ${code}`,
    "",
    "Scrivilo nel gioco per completare il collegamento. Puoi usarlo su tutti i tuoi dispositivi: la",
    "classifica sarà una sola.",
    "",
    "Vale solo l'ultimo codice ricevuto. Se lo perdi, chiedine un altro dal gioco con questa email.",
    "Se non l'hai chiesto tu, ignora questo messaggio e non dare il codice a nessuno.",
    "",
    "My Road - L'Ascesa",
  ].join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "POST") return reply("invalid", 405);

  let email = "";
  let deviceId = "";
  try {
    const raw = await req.text();
    if (raw.length > MAX_REQUEST_CHARS) return reply("invalid", 413);
    const payload = JSON.parse(raw);
    if (typeof payload?.email === "string") email = payload.email.trim();
    if (typeof payload?.deviceId === "string") deviceId = payload.deviceId;
  } catch {
    return reply("invalid", 400);
  }
  if (email.length > 254 || !EMAIL_PATTERN.test(email) || !UUID_PATTERN.test(deviceId)) return reply("invalid", 400);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const reservation = await supabase.rpc("myroad_reserve_code", { p_email: email, p_device_id: deviceId });
  if (reservation.error) {
    console.error("myroad_reserve_code", reservation.error.message);
    return reply("send_failed", 500);
  }
  if (reservation.data.status !== "ok") return reply(reservation.data.status, 429);

  const config = await supabase
    .from("reporting_config")
    .select("smtp_host, smtp_user, smtp_password, from_email")
    .limit(1)
    .single();
  if (config.error) {
    console.error("reporting_config", config.error.message);
    return reply("send_failed", 500);
  }

  const code = createCode();
  try {
    // Porta 465: le Edge Function non possono collegarsi alle porte 25 e 587.
    const transport = nodemailer.createTransport({
      host: config.data.smtp_host,
      port: 465,
      secure: true,
      auth: { user: config.data.smtp_user, pass: config.data.smtp_password },
    });
    await transport.sendMail({
      from: { name: "My Road - L'Ascesa", address: config.data.from_email },
      to: { name: "", address: email },
      subject: "Il tuo codice di My Road",
      text: buildMessage(code, reservation.data.nickname),
    });
  } catch (error) {
    console.error("smtp", error instanceof Error ? error.message : String(error));
    return reply("send_failed", 502);
  }

  // Dopo l'invio: se l'email non parte, il codice precedente resta valido.
  const stored = await supabase.rpc("myroad_store_code", { p_email: email, p_code: code });
  if (stored.error) {
    console.error("myroad_store_code", stored.error.message);
    return reply("send_failed", 500);
  }

  // La risposta non dice se l'indirizzo era già collegato a un profilo.
  return reply("sent", 200);
});
