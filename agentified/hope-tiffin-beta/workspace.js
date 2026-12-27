// Only the coordinator can host the dashboard. Send layout dimensions only.
if (window.parent !== window && location.search === '?workspace=1') {
  const coordinator = 'https://rescuemesh-coordinator.vercel.app';
  document.documentElement.classList.add('embedded-team');
  const resize = () => parent.postMessage({type:'rescuemesh:height', height:Math.ceil(document.body.getBoundingClientRect().height)}, coordinator);
  new ResizeObserver(resize).observe(document.body);
  window.addEventListener('load', resize);
}
