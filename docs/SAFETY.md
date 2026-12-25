# RescueMesh — Food Safety Model

- **Collection deadline** (latest pickup the operation sets) and **verified
  safe-use deadline** (time until which safety is verified on a stated basis)
  are separate fields, separately displayed.
- Safety is never inferred from a countdown. Unknown allergens, unsealed
  packaging, unsafe/unknown holding temperature, missing preparation/storage
  data, unknown verification status, or passed deadlines block allocation
  with exact reasons from the deterministic gate in `shared/core.js`.
- Allergen/dietary compatibility, capacity per window, receiving windows,
  transport capacity/insulation and offer expiry are hard constraints in the
  matching engine; scoring only ranks eligible options, with reasons shown.
- All demo safety records are synthetic and labelled. RescueMesh does not
  certify real food safety; a real deployment requires partner food-safety
  processes, authenticated capacity/reservation backends, and human oversight.
- No autonomous dispatch: reservations/assignments confirm in peer windows,
  dispatch confirms in a main-site dialog, recovery requires fresh approval.
