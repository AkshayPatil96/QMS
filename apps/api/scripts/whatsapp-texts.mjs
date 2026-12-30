// Sends the WhatsApp texts to Meta for approval; see docs/whatsapp.md. Without an account id it
// only prints them, so that a native speaker can check them first.
import { error, log } from 'node:console';
import { existsSync } from 'node:fs';
import process, { argv, env, exit, loadEnvFile } from 'node:process';
import { URL } from 'node:url';
import { metaUrl } from '../dist/modules/notifications/meta.js';
import {
  whatsappLanguages,
  whatsappTemplate,
  whatsappTexts,
} from '../dist/modules/notifications/whatsapp-texts.js';

const { AbortSignal, fetch } = globalThis;
const file = new URL('../../../.env', import.meta.url);
if (existsSync(file)) loadEnvFile(file);
const { WHATSAPP_ACCESS_TOKEN: token, APP_WEB_URL: webUrl } = env;
const accountId = argv[2];

if (accountId && !/^\d+$/.test(accountId)) {
  error('The WhatsApp business account id has only digits.');
  exit(1);
}
if (accountId && !(token && webUrl?.startsWith('https://'))) {
  error('Set WHATSAPP_ACCESS_TOKEN and the live https APP_WEB_URL.');
  exit(1);
}

for (const kind of Object.keys(whatsappTexts))
  for (const language of whatsappLanguages) {
    const name = `${whatsappTexts[kind].name} (${language})`;
    if (!accountId) {
      log(`${name}\n  ${whatsappTexts[kind].body[language]}\n`);
      continue;
    }
    const response = await fetch(`${metaUrl}/${accountId}/message_templates`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        whatsappTemplate(kind, language, new URL(webUrl).origin),
      ),
      signal: AbortSignal.timeout(20_000),
    });
    const { status, category, error: refusal } = await response.json();
    if (response.ok) log(`${name}: ${status}, ${category}`);
    else {
      error(`${name}: ${refusal?.error_user_msg ?? refusal?.message}`);
      process.exitCode = 1;
    }
  }
