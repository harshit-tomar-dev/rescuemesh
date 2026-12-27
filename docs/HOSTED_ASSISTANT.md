# RescueMesh assistant

Choose **Enable local AI** in the coordinator chat to run [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) (Apache 2.0) using the bundled wllama 2.4.0 single-threaded WebAssembly build (MIT). This opt-in download is about 429 MB. Allow browser storage and use a desktop with enough free memory. After loading, typed questions generate locally. Quick prompts use the project guide. A small language model can make mistakes. Use the dashboard for decisions. The local model never sends messages to the hosted API or controls dispatch. It is separate from the official agent runtime.

Current plan questions use local project rules. For open-ended questions, the coordinator first checks for an already installed browser model via the Prompt API. It does not start a download. If unavailable, the chat uses /api/chat. Device and hosted histories stay separate and New chat clears both. The official browser agent for peer calls has its own settings and consent controls.

## Production configuration

Vercel project rescuemesh-coordinator, Settings > Environment Variables > Production.

- To use Google directly, set GEMINI_API_KEY from a Google AI Studio project with free-tier quota. Keep billing disabled if you want to avoid charges. Redeploy the coordinator. Only the server function uses the key.
- Without this variable, the server uses Vercel AI Gateway with a per-request deployment identity. Gateway access requires an eligible model and an eligible account. No payment method or top-up is configured by this code.
- The default hosted model is Gemini 3.1 Flash Lite. ALLOWED_ORIGIN can be set to https://rescuemesh-coordinator.vercel.app.
- Revoke any exposed credentials. For optional hosted Otari, set a fresh OTARI_API_KEY and OTARI_MODEL, then set RESCUEMESH_PROVIDER to otari and redeploy. This overrides Gemini and Gateway. Setting the key alone does not activate an old account. Never post secrets to chat or GitHub.

GET /api/health reports configuration, not successful inference. Verify a free-form prompt through POST /api/chat. Only synthetic demo data belongs in the chat. A request may include previous hosted messages and aggregate counts. The server logs provider status codes and coarse error categories without response bodies. Rate limiting is per function instance. For public deployments monitor quotas at the provider.
