// Only aggregate values cross the hosted chat boundary. No addresses, IDs or free-text records.
export function snapshot(s) {
  const recovering = s.status === 'recovery-needed';
  const lost = recovering && s.recovery?.event === 'beta-withdrawn';
  const hope = lost ? 0 : (s.plan?.lines || []).reduce((n,l) =>
    n + (l.ngoId === 'hope-tiffin-beta' ? l.quantity : 0), 0);
  return { status: s.status, total: s.totalMeals, placed: s.kitchenCoverage.allocated,
    unmet: s.kitchenCoverage.unmet, hope, seva: s.kitchenCoverage.allocated - hope,
    version: s.plan?.version || 0 };
}

export function answer(question, s, check) {
  const q = question.trim().toLowerCase();
  if (/^(hi|hello|hey|help|what can you do)\b[!?. ]*$/.test(q))
    return 'I can explain the kitchen split, check deadlines or show what happens if Hope cancels. Choose a question below to get started.';
  if (/sign.?up|login|sign in|how.*access|download/.test(q))
    return 'Open Command centre and select Plan 40 meals. The rescue workflow and guide work without registration or a model download.';
  if (/how.*(list|donate|add|offer).*food|restaurant portal/.test(q))
    return 'Choose Restaurant, enter a sample batch with quantity, allergens and deadlines, then check the plan in Command centre. Use fictional information only.';
  const a = snapshot(s);
  const idle = 'There is no current plan. Open Command Centre and choose Plan 40 meals to start the synthetic walkthrough.';
  const recovering = s.status === 'recovery-needed';
  const lost = recovering && s.recovery?.event === 'beta-withdrawn';
  const next = lost ? 'Hope withdrew. Dispatch is blocked. Recalculate to check Seva’s second window, then review the new plan.' :
    recovering ? 'The rider is unavailable. Recalculate and check for replacement transport before approval.' :
    s.status === 'completed' ? 'This simulation is complete.' :
    s.status === 'dispatched' ? 'This plan has already been dispatched in the simulation.' :
    a.unmet ? 'Review the unmet batches and alternative offers before approving a partial plan.' :
    'Review the allocation and transport checks. A person must approve dispatch.';
  if (/pickup code|password|api key|secret/.test(q))
    return 'Keep private codes out of chat. Hosted chat needs no visitor key. For the browser agent, use the settings gear and enter provider credentials only in the official settings.';
  if (/architecture|stack|built|technolog|protocol|runtime|manifest|source code/.test(q))
    return 'Four independently deployed websites publish agent manifests and network JSON. Their JavaScript networks run in the visitor’s browser. The coordinator uses deterministic checks for allocation. Hosted chat uses a separate server endpoint and cannot dispatch or call partners.';
  if (/vercel|deploy|hosting/.test(q))
    return 'The GitHub repository harshit-tomar-dev/rescuemesh feeds four Vercel projects. Each serves its own agentified folder. Only the coordinator needs hosted chat settings. See DEPLOY_VERCEL.md for deployment and verification.';
  if (/privacy|personal data|what.*shared|private|track/.test(q))
    return 'Use synthetic details only. Local answers read this browser’s state. Open-ended questions can send your message, recent hosted exchanges and aggregate counts to the provider. The assistant does not need a pickup code or address. There is no live GPS feed.';
  if (/real (food|donation|deliver|rescue)|is (this|it) real|impact|purpose|problem|benefit/.test(q))
    return 'RescueMesh is a working simulation for restaurant coordinators, kitchens and volunteer riders. It tests how to recover when an offer disappears. All meals and organizations here are synthetic. There are no verified deliveries or measured real-world impact figures.';
  if (/restaurant|create.*listing|list.*(food|meal|surplus)|donate|add.*batch/.test(q))
    return 'Open Restaurant portal and choose the Evening Harvest preset, or enter synthetic batches with quantities, ingredients, allergens, collection and safe-use deadlines. Review safety information before creating the listing. Open Command Centre for offers.';
  if (/\b(hi|hello|hey|help)\b|what can you/.test(q) && q.length < 35)
    return 'I can explain RescueMesh, check your meal counts and deadlines, or tell you why dispatch is blocked. Try “Current status” or “How do I list food?”';
  if (/who is|which kitchen|capacity|seva|hope tiffin|ngo/.test(q) && !/withdraw|recover|allocat|how many|milk|unmet|dairy|status/.test(q))
    return 'Seva Kitchen has 25 places in the first window and 15 in a recovery window. Hope Tiffin accepts up to 15 dairy-free meals. SwiftSeva offers transport. These are simulation capacities. Ask for current status to see actual placement in this simulation.';
  if (/withdraw|pulls? out|cancel|recover|what changed/.test(q)) {
    if (recovering) return next + ' ' + a.unmet + ' meals currently lack a kitchen.';
    if (s.recovery && s.plan) return 'Plan v' + a.version + ' now places ' + a.placed + ' of ' + a.total + ' meals. ' + next;
    return 'In the guided simulation, losing Hope’s offer leaves 15 meals without a kitchen. Dispatch stops. Recalculate to check Seva’s second window. The new plan requires fresh approval.';
  }
  if (/dispatch|approv|blocked|reject plan|send the rider/.test(q)) {
    if (!s.plan) return idle;
    if (recovering || ['completed','dispatched'].includes(a.status)) return next;
    const result = check();
    return result.ok ? 'The checks passed. Review the confirmation dialog yourself. Chat cannot dispatch.' :
      'Dispatch is blocked. ' + (result.reasons || [result.reason]).join(' ');
  }
  if (/deadline|how long|time left|collect by|safe.use/.test(q)) {
    if (!s.batches.length) return 'List a batch to see its deadlines. Collection and safe-use deadlines are checked separately.';
    return s.batches.map((b,i) => {
      const show = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : 'unknown';
      return 'Batch ' + (i+1) + ' · Collect by ' + show(b.collectionDeadline) + ' · Safe-use limit ' + show(b.verifiedSafeUseDeadline);
    }).join('\n') + '\nLocal times. A countdown alone cannot establish food safety.';
  }
  if (/milk|allerg|dairy|food safety|safe to/.test(q))
    return 'Hope accepts dairy-free meals. In Evening Harvest, B1 declares milk and wheat, so Hope rejects it. Seva takes B1. Missing safety information blocks matching. This simulation cannot certify food safety.';
  if (/volunteer|rider|transport|aarav/.test(q)) {
    if (recovering) return next;
    return s.plan?.transport?.volunteerName ? 'The plan lists ' + s.plan.transport.volunteerName + ' for simulated transport. ' + next : 'No rider is listed in the current plan.';
  }
  if (/status|current plan|how many|where.*meal|summary|unmet|allocat|who gets|what next|my plan|left over/.test(q)) {
    if (!s.plan) return a.total ? a.total + ' meals listed. No allocation yet. Check safety, collect offers and create a plan.' : idle;
    return a.placed + ' of ' + a.total + ' meals placed · ' + a.unmet + ' unmet\nSeva Kitchen ' + a.seva + ' · Hope Tiffin ' + a.hope + '\n' + next;
  }
  if (/network|peer|consent|agentic|interoperab/.test(q))
    return 'Network Explorer reads public manifests from four sites. To call a partner, open the advanced browser agent. It asks for consent before contact. The guided simulation uses simulated offers.';
  if (/demo|simulation|start|walkthrough|explain rescue|what does rescue|tell me about rescue|how.*work|what is rescuemesh/.test(q))
    return 'A restaurant lists batches. Two kitchens offer capacity and a rider offers transport. Open Command Centre, choose Plan 40 meals, simulate Hope withdrawing and recalculate. Review the revised allocation before deciding.';
  return null;
}

// An installed browser model runs locally. Never initiate a model download automatically.
export async function deviceAnswer(question, state, history, model = globalThis.LanguageModel) {
  if (!model?.availability) return null;
  let session;
  try {
    if (await model.availability() !== 'available') return null;
    session = await model.create({ initialPrompts: [{
      role: 'system',
      content: 'Answer only about RescueMesh, a synthetic food rescue simulation. Be concise. Seva has 25 places and 15 recovery places. Hope is dairy-free and has 15 places. SwiftSeva provides transport. Browser agents need consent. Deterministic rules decide allocation. Humans approve dispatch. You are read-only. Do not claim any action, real delivery or food safety certification. Current synthetic plan: ' + JSON.stringify(snapshot(state))
    }, ...history.slice(-4)] });
    const answer = await session.prompt(question, { signal: AbortSignal.timeout(18000) });
    return answer?.trim().slice(0, 4000) || null;
  } catch {
    return null;
  } finally {
    session?.destroy();
  }
}
