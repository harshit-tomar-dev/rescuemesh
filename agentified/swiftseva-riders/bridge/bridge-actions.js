// Bridge-shared actions for SwiftSeva Riders (Volunteer Transport).
// Reads return only what the public page shows (first names, vehicle,
// capacity, insulation, ETA, availability - no phone numbers), so
// callerOrigins is ['*']. The assignment write is exact-origin only and
// confirms in a window on this site (see assign-window.js); never '*'.
import { store } from '../js/store.js';
import { definition as assignDefinition, start as assignStart } from './assign-window.js';

// PACKAGING: local origins, replaced with production HTTPS origins before hosting.
const MAIN_ORIGIN = 'https://rescuemesh-coordinator.vercel.app';
const PAGE_LINK = 'https://swiftseva-riders.vercel.app/';

function safe(fn) {
  return async (args, context) => {
    try {
      const result = await fn(args || {}, context);
      return result === undefined ? { ok: false, reason: 'No result was produced.' } : result;
    } catch (error) {
      return { ok: false, reason: 'The SwiftSeva action could not be completed: '
        + (error && error.message ? error.message : 'unknown error') };
    }
  };
}

export const actions = [
  {
    name: 'get_transport_state',
    description: 'Read the SwiftSeva Riders public roster first, in the same turn, before '
      + 'evaluating or assigning transport: first names, vehicle type, meal capacity, insulated '
      + 'box, ETA estimate, availability, demo label and page link. Returns only what the public '
      + 'page shows; there are no phone numbers and no live GPS. Never ask the visitor for '
      + 'personal details, exact addresses or phone numbers.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: ['*'],
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: safe(async () => ({ ...store.getPublicState(), pageLink: PAGE_LINK,
      mainLink: MAIN_ORIGIN + '/' })),
  },
  {
    name: 'evaluate_transport_offer',
    description: 'Evaluate whether a SwiftSeva volunteer can collect a surplus-food pickup. '
      + 'Call get_transport_state first in the same turn, then call this with the meal count, '
      + 'pickup area (area only, never an exact address), whether an insulated box is needed '
      + '(true for hot or temperature-sensitive food) and destination area names. '
      + 'Reply to the caller in exactly this fixed format, copying values from the result and '
      + 'inventing nothing: "Offer ID: <offerId> | Rider: <firstName> (<volunteerId>) | Vehicle: '
      + '<vehicleType> | Capacity: <capacityMeals> | ETA: <etaMinutes> | Meals: <meals> | Rejections: <firstName>: <reason>; ... | Expires: <expiresAt> | Summary: '
      + '<summary>". Include the offered rider or state plainly that no rider is eligible, list '
      + 'every rejection reason, and give the offer expiry. Never ask the visitor for names, '
      + 'contact details, exact addresses or codes.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: ['*'],
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['meals'],
      properties: {
        meals: { type: 'integer', minimum: 1, maximum: 500 },
        pickupArea: { type: 'string', minLength: 1, maxLength: 80 },
        needsInsulated: { type: 'boolean' },
        destinationAreas: { type: 'array', maxItems: 5,
          items: { type: 'string', minLength: 1, maxLength: 80 } },
      },
    },
    execute: safe(async (args) => store.evaluateOffer(args)),
  },
  { ...assignDefinition(), execute: safe(assignStart) },
];

export function registerActions(actionsFacade) {
  const register = typeof actionsFacade === 'function'
    ? actionsFacade
    : actionsFacade.register.bind(actionsFacade);
  for (const action of actions) register(action);
  return actions;
}
export default registerActions;
