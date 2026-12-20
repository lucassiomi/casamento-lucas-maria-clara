# Wedding chat

The shared chat lives at `/api/chat` and requires the site's existing ChatGPT sign-in.
It is separate from planning state and JSON imports, so editing or restoring the guest list does not erase conversations.

## Activation

- Configure `OPENAI_API_KEY` as a **secret** with the native Sites runtime environment tools, after using the approved OpenAI Developers API-key workflow.
- `OPENAI_MODEL` is optional. The default is `gpt-5.6-terra`, the documented replacement for the earlier mini tier.
- Deploy a saved version after changing runtime secrets. Never put credentials into the HTML, source code, hosting manifest or browser storage.
- Without a key, the chat displays an activation notice and rejects generation requests. It does not synthesize fake answers.
- API usage uses the configured OpenAI project's billing. The server permits six requests per person per minute and 150 requests per UTC day, including retries. No tools, browsing or write actions are exposed to the model.

## Shared context

Each successful response saves a cumulative summary alongside the complete conversation history. The next request includes that summary, the latest 30 turns and current planning data. Summary compression is inherently lossy; the complete history stays available through pagination. Guest contact details are not included. Uploaded file contents are not sent; only provider fields already registered in the planner are available. The assistant can advise, but cannot edit the planning data.

Database leases serialize generation across participants. Request IDs prevent duplicate successful sends. Questions remain available for retry after model failures. Answers and summary are committed in a single fenced D1 batch.

## Validation

Run `node scripts/build-planner.mjs`, `node scripts/test-chat.mjs`, `node scripts/test-chat-ui.mjs`, and `./node_modules/.bin/tsc --noEmit`.
The automated tests use a fake OpenAI response and real SQLite schema. A real model smoke test is required after activation; never describe mocked responses as a successful live integration.

Official references:
- https://developers.openai.com/api/docs/models/gpt-5.6-terra
- https://developers.openai.com/api/docs/guides/conversation-state
- https://developers.openai.com/api/docs/guides/structured-outputs
