# RescueMesh — Network Protocol (as implemented)

- Each site publishes `agent-manifest.json`, resolved `<network>.network.json`
  (built by the official `build_network.mjs` from authored `.hocon`),
  `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`, and
  `bridge/action-bridge.html` + `bridge/agent-manifest.json` (generated, never
  hand-edited).
- A partner is a tool named by its full network URL
  (`<origin>/<network_name>`), listed in the caller's `allowed_peers` with
  `peer_policy.mode: "closed"` and a `link_labels` consent-card name.
- Consent card appears before any partner contact; partner receives only the
  request text (no chat history, no private context). Limits: 4 partner
  calls/message, 1 per partner, on the visitor's key.
- Partner answers are agent text, not guaranteed structured JSON. Peers reply
  in fixed format (offer ID, per-batch quantities, window, expiry, rejections);
  main records them via schema-validated actions with provenance labels.
- Bridge shared reads run in a hidden frame on the peer origin against its
  published demo state. Public capacity/vehicle reads allow `callerOrigins:
  ["*"]` (public-page facts only). Shared writes (reservation/assignment) run
  in a confirmation window on the peer origin, exact caller origins only,
  never `*`; the caller receives only a reference and summary.
- Exact pickup address, phone and pickup code never cross origins. The pickup
  code is private context (`sly_data`, upstream only).
- Public agent files are served with CORS `*` (see `vercel.json` per site);
  bridge resources get no framing denial so caller sites can load them.
