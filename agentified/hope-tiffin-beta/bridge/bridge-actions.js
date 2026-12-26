// Bridge-shared actions for Hope Tiffin Trust (NGO Beta).
// Reads return only what the public page shows, so callerOrigins is ['*'].
// The reservation write is exact-origin only and confirms in a window on
// this site (see reserve-window.js); it is never '*'.
import { store } from '../js/store.js';
import { definition as reserveDefinition, start as reserveStart } from './reserve-window.js';

// PACKAGING: local origins, replaced with production HTTPS origins before hosting.
const MAIN_ORIGIN = 'https://rescuemesh-coordinator.vercel.app';
const PAGE_LINK = 'https://hope-tiffin-beta.vercel.app/';

const ALLERGENS = ['milk', 'wheat', 'gluten', 'peanut', 'tree-nuts', 'egg', 'soy',
  'sesame', 'mustard', 'celery', 'fish', 'shellfish', 'unknown'];

function safe(fn) {
  return async (args, context) => {
    try {
      const result = await fn(args || {}, context);
      return result === undefined ? { ok: false, reason: 'No result was produced.' } : result;
    } catch (error) {
      return { ok: false, reason: 'The Hope Tiffin Trust action could not be completed: '
        + (error && error.message ? error.message : 'unknown error') };
    }
  };
}

export const actions = [
  {
    name: 'get_ngo_state',
    description: 'Read Hope Tiffin Trust (NGO Beta) public state first, in the same turn, before '
      + 'evaluating or reserving anything: capacity per receiving window, accepted categories, '
      + 'allergen restrictions, withdrawn status, demo label and page link. Returns only what the '
      + 'public page shows. Never ask the visitor for personal details, exact addresses or phone '
      + 'numbers; this site neither needs nor accepts them.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: ['*'],
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: safe(async () => ({ ...store.getPublicState(), pageLink: PAGE_LINK,
      mainLink: MAIN_ORIGIN + '/' })),
  },
  {
    name: 'evaluate_capacity_offer',
    description: 'Evaluate whether Hope Tiffin Trust (NGO Beta) can take surplus-food batches. '
      + 'Call get_ngo_state first in the same turn, then call this with per-batch quantities, '
      + 'declared allergens, vegetarian/vegan flags, pickup area (area only, never an exact '
      + 'address) and collection deadline. Set includeSecondWindow only on a recovery re-ask '
      + 'after another kitchen withdrew; the second window is a recovery window. '
      + 'Reply to the caller in exactly this fixed format, copying values from the result and '
      + 'inventing nothing: "Offer ID: <offerId> | Lines: <batchId> x<quantity> in <windowLabel> '
      + '(<windowId>); ... | Rejections: <batchId>: <reason>; ... | Expires: <expiresAt> | '
      + 'Summary: <summary>". Include every accepted line, every rejection with its reason, the '
      + 'window for each line and the offer expiry. Never ask the visitor for names, contact '
      + 'details, exact addresses or codes.',
    effect: 'read',
    availability: 'bridge',
    callerOrigins: ['*'],
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['batches'],
      properties: {
        batches: {
          type: 'array', minItems: 1, maxItems: 10,
          items: {
            type: 'object', additionalProperties: false,
            required: ['batchId', 'quantity'],
            properties: {
              batchId: { type: 'string', enum: ['B1', 'B2', 'B3', 'custom'] },
              quantity: { type: 'integer', minimum: 1, maximum: 500 },
              allergens: { type: 'array', maxItems: 13,
                items: { type: 'string', enum: ALLERGENS } },
              vegetarian: { type: 'boolean' },
              vegan: { type: 'boolean' },
              category: { type: 'string', enum: ['cooked-meals'] },
            },
          },
        },
        pickupArea: { type: 'string', minLength: 1, maxLength: 80 },
        collectionDeadline: { type: 'string', maxLength: 40 },
        includeSecondWindow: { type: 'boolean' },
      },
    },
    execute: safe(async (args) => store.evaluateOffer(args)),
  },
  { ...reserveDefinition(), execute: safe(reserveStart) },
];

export function registerActions(actionsFacade) {
  const register = typeof actionsFacade === 'function'
    ? actionsFacade
    : actionsFacade.register.bind(actionsFacade);
  for (const action of actions) register(action);
  return actions;
}
export default registerActions;
