// Registers SwiftSeva Riders operations with the agent runtime.
// Only names in agent-manifest.json actions.agentTools become website_* tools.
// Business rules live in app.js / js/store.js / js/core.js; this file only wraps them.
// The bridge-only request_transport_assignment is registered in bridge/bridge-actions.js.
import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStateAction());
    actions.register(SiteActions.evaluateOfferAction());
    actions.register(SiteActions.updateAvailabilityAction());
    actions.register(SiteActions.checkAssignmentAction());
    actions.register(SiteActions.assignAction());
  }

  static getStateAction() {
    return {
      name: "get_transport_state",
      description: "Read SwiftSeva Riders' public demo roster: rider first names, vehicle, meal capacity, insulated box, service area, ETA estimate and availability, plus page link. No phone numbers. Call it before answering about riders.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static evaluateOfferAction() {
    return {
      name: "evaluate_transport_offer",
      description: "Evaluate a transport request with deterministic rules. Read-only. Returns a fixed-format offer: offer ID, rider first name, vehicle, capacity, ETA estimate, expiry, and rejections with exact reasons. ETAs are demo estimates, never live GPS.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["meals"],
        properties: {
          meals: { type: "integer", minimum: 1, maximum: 500, description: "Meals to move." },
          pickupArea: { type: "string", maxLength: 60, description: "Pickup area name only, never an exact address." },
          needsInsulated: { type: "boolean", description: "Whether an insulated box is required." },
          destinationAreas: {
            type: "array", maxItems: 5,
            items: { type: "string", maxLength: 60 },
            description: "Destination area names only.",
          },
        },
      },
      execute: (args) => App.page.evaluateTransportOffer(args),
    };
  }

  static updateAvailabilityAction() {
    return {
      name: "update_availability",
      description: "Update one rider's demo availability on this site's portal, such as marking a rider unavailable to demonstrate recovery. Local page only; never shared with partner sites.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["volunteerId", "available"],
        properties: {
          volunteerId: { type: "string", enum: ["aarav", "meera", "rohan", "sana"], description: "Rider id from website_get_transport_state." },
          available: { type: "boolean", description: "Whether the rider is available." },
        },
      },
      execute: (args) => App.page.updateAvailability(args),
    };
  }

  static checkAssignmentAction() {
    return {
      name: "check_assignment",
      description: "Read-only check before assigning a rider: rider available, capacity and insulation fit. Returns the confirmation summary or an exact refusal. Call it in the same turn before website_assign_rider.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["volunteerId", "meals"],
        properties: {
          volunteerId: { type: "string", enum: ["aarav", "meera", "rohan", "sana"], description: "Rider id to assign." },
          meals: { type: "integer", minimum: 1, maximum: 500, description: "Meals to move." },
          pickupArea: { type: "string", maxLength: 60, description: "Pickup area name only." },
          needsInsulated: { type: "boolean", description: "Whether an insulated box is required." },
        },
      },
      execute: (args) => App.page.checkAssignment(args),
    };
  }

  static assignAction() {
    return {
      name: "assign_rider",
      description: "Assign a rider on this site's own page. Irreversible: the browser asks the visitor to confirm first. Call website_check_assignment in the same turn first. Duplicate idempotency keys return the original assignment. Demo data only. When answering another site's visitor, use website_request_transport_assignment instead so they confirm in a window on this site.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["volunteerId", "meals", "idempotencyKey"],
        properties: {
          volunteerId: { type: "string", enum: ["aarav", "meera", "rohan", "sana"], description: "Rider id to assign." },
          meals: { type: "integer", minimum: 1, maximum: 500, description: "Meals to move." },
          pickupArea: { type: "string", maxLength: 60, description: "Pickup area name only." },
          needsInsulated: { type: "boolean", description: "Whether an insulated box is required." },
          idempotencyKey: { type: "string", minLength: 1, maxLength: 80, description: "Unique key for this assignment attempt." },
          expectedVersion: { type: "integer", minimum: 0, description: "Current state version from this turn's check." },
        },
      },
      execute: (args) => App.page.assignRider(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
