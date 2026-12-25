/* RescueMesh homepage Three.js hero (Phase 3).
   Decorative only: the meal ledger + SVG pathways underneath are the
   complete, readable hero. This module is dynamically imported after
   first paint/idle by motion.js, and only when motion is welcome,
   data-saver is off and the screen is not small. This module also
   re-checks coarse-pointer / slow-connection itself before importing
   Three.js, so the ~431 KB gzip is never fetched on touch-first or
   slow-network devices. Three.js 0.188.0
   (MIT) is vendored in vendor/three/ — no CDN, per the BYOK origin rule. */

export async function initHeroScene(mount) {
  // Gate before the dynamic import: coarse (touch-first) pointers and
  // slow/save-data connections keep the complete ledger/SVG fallback.
  const conn = typeof navigator !== "undefined" ? navigator.connection : null;
  const slowConnection = Boolean(conn && (conn.saveData
    || ["slow-2g", "2g", "3g"].includes(conn.effectiveType)));
  const coarsePointer = typeof matchMedia !== "undefined"
    && matchMedia("(pointer: coarse)").matches;
  if (coarsePointer || slowConnection) {
    mount.dataset.scene = "fallback";
    return false;
  }
  let THREE;
  try {
    THREE = await import("./vendor/three/three.module.js");
  } catch {
    mount.dataset.scene = "fallback";
    return false;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true, antialias: true, powerPreference: "low-power",
    });
  } catch {
    mount.dataset.scene = "fallback"; // no WebGL: SVG/ledger hero stands
    return false;
  }
  if (!renderer.getContext()) {
    mount.dataset.scene = "fallback";
    return false;
  }

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("tabindex", "-1");
  mount.append(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(0, 0.4, 10.5);

  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
  const sun = new THREE.DirectionalLight(0xfff2dd, 1.6);
  sun.position.set(4, 6, 6);
  scene.add(sun);

  const world = new THREE.Group();
  scene.add(world);

  /* Four participants: restaurant, Seva Kitchen (Alpha), Hope Tiffin
     (Beta), SwiftSeva riders. Colours match the ledger/role cards. */
  const nodes = [
    { pos: [-3.1, 1.15, 0], color: 0xc0764a, r: 0.52 },   // restaurant
    { pos: [2.9, 1.7, -0.6], color: 0xc99a4a, r: 0.46 },  // Seva Kitchen
    { pos: [3.15, -1.55, 0.2], color: 0xc08a7e, r: 0.42 },// Hope Tiffin
    { pos: [-2.7, -1.8, 0.5], color: 0x7a8b99, r: 0.4 },  // SwiftSeva
  ];
  const nodeMeshes = nodes.map((n, i) => {
    const group = new THREE.Group();
    group.position.set(...n.pos);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(n.r, 40, 28),
      new THREE.MeshStandardMaterial({
        color: n.color, roughness: 0.32, metalness: 0.05,
        emissive: n.color, emissiveIntensity: 0.14,
      }));
    group.add(core);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(n.r * 1.55, 0.016, 10, 72),
      new THREE.MeshBasicMaterial({ color: n.color, transparent: true, opacity: 0.55 }));
    ring.rotation.x = Math.PI / 2.6;
    ring.rotation.y = i * 0.7;
    group.add(ring);
    group.userData = { baseY: n.pos[1], phase: i * 1.7, ring };
    world.add(group);
    return group;
  });

  /* Thin curved routes: meals travel restaurant -> kitchens, and the
     rider loop restaurant -> kitchens. */
  const v = (i) => new THREE.Vector3(...nodes[i].pos);
  const routes = [
    { from: 0, to: 1, lift: 1.5, color: 0xc99a4a, count: 34 }, // 25-meal batch
    { from: 0, to: 2, lift: 0.4, color: 0xc08a7e, count: 22 }, // 10 + 5 batches
    { from: 3, to: 0, lift: 0.9, color: 0x7a8b99, count: 12 },
    { from: 3, to: 2, lift: -0.7, color: 0x7a8b99, count: 10 },
  ].map((r) => {
    const mid = v(r.from).clone().add(v(r.to)).multiplyScalar(0.5);
    mid.y += r.lift; mid.z -= 0.7;
    const curve = new THREE.QuadraticBezierCurve3(v(r.from), mid, v(r.to));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(64)),
      new THREE.LineBasicMaterial({ color: r.color, transparent: true, opacity: 0.4 }));
    world.add(line);
    return { ...r, curve };
  });

  /* Meal particles as a single Points cloud moving along the routes. */
  const total = routes.reduce((s, r) => s + r.count, 0);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const seeds = [];
  {
    let k = 0;
    const c = new THREE.Color();
    for (const route of routes) {
      c.set(route.color);
      for (let i = 0; i < route.count; i++, k++) {
        seeds.push({ route, t: Math.random(), speed: 0.05 + Math.random() * 0.05 });
        colors.set([c.r, c.g, c.b], k * 3);
      }
    }
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const particles = new THREE.Points(particleGeo, new THREE.PointsMaterial({
    size: 0.14, vertexColors: true, transparent: true, opacity: 0.95,
    depthWrite: false, sizeAttenuation: true,
  }));
  world.add(particles);

  /* ------------------------------------------------ sizing + lifecycle */
  let width = 1, height = 1;
  function resize() {
    const r = mount.getBoundingClientRect();
    width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(mount);

  let onScreen = true;
  let raf = 0;
  let last = performance.now();
  let elapsed = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const tmp = new THREE.Vector3();

  function frame(now) {
    raf = 0;
    if (!onScreen || document.hidden) return; // paused: no rAF chain kept
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    nodeMeshes.forEach((g, i) => {
      g.position.y = g.userData.baseY + Math.sin(elapsed * 0.7 + g.userData.phase) * 0.09;
      g.userData.ring.rotation.z = elapsed * (0.16 + i * 0.03);
    });

    seeds.forEach((s, k) => {
      s.t = (s.t + dt * s.speed) % 1;
      s.route.curve.getPoint(s.t, tmp);
      // gentle bob so particles feel carried, not railed
      tmp.y += Math.sin((s.t * 6 + k) * 2.1) * 0.03;
      positions.set([tmp.x, tmp.y, tmp.z], k * 3);
    });
    particleGeo.attributes.position.needsUpdate = true;

    // Mouse parallax + scroll-linked camera drift.
    mouse.x += (mouse.tx - mouse.x) * 0.045;
    mouse.y += (mouse.ty - mouse.y) * 0.045;
    const hero = mount.closest(".home-hero") || mount;
    const hr = hero.getBoundingClientRect();
    const scrollT = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height)));
    camera.position.x = mouse.x * 0.85;
    camera.position.y = 0.4 - mouse.y * 0.55 + scrollT * 1.15;
    camera.position.z = 10.5 - scrollT * 1.1;
    world.rotation.y = Math.sin(elapsed * 0.11) * 0.07 + mouse.x * 0.08;
    world.rotation.x = scrollT * 0.16;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function play() {
    if (!raf && onScreen && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }
  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const io = new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    if (onScreen) play(); else pause();
  }, { threshold: 0.02 });
  io.observe(mount);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause(); else play();
  });
  addEventListener("pointermove", (e) => {
    mouse.tx = (e.clientX / innerWidth - 0.5) * 2;
    mouse.ty = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });

  mount.dataset.scene = "three";
  document.documentElement.classList.add("hero-3d");
  play();
  return true;
}
