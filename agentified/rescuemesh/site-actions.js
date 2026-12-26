// Registers RescueMesh coordinator operations with the agent runtime.
// Only names in agent-manifest.json actions.agentTools become website_* tools.
// Business rules live in app.js / js/core.js; this file only wraps them.
import { App } from "./app.js";

const ALLERGENS = ["milk", "wheat", "gluten", "peanut", "tree-nuts", "egg", "soy",
  "sesame", "mustard", "celery", "fish", "shellfish", "unknown"];
const BATCH_IDS = ["B1", "B2", "B3", "custom"];
const PEER_URLS = [
  "https://seva-kitchen-alpha.vercel.app/seva_kitchen_alpha",
  "https://hope-tiffin-beta.vercel.app/hope_tiffin_beta",
  "https://swiftseva-riders.vercel.app/swiftseva_riders",
];
const offerLines = {
  type: "array", minItems: 0, maxItems: 10,
  items: {
    type: "object", additionalProperties: false,
    required: ["batchId", "quantity"],
    properties: {
      batchId: { type: "string", enum: BATCH_IDS, description: "Batch id from the partner reply." },
      quantity: { type: "integer", minimum: 0, maximum: 500, description: "Meals accepted for this batch." },
      windowId: { type: "string", maxLength: 40, description: "Receiving window id from the partner reply, if given." },
    },
  },
};
const rejections = {
  type: "array", minItems: 0, maxItems: 10,
  items: {
    type: "object", additionalProperties: false,
    required: ["batchId", "quantity", "reasons"],
    properties: {
      batchId: { type: "string", enum: BATCH_IDS, description: "Rejected batch id." },
      quantity: { type: "integer", minimum: 0, maximum: 500, description: "Meals rejected." },
      reasons: {
        type: "array", maxItems: 6,
        items: { type: "string", maxLength: 200 },
        description: "Exact rejection reasons from the partner reply.",
      },
    },
  },
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.createListingAction());
    actions.register(SiteActions.evaluateSafetyAction());
    actions.register(SiteActions.recordPeerOfferAction());
    actions.register(SiteActions.recordTransportOfferAction());
    actions.register(SiteActions.createPlanAction());
    actions.register(SiteActions.triggerRecoveryAction());
    actions.register(SiteActions.checkDispatchAction());
    actions.register(SiteActions.confirmDispatchAction());
    actions.register(SiteActions.markCompletedAction());
  }

  static getStateAction() {
    return {
      name: "get_rescue_state",
      description: "Read the current RescueMesh operation: public batches (never exact address or phone), safety verdicts, recorded offers with provenance, current allocation plan and version, audit tail, countdown deadlines, and partner site links. Call it before answering about the operation and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static createListingAction() {
    return {
      name: "create_surplus_listing",
      description: "Create or replace the draft surplus listing, either preset evening-harvest (40 demo meals in batches B1/B2/B3) or explicit batches. Never include exact address or phone; those are page-form-only. Returns safety verdicts, or ok false with exact refusal reasons. Does not dispatch anything.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        properties: {
          preset: { type: "string", enum: ["evening-harvest"], description: "Use the synthetic Operation Evening Harvest demo batches." },
          batches: {
            type: "array", minItems: 1, maxItems: 10,
            items: {
              type: "object", additionalProperties: false,
              required: ["foodName", "quantityMeals", "allergens", "vegetarian"],
              properties: {
                batchId: { type: "string", enum: BATCH_IDS, description: "Batch id; use B1/B2/B3 for the demo batches." },
                foodName: { type: "string", minLength: 1, maxLength: 80, description: "Dish name as the visitor gave it." },
                quantityMeals: { type: "integer", minimum: 1, maximum: 500, description: "Number of meals in this batch." },
                allergens: { type: "array", maxItems: 13, items: { type: "string", enum: ALLERGENS }, description: "Declared allergens; use unknown if not declared, which blocks allocation." },
                vegetarian: { type: "boolean", description: "Whether the batch is vegetarian." },
                vegan: { type: "boolean", description: "Whether the batch is vegan." },
                category: { type: "string", enum: ["cooked-meals"], description: "Food category." },
                preparedAt: { type: "string", maxLength: 40, description: "Preparation time as ISO timestamp, if known." },
                collectionDeadline: { type: "string", maxLength: 40, description: "Latest collection time as ISO timestamp." },
                verifiedSafeUseDeadline: { type: "string", maxLength: 40, description: "Verified safe-use deadline as ISO timestamp; different from collection deadline." },
                packagingSealed: { type: "boolean", description: "Whether packaging is sealed." },
                storageRequired: { type: "string", enum: ["hot-holding", "chilled", "ambient"], description: "Required storage condition." },
              },
            },
            description: "Surplus batches to list.",
          },
        },
      },
      execute: (args) => App.page.createListing(args),
    };
  }

  static evaluateSafetyAction() {
    return {
      name: "evaluate_safety",
      description: "Run the deterministic safety gate on the current batches. Read-only. Returns per-batch verdicts and exact refusal reasons. A countdown never proves safety; unknown safety information blocks allocation.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.evaluateSafety(),
    };
  }

  static recordPeerOfferAction() {
    return {
      name: "record_peer_offer",
      description: "Record one NGO partner's reply as a schema-validated offer before planning. Transcribe exactly what the partner said: source URL, offer ID, per-batch accepted quantities, window, expiry and rejections. The engine re-validates arithmetic and allergen compatibility and marks it agent-reported and unverified until a reservation confirms. Duplicate offer IDs are idempotent.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["sourceNetworkUrl", "ngoId", "offerId", "lines", "expiresAt"],
        properties: {
          sourceNetworkUrl: { type: "string", enum: PEER_URLS.slice(0, 2), description: "Exact network URL of the NGO partner that replied." },
          ngoId: { type: "string", enum: ["seva-kitchen-alpha", "hope-tiffin-beta"], description: "Which NGO made the offer." },
          offerId: { type: "string", minLength: 1, maxLength: 80, description: "Offer ID from the partner reply." },
          lines: offerLines,
          rejections,
          expiresAt: { type: "string", maxLength: 40, description: "Offer expiry as ISO timestamp from the partner reply." },
        },
      },
      execute: (args) => App.page.recordPeerOffer(args),
    };
  }

  static recordTransportOfferAction() {
    return {
      name: "record_transport_offer",
      description: "Record SwiftSeva Riders' reply as a schema-validated transport offer before planning. Transcribe exactly: offer ID, rider first name, vehicle, capacity, ETA and expiry. Marked agent-reported and unverified until an assignment confirms.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["sourceNetworkUrl", "offerId", "volunteerId", "vehicleType", "capacityMeals", "etaMinutes", "expiresAt"],
        properties: {
          sourceNetworkUrl: { type: "string", enum: [PEER_URLS[2]], description: "Exact SwiftSeva network URL." },
          offerId: { type: "string", minLength: 1, maxLength: 80, description: "Offer ID from the partner reply." },
          volunteerId: { type: "string", enum: ["aarav", "meera", "rohan", "sana"], description: "Rider id from the partner reply." },
          firstName: { type: "string", maxLength: 40, description: "Rider first name from the reply." },
          vehicleType: { type: "string", maxLength: 40, description: "Vehicle type from the reply." },
          capacityMeals: { type: "integer", minimum: 0, maximum: 500, description: "Vehicle meal capacity from the reply." },
          etaMinutes: { type: "integer", minimum: 0, maximum: 240, description: "ETA minutes from the reply; a demo estimate, not GPS." },
          rejections: {
            type: "array", maxItems: 10,
            items: {
              type: "object", additionalProperties: false,
              required: ["volunteerId", "reasons"],
              properties: {
                volunteerId: { type: "string", maxLength: 40, description: "Rejected rider id." },
                reasons: { type: "array", maxItems: 6, items: { type: "string", maxLength: 200 }, description: "Exact rejection reasons." },
              },
            },
            description: "Riders the partner rejected, with reasons.",
          },
          expiresAt: { type: "string", maxLength: 40, description: "Offer expiry as ISO timestamp." },
        },
      },
      execute: (args) => App.page.recordTransportOffer(args),
    };
  }

  static createPlanAction() {
    return {
      name: "create_rescue_plan",
      description: "Build the deterministic allocation plan from recorded offers and the transport offer. Read state first. Returns allocation lines, scores with reasons, rejections, unmet quantity and plan version. Insufficient capacity or no alternative returns a clearly labelled partial/no-allocation plan (partial true, unmet meals with reasons), never a claim of full allocation; ok false only if safety fails or no offers were recorded yet. Does not dispatch; a partial plan needs explicit human acknowledgement of the unmet meals before dispatch.",
      effect: "write",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.createRescuePlan(),
    };
  }

  static triggerRecoveryAction() {
    return {
      name: "trigger_recovery",
      description: "Start Rescue Recovery after a partner withdrawal or volunteer unavailability: invalidate the affected offer, recompute the unmet quantity, and block dispatch of the old plan. Then partners must be re-asked for fresh offers and a revised plan needs fresh human approval. Does not dispatch.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["event"],
        properties: {
          event: { type: "string", enum: ["beta-withdrawn", "volunteer-unavailable"], description: "What failed." },
          simulated: { type: "boolean", description: "True only for the labelled no-key demo simulation." },
        },
      },
      execute: (args) => App.page.triggerRecovery(args),
    };
  }

  static checkDispatchAction() {
    return {
      name: "check_dispatch",
      description: "Read-only check before dispatch: safety re-evaluated now, plan version current and awaiting human approval, allocation complete or partial with unmet meals explicitly acknowledged, reservation and assignment references present or labelled demo override. Returns the confirmation summary (partial plans are labelled as dispatching the allocated portion only) or an exact refusal. Call it in the same turn before website_confirm_dispatch.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false,
        properties: {
          acknowledgeUnmet: { type: "boolean", description: "True only when the visitor has explicitly acknowledged the unmet meals in a partial plan." },
          demoOverride: { type: "boolean", description: "True only in the labelled deterministic demo simulation without peer reservation references." },
        },
      },
      execute: (args) => App.page.checkDispatch(args),
    };
  }

  static confirmDispatchAction() {
    return {
      name: "confirm_dispatch",
      description: "Dispatch the approved rescue plan. Irreversible: the browser asks the visitor to confirm first. In the turn you call it, first call website_get_rescue_state and website_check_dispatch and use their current version as expectedVersion. Stale versions and plans not awaiting approval are refused. A partial plan dispatches only its allocated portion and only with acknowledgeUnmet true after the visitor explicitly acknowledged the unmet meals; never claim full allocation or delivery for it. The pickup code is private: it is never shown to you and you must never ask for or invent it. Demo data only; no real food moves.",
      effect: "irreversible",
      slyData: { writes: ["pickup_code"] },
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["expectedVersion", "idempotencyKey"],
        properties: {
          expectedVersion: { type: "integer", minimum: 0, description: "Current operation version from this turn's state or check." },
          idempotencyKey: { type: "string", minLength: 1, maxLength: 80, description: "Unique key for this dispatch attempt; reuse only to report the same dispatch." },
          demoOverride: { type: "boolean", description: "True only in the labelled deterministic demo simulation without peer reservation references." },
          acknowledgeUnmet: { type: "boolean", description: "True only when the visitor has explicitly acknowledged the unmet meals in a partial plan; dispatch then moves the allocated portion only." },
        },
      },
      execute: (args) => App.page.confirmDispatch(args),
    };
  }

  static markCompletedAction() {
    return {
      name: "mark_delivery_completed",
      description: "Record the synthetic demo delivery acknowledgement after dispatch. Irreversible. This never claims a real-world delivery happened. Read state first for the current version.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["expectedVersion", "idempotencyKey"],
        properties: {
          expectedVersion: { type: "integer", minimum: 0, description: "Current operation version from this turn's state." },
          idempotencyKey: { type: "string", minLength: 1, maxLength: 80, description: "Unique key for this completion attempt." },
        },
      },
      execute: (args) => App.page.markDeliveryCompleted(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
