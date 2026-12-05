# AI phone agent: setup in about 15 minutes

The agent answers calls to your business number 24 hours a day in **English, Telugu, Hindi, Tamil, Kannada or Malayalam**. The caller picks a language with a key press, then talks. The agent finds out the type of move, the from-city, the to-city, a rough date and the caller's name, and the team calls back. It can hand the call to a person at any time.

What it will **not** do (written into its instructions, see `systemPrompt()` in `src/server/lib/voice.js`): quote a price, discount or time slot; promise damage cover or claim settlement; claim live GPS tracking; invent facts. For cost it says the team gives a written quote after the free survey.

Every call ends as a record, exactly once:

- **Full details** (name, mobile, from, to): goes through the normal lead pipeline (`/api/lead`), so you get the WhatsApp alert, the mover routing, the KV record and the entry in the staff desk (`/staff/`), with source `voice`.
- **Partial details, hang-up, no speech, AI unreachable, transfer**: stored as a **callback request** in the same staff list (source `voice-callback`) and the owner gets a WhatsApp alert if `OWNER_NOTIFY_WHATSAPP` is set.

## What you need

| Item | Where | Cost note |
|---|---|---|
| Twilio account and an Indian voice number | twilio.com (Indian numbers need a regulatory bundle, Twilio guides you) | Per-minute calls plus text-to-speech and speech recognition |
| `ANTHROPIC_API_KEY` | already used by the chat box and scanners | A few cents per call |
| `PH_KV` binding | already in `wrangler.jsonc` | none |
| `TWILIO_AUTH_TOKEN` | Twilio Console > Account > API keys & tokens > Auth Token | none |
| `TEAM_PHONE` | a **person's mobile** for hand-over | none |

## Steps

1. Deploy this version (`npm run deploy`).
2. Add the two secrets (Workers & Pages > packershub > Settings > Variables and Secrets, type **Secret**, or `npx wrangler secret put NAME`):
   - `TWILIO_AUTH_TOKEN`
   - `TEAM_PHONE` (for example `9876543210` or `+919876543210`). **It must not be the Twilio number.** If the team phone is the same number the agent answers, a transfer would ring in a circle.
3. Twilio Console > Phone Numbers > your number > Voice Configuration:
   - **A call comes in**: Webhook, **POST**, `https://www.packershub.in/api/voice/incoming`
   - **Call status changes**: Webhook, **POST**, `https://www.packershub.in/api/voice/status`
4. Call the number from your own phone and test: language menu, one full move enquiry, one "I want to speak to a person", one hang-up halfway. Check `/staff/` for the three records.
5. When you are happy, set `voiceAgent: true` in `src/config/site.js` (it only adds one line to `llms-full.txt`) and redeploy.

If your business number is a normal SIM number, forward it to the Twilio number (call forwarding on no answer or busy), or publish the Twilio number as the AI line.

## Safe by design

- **Signature check.** Every webhook is verified with `X-Twilio-Signature`. Without `TWILIO_AUTH_TOKEN` nothing is trusted, and a wrong signature gets 403.
- **Half-configured = no agent.** The agent answers only when `TWILIO_AUTH_TOKEN`, `ANTHROPIC_API_KEY` and the KV binding are all present. Otherwise the call is passed to `TEAM_PHONE` (or a callback message is played). It never answers half-set-up.
- **Caller words are data.** Control tags typed or spoken by a caller are removed before the model sees them. The model can only speak, add lead details, ask for a transfer or ask to end the call. Lead fields are re-validated (10-digit mobile, ISO date, known move type) before they are stored.
- **No double leads.** The call id is used as the lead's dedupe id, and the status webhook records a call only if the call has not been recorded yet.
- **Slow AI never strands a caller.** The AI call has a 9-second limit (Twilio waits about 15). On a timeout or error the caller goes to a person and the call is recorded.
- **Loop guard.** After 10 caller turns, or 3 silent turns, the agent wraps up or hands over.

## Tuning

- **Voices.** The voice ids in `VOICE_LANGUAGES` (`src/server/lib/voice.js`) are Twilio's Google voices. Twilio renames voices now and then: if a language sounds wrong, open Twilio Console > Voice > Settings > Text-to-speech, pick a current voice for that language and paste its id.
- **Wording and rules.** Everything the agent may say lives in `systemPrompt()`. Change it there, run `npm test`, deploy.
- **Model.** `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`), same as the chat box.

## Known limits

- Call memory is kept in Workers KV, which can lag a few seconds between data centres. Twilio normally reaches the same one for a whole call, and a lag only means the agent asks something once more. If you see this often, move the call state to a Durable Object.
- Speech recognition of names and city names in regional languages is not perfect. The record keeps what the caller said (the note field), and the team confirms on the call back.
- The agent does not record audio. Twilio's own call recording is off unless you switch it on in Twilio, and then your privacy page must say so.
