import { PEERS } from './js/demo-data.js';

const teams = new Map(['alpha','beta','riders'].map((key,i) => [
  key, PEERS.find(p => p.networkName === ['seva_kitchen_alpha','hope_tiffin_beta','swiftseva_riders'][i])
]));
const view = document.querySelector('#team-view');
const status = document.querySelector('#team-status');
const alternate = document.querySelector('#team-alternate');
let timer, frame, origin;

function selectTeam() {
  clearTimeout(timer);
  view.replaceChildren();
  const peer = teams.get(location.hash.slice(1));
  for (const link of document.querySelectorAll('.team-switch a')) {
    if (link.hash === location.hash) link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
  alternate.hidden = !peer;
  if (!peer) {
    status.textContent = 'Choose a team to open its tools. No agent requests are sent.';
    return;
  }
  const url = new URL('index.html?workspace=1', peer.pageUrl);
  origin = url.origin;
  alternate.href = peer.pageUrl;
  status.textContent = 'Loading ' + peer.name + '…';
  frame = document.createElement('iframe');
  frame.title = peer.name + ' dashboard';
  frame.src = url.href;
  view.append(frame);
  timer = setTimeout(() => {
    status.textContent = 'Dashboard unavailable. Open the team separately or choose another team.';
  }, 12000);
}

window.addEventListener('message', event => {
  if (!frame?.isConnected || event.source !== frame.contentWindow || event.origin !== origin) return;
  const message = event.data;
  if (message?.type !== 'rescuemesh:height' || !Number.isFinite(message.height)) return;
  clearTimeout(timer);
  frame.style.height = Math.min(20000, Math.max(450, message.height + 12)) + 'px';
  status.textContent = frame.title;
});
window.addEventListener('hashchange', selectTeam);
selectTeam();
