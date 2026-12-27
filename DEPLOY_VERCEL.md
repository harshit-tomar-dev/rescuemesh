# RescueMesh production update

Use the four existing projects in the harshit-tomar-devs-projects team. The shared GitHub repository is harshit-tomar-dev/rescuemesh. Keep main as the production branch. Do not import duplicates or connect the outer Downloads folder.

| Vercel project | Root Directory | Public site |
|---|---|---|
| rescuemesh-coordinator | agentified/rescuemesh | https://rescuemesh-coordinator.vercel.app |
| seva-kitchen-alpha | agentified/seva-kitchen-alpha | https://seva-kitchen-alpha.vercel.app |
| hope-tiffin-beta | agentified/hope-tiffin-beta | https://hope-tiffin-beta.vercel.app |
| swiftseva-riders | agentified/swiftseva-riders | https://swiftseva-riders.vercel.app |

## 1. Verify settings before pushing

1. Open https://vercel.com/dashboard and choose the team above. Open each project and go to Settings > Build and Deployment. Verify the root directory in the table. Use Other for the framework. Keep Build, Install and Output overrides off. The site files are already built.
2. Under Settings > Git, verify the connected repository. Under Settings > Environments > Production verify branch tracking for main. Keep preview access controls in place. Production must be accessible signed out.
3. Revoke the previously exposed key in Otari. Hosted Otari requires explicit activation. See docs/HOSTED_ASSISTANT.md for provider selection. For direct Gemini access, create a key in a Google AI Studio project with free quota and billing disabled. Open rescuemesh-coordinator > Settings > Environment Variables. Select Production and save the following separately. Keep credentials out of the repo, peer projects, screenshots, prompts and chat.

| Variable | Production value |
|---|---|
| GEMINI_API_KEY | Optional Google AI Studio key for direct Gemini access. Leave unset to use Vercel AI Gateway with deployment identity. |
| ALLOWED_ORIGIN | https://rescuemesh-coordinator.vercel.app |

4. Check for obsolete export or webhook credentials and remove them if present. Check Analytics and Speed Insights in each dashboard. Keep free access available through the end of judging. Confirm potential plan costs before enabling paid features.

## 2. Publish the prepared local update

Run in PowerShell from C:\Users\harsh\Downloads\Rescuemesh\rescuemesh. Use Node 22 or later, with the official agentic-web checkout next to this repository. Production origins are already committed. No restamping is needed while domains stay the same.

~~~powershell
git status -sb
npm.cmd run check:partner
git log -1 --oneline
~~~

Stop if a check fails, if the working tree has unexpected changes or if you are on a different branch. For the prepared commit, publish with this command.

~~~powershell
git push origin main
~~~

Vercel deploys from Git. Check Deployments in all four projects for the pushed commit and Ready status. An unchanged project may skip a build. If you changed only environment variables, use Deployments > latest production deployment > ... > Redeploy. Verify the production domain, not a preview URL.

## 3. Verify before recording

- In a private window, open /api/health on the coordinator. Check the configured flags. This only tests configuration. Ask hosted chat a real question and confirm /api/chat returns HTTP 200 with an actual reply. A written guide response does not count.
- For HTTP 502, open the coordinator's Logs, filter by /api/chat and look for Hosted chat upstream HTTP status. Investigate authorization or model access for 401/403, model and request configuration for 400/404, and quota or rate limits for 429. Never post secret values or raw provider responses.
- Open /network.html and verify all four manifests. Discovery alone does not prove agent communication. Use the advanced settings with your own provider account, decline one peer request, then start a fresh request and allow once. Verify consent precedes network contact. Keep credentials off camera.
- Open /command.html in a clean session. Plan 40 meals, simulate Hope withdrawing, verify 25 placed and 15 unmet, then recalculate. Verify 40 placed, fresh approval required and Reject leaves dispatch untouched. Repeat on mobile.
- Run the official checks below in PowerShell with Chrome installed. Inspect each result. Scripted tests skip the real model. Follow the official conformance README for real-model verification using a fresh restricted credential in a private environment.

~~~powershell
$sites = Get-Content scripts/origins.production.json -Raw | ConvertFrom-Json
foreach ($entry in $sites.PSObject.Properties) {
  $network = $entry.Name.Replace('-','_')
  $options = @('--origin', $sites.rescuemesh)
  if ($entry.Name -eq 'rescuemesh') {
    $network = 'rescuemesh_coordinator'
    $options = @()
  }
  node ../agentic-web/skills/agentify-website/scripts/check_partner.mjs "$($entry.Value)/$network" @options
  if ($LASTEXITCODE) { throw "Partner check failed for $network" }
  node ../agentic-web/conformance/check_site.mjs $entry.Value --scripted-only --chrome "C:/Program Files/Google/Chrome/Application/chrome.exe"
  if ($LASTEXITCODE) { throw "Page check failed for $network" }
}
~~~

If a release breaks a flow, use the affected project's Deployments page to restore the last known good production deployment. Keep the four origins compatible and fix the Git branch before publishing again.

References: https://vercel.com/docs/deployments/git and https://vercel.com/docs/environment-variables/managing-environment-variables
