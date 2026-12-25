import test from 'node:test';
import assert from 'node:assert/strict';
const { App } = await import('../../agentified/rescuemesh/app.js');
const { store } = await import('../../agentified/swiftseva-riders/js/store.js');
const P = App.page;

function setup() {
  P.resetOperation();
  P.createListing({ preset: 'evening-harvest' });
  const r = store.evaluateOffer({ meals: 40, needsInsulated: true, pickupArea: 'Indiranagar' });
  for (const [ngoId, sourceNetworkUrl, lines] of [
    ['seva-kitchen-alpha', 'http://localhost:8081/seva_kitchen_alpha', [['B1', 25]]],
    ['hope-tiffin-beta', 'http://[::1]:8082/hope_tiffin_beta', [['B2', 10], ['B3', 5]]]]) {
    P.recordPeerOffer({ sourceNetworkUrl, ngoId, offerId: ngoId,
      lines: lines.map(([batchId, quantity]) => ({ batchId, quantity })), expiresAt: r.expiresAt });
  }
  return { sourceNetworkUrl: 'http://127.0.0.1:8083/swiftseva_riders', offerId: r.offerId,
    volunteerId: r.volunteerId, vehicleType: r.vehicleType, capacityMeals: r.capacityMeals,
    etaMinutes: r.etaMinutes, expiresAt: r.expiresAt };
}

test('real rider output reaches dispatch only with all references', () => {
  assert.equal(P.recordTransportOffer(setup()).ok, true);
  const { plan } = P.createRescuePlan();
  assert.equal(plan.transport.volunteerName, 'Aarav');
  assert.equal(P.checkDispatch({ demoOverride: true }).ok, false);
  P.recordReservationRef({ ngoId: 'seva-kitchen-alpha', reference: 'R1' });
  P.recordReservationRef({ ngoId: 'hope-tiffin-beta', reference: 'R2' });
  assert.equal(P.checkDispatch().ok, false);
  P.recordAssignmentRef({ reference: 'RIDE1' });
  const check = P.checkDispatch();
  assert.equal(check.ok, true, check.reason);
  assert.equal(P.confirmDispatch({ expectedVersion: check.version, idempotencyKey: 'k' }).ok, true);
});

test('missing or invalid rider replies are refused', () => {
  const good = setup();
  const bad = [{ volunteerId: undefined }, { volunteerId: 'nobody' }, { capacityMeals: undefined },
    { capacityMeals: 500 }, { volunteerId: 'meera', vehicleType: 'bicycle', capacityMeals: 20 },
    { etaMinutes: undefined }, { expiresAt: new Date(0).toISOString() },
    { expiresAt: new Date(Date.now() + 86400000).toISOString() },
    { sourceNetworkUrl: 'http://localhost:8081/seva_kitchen_alpha' }];
  for (const change of bad) {
    assert.equal(P.recordTransportOffer({ ...good, ...change }).ok, false, JSON.stringify(change));
  }
});

test('audit entries keep their summary, actor and type', () => {
  setup();
  const entry = P.getState().audit.at(-1);
  assert.equal(entry.actor, 'agent');
  assert.equal(entry.type, 'offer-recorded');
  assert.match(entry.summary, /Offer recorded/);
});
