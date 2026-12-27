/* A self-contained rehearsal. Never change the visitor's rescue or call a peer. */
const key = 'rescuemesh.tour.v1';
const replay = document.querySelector('#tour-replay');
const tour = document.createElement('dialog');
tour.id = 'rescue-tour';
tour.setAttribute('aria-labelledby', 'tour-heading');
tour.innerHTML = `
  <div class="tour-top"><span id="tour-count"></span><button id="tour-skip">Skip tour</button></div>
  <div class="tour-track"><div></div></div>
  <div aria-live="polite" aria-atomic="true">
    <h2 id="tour-heading"></h2>
    <p id="tour-copy"></p>
    <div class="tour-preview">
      <div id="tour-grid" aria-hidden="true"></div>
      <strong id="tour-summary"></strong>
    </div>
  </div>
  <div class="tour-controls"><button id="tour-back">Back</button><button class="btn" id="tour-next"></button></div>`;
document.body.append(tour);
const find = id => tour.querySelector('#tour-' + id);
const steps = [
  ['Start with 40 meals', 'A restaurant has three batches to share. Each square is one meal. Try matching them with two kitchens.', '40 meals to place', 'Match meals'],
  ['Check the kitchen split', 'Seva takes the 25 meals containing milk. Hope accepts the other 15. See what happens if Hope cancels.', 'Seva 25  ·  Hope 15', 'Simulate withdrawal'],
  ['15 meals need a kitchen', 'Dispatch is blocked. Recalculate to check whether Seva can take the remaining meals in a second pickup window.', '25 placed  ·  15 unassigned', 'Recalculate'],
  ['Review the new plan', 'Seva has room for all 40 across two windows. In the command centre, check the new plan before approving or rejecting it.', 'First window 25  ·  Second window 15', 'Finish tour'],
  ['Finished', 'Choose Start a rescue to try it yourself. Ask RescueMesh can explain the plan at any step.', 'Practice complete  ·  Nothing dispatched', 'Close']
];
const grid = find('grid');
for (let i = 0; i < 40; i++) grid.append(document.createElement('i'));
let index = 0, timer;
function show(step) {
  index = step;
  const [title, copy, summary, action] = steps[index];
  find('count').textContent = index === 4 ? 'RescueMesh  /  Complete' : 'Practice rescue  /  ' + (index + 1) + ' of 4';
  find('heading').textContent = title;
  find('copy').textContent = copy;
  find('summary').textContent = summary;
  find('next').textContent = action;
  find('back').hidden = index === 0 || index === 4;
  find('skip').hidden = index === 4;
  grid.dataset.step = index;
  tour.querySelector('.tour-track div').style.width = Math.min(100, 25 * (index + 1)) + '%';
  if (index === 4) {
    window.rmTrack?.('tour_completed');
    timer = setTimeout(() => tour.close(), 4500);
  }
}
function openTour() {
  show(0);
  tour.showModal();
  find('next').focus({preventScroll:true});
}
find('next').onclick = () => index === 4 ? tour.close() : show(index + 1);
find('back').onclick = () => show(index - 1);
find('skip').onclick = () => tour.close();
tour.onclose = () => {
  clearTimeout(timer);
  try { localStorage.setItem(key, 'seen'); } catch {}
};
replay.onclick = openTour;
let seen = false;
try { seen = localStorage.getItem(key) === 'seen'; } catch {}
if (!seen && !location.hash && !document.querySelector('dialog[open]')) openTour();
