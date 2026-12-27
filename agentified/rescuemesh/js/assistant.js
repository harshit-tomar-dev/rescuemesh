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
  if (/withdraw|pulls? out|cancel|recover|what changed/.test(q)) {
    if (recovering) return next + ' ' + a.unmet + ' meals currently lack a kitchen.';
    if (s.recovery && s.plan) return 'Plan v' + a.version + ' now places ' + a.placed + ' of ' + a.total + ' meals. ' + next;
    return 'In the guided demo, losing Hope’s offer leaves 15 meals without a kitchen. Dispatch stops. Recalculate to check Seva’s second window. The new plan requires fresh approval.';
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
    return 'Hope accepts dairy-free meals. In Evening Harvest, B1 declares milk and wheat, so Hope rejects it. Seva takes B1. Missing safety information blocks matching. This demo cannot certify food safety.';
  if (/volunteer|rider|transport|aarav/.test(q)) {
    if (recovering) return next;
    return s.plan?.transport?.volunteerName ? 'The plan lists ' + s.plan.transport.volunteerName + ' for simulated transport. ' + next : 'No rider is listed in the current plan.';
  }
  if (/status|current|how many|where.*meal|summary|unmet|allocat|who gets|what next|my plan|left over/.test(q)) {
    if (!s.plan) return a.total ? a.total + ' meals listed. No allocation yet. Check safety, collect offers and create a plan.' : idle;
    return a.placed + ' of ' + a.total + ' meals placed · ' + a.unmet + ' unmet\nSeva Kitchen ' + a.seva + ' · Hope Tiffin ' + a.hope + '\n' + next;
  }
  if (/network|peer|consent|agentic|interoperab/.test(q))
    return 'Network Explorer reads public manifests from four sites. To call a partner, open the advanced browser agent. It asks for consent before contact. The guided demo uses simulated offers.';
  if (/demo|start|walkthrough|how.*work|what is rescuemesh/.test(q))
    return 'A restaurant lists batches. Two kitchens offer capacity and a rider offers transport. Open Command Centre, choose Plan 40 meals, simulate Hope withdrawing and recalculate. Review the revised allocation before deciding.';
  return null;
}
