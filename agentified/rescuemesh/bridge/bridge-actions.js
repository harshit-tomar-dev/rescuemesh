// Actions RescueMesh shares with partner agent sites through its bridge.
// Only a published demo-operation summary is shared, to exact peer origins.
// Visitor listings, exact address, phone and codes never cross this bridge.
import { eveningHarvestBatches, DEMO_LABEL } from "../js/demo-data.js";

class BridgeActions {
  static CALLERS = [
    "https://seva-kitchen-alpha.vercel.app",
    "https://hope-tiffin-beta.vercel.app",
    "https://swiftseva-riders.vercel.app",
  ];

  static registerActions(actions) {
    actions.register(BridgeActions.getStateAction());
  }

  static getStateAction() {
    return {
      name: "get_rescue_state",
      description: "Read RescueMesh's published synthetic demo operation summary: Operation Evening Harvest batches (quantities, allergens, dietary), deadlines, and page links. This is public demo data only; it cannot see any visitor's listing, address, phone or codes. Call it before answering about the demo operation.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.getState,
    };
  }

  static getState() {
    const batches = eveningHarvestBatches(new Date()).map((b) => ({
      batchId: b.batchId,
      foodName: b.foodName,
      quantityMeals: b.quantityMeals,
      allergens: b.allergens,
      vegetarian: b.vegetarian,
      vegan: b.vegan,
      collectionDeadline: b.collectionDeadline,
      verifiedSafeUseDeadline: b.verifiedSafeUseDeadline,
    }));
    return {
      ok: true,
      demo: true,
      demoLabel: DEMO_LABEL,
      operation: "Operation Evening Harvest (synthetic demo)",
      pickupArea: "Indiranagar",
      batches,
      page: new URL("../command.html", import.meta.url).href,
      note: "Peer networks run in the visitor's browser. Exact address, phone and codes are never shared.",
    };
  }
}

export const registerActions = BridgeActions.registerActions;
