// RescueMesh shared synthetic demo data.
//
// Every organisation, person, coordinate, batch, and safety record in this
// file is synthetic demonstration data. Nothing here is a real partner, a
// real rider, or a real food-safety record, and RescueMesh does not certify
// real food safety. UI copy that surfaces any of this must keep the demo
// label visible (see DEMO_LABEL).
//
// This module is pure data plus one pure factory (eveningHarvestBatches).
// It has no DOM, network, or storage access, so the same file can be copied
// into each independently deployable site and imported by Node tests.
//
// Treat the exported objects as read-only seeds: clone before mutating
// (e.g. `{ ...NGO_BETA, withdrawn: true }`). The functions in core.js clone
// their inputs and never mutate these objects.

export const DEMO_LABEL =
  "Synthetic demo data — not a real organisation, person, or food-safety record";

/** Public pickup area for Operation Evening Harvest (demo coordinates). */
export const PICKUP = {
  area: "Indiranagar, Bengaluru (demo)",
  coordinates: { lat: 12.9784, lng: 77.6408 },
};

/**
 * NGO Alpha — Seva Kitchen.
 * Total receiving capacity 40 across two windows: the first window (25) is
 * open for the initial offer; the second window (15) opens only for a
 * Rescue Recovery re-ask, so the initial offer is 25, not 40.
 */
export const NGO_ALPHA = {
  id: "seva-kitchen-alpha",
  name: "Seva Kitchen",
  role: "NGO Alpha",
  area: "HAL 2nd Stage, Bengaluru (demo)",
  coordinates: { lat: 12.9719, lng: 77.6412 },
  capacityTotal: 40,
  windows: [
    {
      id: "alpha-window-1",
      label: "First receiving window",
      capacity: 25,
      available: true,
    },
    {
      id: "alpha-window-2",
      label: "Second receiving window (recovery only)",
      capacity: 15,
      available: false,
      opensAfterRecoveryOnly: true,
    },
  ],
  acceptedCategories: ["cooked-meals"],
  dietaryAcceptance: { vegetarian: true, vegan: true, nonVegetarian: false },
  allergenRestrictions: [],
  storageFacilities: ["hot-holding", "cold-storage"],
  withdrawn: false,
  demo: true,
};

/**
 * NGO Beta — Hope Tiffin Trust.
 * Dairy-free vegetarian specialist, capacity 15. Milk and peanut are hard
 * allergen restrictions, so Beta rejects batch B1 (milk) and accepts
 * B2 + B3 (15) in Operation Evening Harvest.
 */
export const NGO_BETA = {
  id: "hope-tiffin-beta",
  name: "Hope Tiffin Trust",
  role: "NGO Beta",
  area: "Domlur, Bengaluru (demo)",
  coordinates: { lat: 12.961, lng: 77.6387 },
  capacityTotal: 15,
  windows: [
    {
      id: "beta-window-1",
      label: "Receiving window",
      capacity: 15,
      available: true,
    },
  ],
  acceptedCategories: ["cooked-meals"],
  dietaryAcceptance: { vegetarian: true, vegan: true, nonVegetarian: false },
  allergenRestrictions: ["milk", "peanut"],
  storageFacilities: ["hot-holding"],
  withdrawn: false,
  demo: true,
};

/**
 * SwiftSeva volunteer transport roster (first names only, demo people).
 * For 40 insulated meals: Aarav is eligible; Meera lacks capacity, Rohan
 * has no insulated box, and Sana (the backup) starts unavailable.
 */
export const VOLUNTEERS = [
  {
    id: "aarav",
    firstName: "Aarav",
    vehicleType: "motorbike",
    capacityMeals: 50,
    insulatedBox: true,
    serviceArea: "Indiranagar, Bengaluru (demo)",
    etaMinutes: 18,
    available: true,
    coordinates: { lat: 12.976, lng: 77.639 },
    demo: true,
  },
  {
    id: "meera",
    firstName: "Meera",
    vehicleType: "bicycle",
    capacityMeals: 20,
    insulatedBox: true,
    serviceArea: "Indiranagar, Bengaluru (demo)",
    etaMinutes: 12,
    available: true,
    coordinates: { lat: 12.98, lng: 77.643 },
    demo: true,
  },
  {
    id: "rohan",
    firstName: "Rohan",
    vehicleType: "auto-rickshaw",
    capacityMeals: 80,
    insulatedBox: false,
    serviceArea: "Indiranagar, Bengaluru (demo)",
    etaMinutes: 28,
    available: true,
    coordinates: { lat: 12.973, lng: 77.636 },
    demo: true,
  },
  {
    id: "sana",
    firstName: "Sana",
    vehicleType: "auto-rickshaw",
    capacityMeals: 40,
    insulatedBox: true,
    serviceArea: "Indiranagar, Bengaluru (demo)",
    etaMinutes: 22,
    available: false,
    coordinates: { lat: 12.975, lng: 77.645 },
    demo: true,
  },
];

/**
 * Operation Evening Harvest batch catalogue: 40 vegetarian meals as
 * B1 25 standard (milk, wheat) + B2 10 dairy-free + B3 5 declared (sesame).
 */
export const BATCH_CATALOG = [
  {
    batchId: "B1",
    foodName: "Standard vegetarian thali (demo)",
    category: "cooked-meals",
    quantityMeals: 25,
    ingredients: ["rice", "lentils", "paneer (milk)", "wheat roti", "seasonal vegetables"],
    allergens: ["milk", "wheat"],
    vegetarian: true,
    vegan: false,
  },
  {
    batchId: "B2",
    foodName: "Dairy-free vegetarian meals (demo)",
    category: "cooked-meals",
    quantityMeals: 10,
    ingredients: ["rice", "lentils", "seasonal vegetables", "coconut"],
    allergens: [],
    vegetarian: true,
    vegan: true,
  },
  {
    batchId: "B3",
    foodName: "Sesame vegetarian meals (demo)",
    category: "cooked-meals",
    quantityMeals: 5,
    ingredients: ["rice", "lentils", "seasonal vegetables", "sesame"],
    allergens: ["sesame"],
    vegetarian: true,
    vegan: true,
  },
];

/**
 * Full Operation Evening Harvest batches, timed relative to `now` so the
 * demo is reproducible whenever it starts:
 * prepared 60 min ago, collection deadline in 90 min, verified safe-use
 * deadline in 150 min. The two deadlines are distinct fields on purpose —
 * the collection deadline is the latest pickup time the operation sets;
 * the verified safe-use deadline is the separately declared safety limit.
 * Safety is never inferred from a countdown alone (see core.js).
 */
export function eveningHarvestBatches(now = new Date()) {
  const base = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const at = (offsetMinutes) => new Date(base.getTime() + offsetMinutes * 60000).toISOString();
  const preparedAt = at(-60);
  const collectionDeadline = at(90);
  const verifiedSafeUseDeadline = at(150);

  return BATCH_CATALOG.map((entry) => ({
    batchId: entry.batchId,
    id: entry.batchId,
    foodName: entry.foodName,
    category: entry.category,
    quantityMeals: entry.quantityMeals,
    servingCount: entry.quantityMeals,
    preparedAt,
    collectionDeadline,
    verifiedSafeUseDeadline,
    safetyVerification: {
      status: "declared",
      basis: "Synthetic demo record: sealed, hot-held, declared ingredients",
    },
    ingredients: [...entry.ingredients],
    allergens: [...entry.allergens],
    vegetarian: entry.vegetarian,
    vegan: entry.vegan,
    dietary: { vegetarian: entry.vegetarian, vegan: entry.vegan },
    storage: {
      required: "hot-holding",
      history: [
        {
          at: preparedAt,
          condition: "hot-holding",
          synthetic: true,
          note: "Synthetic demo record: sealed and hot-held since preparation",
        },
      ],
      temperatureRecords: [{ at: at(-15), celsius: 65, synthetic: true }],
    },
    packaging: { sealed: true, containerType: "sealed trays" },
    pickup: { area: PICKUP.area, coordinates: { ...PICKUP.coordinates } },
    demo: true,
    demoLabel: DEMO_LABEL,
  }));
}

/**
 * The four independently deployable sites and their local development
 * origins. Each site uses a different hostname so the visitor's BYOK key
 * cookie cannot leak between local sites. Production (Vercel) origins are
 * stamped over these values at packaging time; do not hard-code production
 * URLs here.
 */
export const PEERS = [
  {
    id: "rescuemesh-main",
    name: "RescueMesh",
    role: "Coordinator",
    networkName: "rescuemesh_coordinator",
    localOrigin: "https://rescuemesh-coordinator.vercel.app",
    networkUrl: "https://rescuemesh-coordinator.vercel.app/rescuemesh_coordinator",
    pageUrl: "https://rescuemesh-coordinator.vercel.app/",
  },
  {
    id: "seva-kitchen-alpha",
    name: "Seva Kitchen",
    role: "NGO Alpha",
    networkName: "seva_kitchen_alpha",
    localOrigin: "https://seva-kitchen-alpha.vercel.app",
    networkUrl: "https://seva-kitchen-alpha.vercel.app/seva_kitchen_alpha",
    pageUrl: "https://seva-kitchen-alpha.vercel.app/",
  },
  {
    id: "hope-tiffin-beta",
    name: "Hope Tiffin Trust",
    role: "NGO Beta",
    networkName: "hope_tiffin_beta",
    localOrigin: "https://hope-tiffin-beta.vercel.app",
    networkUrl: "https://hope-tiffin-beta.vercel.app/hope_tiffin_beta",
    pageUrl: "https://hope-tiffin-beta.vercel.app/",
  },
  {
    id: "swiftseva-riders",
    name: "SwiftSeva Riders",
    role: "Volunteer Transport",
    networkName: "swiftseva_riders",
    localOrigin: "https://swiftseva-riders.vercel.app",
    networkUrl: "https://swiftseva-riders.vercel.app/swiftseva_riders",
    pageUrl: "https://swiftseva-riders.vercel.app/",
  },
];
