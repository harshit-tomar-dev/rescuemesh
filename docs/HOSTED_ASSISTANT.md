# RescueMesh assistant

Current plan questions use local project rules. For open-ended questions, the coordinator first checks for an already installed browser model via the Prompt API. It does not start a download. If unavailable, the chat uses /api/chat. Device and hosted histories stay separate and New chat clears both. The official browser agent for peer calls has its own settings and consent controls.

## Production configuration

Vercel project rescuemesh-coordinator, Settings > Environment Variables > Production.

- To use Google directly, set GEMINI_API_KEY from a Google AI Studio project with free-tier quota. Keep billing disabled if you want to avoid charges. Redeploy the coordinator. Only the server function uses the key.
- Without this variable, the server uses Vercel AI Gateway with a per-request deployment identity. Gateway access requires an eligible model and an eligible account. No payment method or top-up is configured by this code.
- The default hosted model is Gemini 3.1 Flash Lite. ALLOWED_ORIGIN can be set to https://rescuemesh-coordinator.vercel.app.
- Revoke any exposed credentials. Remove obsolete hosted Otari variables from Vercel. Never post secrets to chat or GitHub.

GET /api/health reports configuration, not successful inference. Verify a free-form prompt through POST /api/chat. Only synthetic demo data belongs in the chat. A request may include previous hosted messages and aggregate counts. The server logs provider status codes and coarse error categories without response bodies. Rate limiting is per function instance. For public deployments monitor quotas at the provider.
