# RescueMesh — Testing

Commands (from repo root):

```shell
node scripts/package_sites.mjs        # copy shared/, verify runtime hashes
node scripts/check_all.mjs            # build + build --check x4, test suites
node scripts/check_all.mjs --partner  # + serve 4 local origins, check_partner
node --test tests/regression/plain-prototype.test.mjs tests/unit/core.test.mjs
node --test agentified/<site>/tests/agentified.test.mjs
```

Suites: recreated 21-test regression baseline against preserved `sites/`
(original test files were unavailable; not claimed preserved), unit tests for
safety/matching/allocation/recovery/idempotency, per-site agent tests
(manifest/network/actions/bridge policy/dialogs/headers/privacy scan).

Official checks: `build_network.mjs` + `--check` per site; `check_partner.mjs`
main→each peer and each peer as callee against locally served origins
(`serve_site.mjs` sends CORS). Conformance: `node conformance/check_site.mjs
<url>` needs Chrome/Chromium; locally `--local-site`, in production against
each deployed HTTPS URL. PASS is claimed only from actual checker output.
The checker never contacts partners, so interoperability evidence comes from
partner checks + live consent/window verification with a visitor key.
