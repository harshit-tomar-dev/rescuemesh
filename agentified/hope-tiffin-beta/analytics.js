// Vercel Web Analytics + Speed Insights queues (privacy-respecting, no cookies).
// Scripts are served by Vercel only (/_vercel/...); locally they 404 harmlessly.
window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
// Custom events: name only, never personal data / message / ticket content.
window.rmTrack = function (name) {
  try { window.va("event", { name: String(name).slice(0, 64) }); } catch (e) { /* analytics must never break the page */ }
};
document.addEventListener("click", function (e) {
  var t = e.target.closest && e.target.closest("#start-demo, #launch-demo, #trigger-beta-sim, #recalculate, [data-open-ai-settings], .chatbox-gear");
  if (!t) return;
  if (t.id === "start-demo" || t.id === "launch-demo") window.rmTrack("demo_run");
  else if (t.id === "trigger-beta-sim") window.rmTrack("recovery_triggered");
  else if (t.id === "recalculate") window.rmTrack("recovery_recalculated");
  else window.rmTrack("ai_settings_opened");
});
