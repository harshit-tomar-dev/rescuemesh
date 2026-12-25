// Registers Seva Kitchen (NGO Alpha) operations with the agent runtime.
// Only names in agent-manifest.json actions.agentTools become website_* tools.
// Business rules live in app.js / js/store.js / js/core.js; this file only wraps them.
// The bridge-only request_capacity_reservation is registered in bridge/bridge-actions.js.
import { App } from "./app.js";

const ALLERGENS = ["milk", "wheat", "gluten", "peanut", "tree-nuts", "egg", "soy",
  "sesame", "mustard", "celery", "fish", "shellfish", "unknown"];
const linesSchema = {
  type: "array", minItems: 1, maxItems: 10,
  items: {
    type: "object", additionalProperties: false,
    required: ["batchId", "quantity"],
    properties: {
      batchId: { type: "string", enum: ["B1", "B2", "B3", "custom"], description: "Batch id from the offer." },
      quantity: { type: "integer", minimum: 1, maximum: 500, description: "Meals to reserve for this batch." },
      windowId: { type: "string", enum: ["alpha-window-1", "alpha-window-2"], description: "Receiving window id from the offer." },
    },
  },
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.evaluateOfferAction());
    actions.register(SiteActions.updateCapacityAction());
    actions.register(SiteActions.checkReservationAction());
    actions.register(SiteActions.reserveAction());
  }

  static getStateAction() {
    return {
      name: "get_ngo_state",
      description: "Read Seva Kitchen (NGO Alpha)'s public demo profile: capacity total, reserved and available, accepted categories and dietary rules, allergen restrictions, storage, receiving windows, withdrawn status, and page link. Call it before answering about capacity or restrictions.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static evaluateOfferAction() {
    return {
      name: "evaluate_capacity_offer",
      description: "Evaluate a per-batch capacity request with this kitchen's deterministic rules. Read-only. Returns a fixed-format offer: offer ID, per-batch accepted quantities and window, expiry, and rejections with exact reasons. The second window is used only when includeSecondWindow is true on a recovery re-ask.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["batches"],
        properties: {
          batches: {
            type: "array", minItems: 1, maxItems: 10,
            items: {
              type: "object", additionalProperties: false,
              required: ["batchId", "quantity", "allergens", "vegetarian"],
              properties: {
                batchId: { type: "string", enum: ["B1", "B2", "B3", "custom"], description: "Batch id." },
                quantity: { type: "integer", minimum: 1, maximum: 500, description: "Meals in this batch." },
                allergens: { type: "array", maxItems: 13, items: { type: "string", enum: ALLERGENS }, description: "Declared allergens for this batch." },
                vegetarian: { type: "boolean", description: "Whether the batch is vegetarian." },
                vegan: { type: "boolean", description: "Whether the batch is vegan." },
                category: { type: "string", enum: ["cooked-meals"], description: "Food category." },
              },
            },
            description: "Batches asking for capacity.",
          },
          pickupArea: { type: "string", maxLength: 60, description: "Pickup area name only, never an exact address." },
          collectionDeadline: { type: "string", maxLength: 40, description: "Collection deadline as ISO timestamp, if known." },
          includeSecondWindow: { type: "boolean", description: "True only on a recovery re-ask that may use the second receiving window." },
        },
      },
      execute: (args) => App.page.evaluateCapacityOffer(args),
    };
  }

  static updateCapacityAction() {
    return {
      name: "update_capacity",
      description: "Update this kitchen's demo portal state, such as the withdrawn toggle used to demonstrate Rescue Recovery. Local page only; never shared with partner sites. Returns the updated public state.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        properties: {
          withdrawn: { type: "boolean", description: "Whether this kitchen has withdrawn from tonight's operation." },
          note: { type: "string", maxLength: 120, description: "Short operator note shown on the page." },
        },
      },
      execute: (args) => App.page.updateCapacity(args),
    };
  }

  static checkReservationAction() {
    return {
      name: "check_reservation",
      description: "Read-only check before reserving capacity: lines fit current windows, kitchen not withdrawn, offer not expired. Returns the confirmation summary or an exact refusal. Call it in the same turn before website_reserve_capacity.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["lines"],
        properties: {
          lines: linesSchema,
          offerId: { type: "string", maxLength: 80, description: "Offer ID being reserved, if any." },
        },
      },
      execute: (args) => App.page.checkReservation(args),
    };
  }

  static reserveAction() {
    return {
      name: "reserve_capacity",
      description: "Reserve receiving capacity on this site's own page. Irreversible: the browser asks the visitor to confirm first. Call website_check_reservation in the same turn first and use the current version. Duplicate idempotency keys return the original reservation. Demo data only. When answering another site's visitor, use website_request_capacity_reservation instead so they confirm in a window on this site.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["lines", "idempotencyKey"],
        properties: {
          lines: linesSchema,
          offerId: { type: "string", maxLength: 80, description: "Offer ID being reserved, if any." },
          idempotencyKey: { type: "string", minLength: 1, maxLength: 80, description: "Unique key for this reservation attempt." },
          expectedVersion: { type: "integer", minimum: 0, description: "Current state version from this turn's check." },
        },
      },
      execute: (args) => App.page.reserveCapacity(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
