// =========================================================================
// 1. NAVEGACIÓN DE DIAPOSITIVAS (Teclado, botones, hash URL, vista general)
// =========================================================================
const slides = Array.from(document.querySelectorAll(".slide"));
const counterEl = document.getElementById("slideCounter");
const titleEl = document.getElementById("slideTopTitle");
const progressEl = document.getElementById("progressFill");
const overviewModal = document.getElementById("overviewModal");
const overviewGrid = document.getElementById("overviewGrid");

let currentIndex = 0;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function buildOverview() {
  if (!overviewGrid) return;
  overviewGrid.innerHTML = "";
  slides.forEach((s, idx) => {
    const btn = document.createElement("button");
    btn.className = "overview-item" + (idx === currentIndex ? " is-current" : "");
    btn.innerHTML = `<small>SLIDE ${pad2(idx + 1)}</small><strong>${s.dataset.title || "Diapositiva"}</strong>`;
    btn.addEventListener("click", () => {
      goToSlide(idx);
      toggleOverview(false);
    });
    overviewGrid.appendChild(btn);
  });
}

function goToSlide(index) {
  const clamped = Math.max(0, Math.min(slides.length - 1, index));
  currentIndex = clamped;
  slides.forEach((s, i) => {
    s.classList.toggle("is-active", i === clamped);
    s.classList.toggle("is-prev", i < clamped);
    if (i === clamped) s.scrollTop = 0;
  });

  if (counterEl) counterEl.textContent = `${pad2(clamped + 1)} / ${pad2(slides.length)}`;
  if (titleEl) titleEl.textContent = slides[clamped].dataset.title || "";
  if (progressEl) progressEl.style.width = `${((clamped + 1) / slides.length) * 100}%`;
  history.replaceState(null, "", `#slide-${clamped + 1}`);
  buildOverview();
}

function toggleOverview(force) {
  if (!overviewModal) return;
  const open = typeof force === "boolean" ? force : !overviewModal.classList.contains("is-open");
  overviewModal.classList.toggle("is-open", open);
}

document.getElementById("btnPrev")?.addEventListener("click", () => goToSlide(currentIndex - 1));
document.getElementById("btnNext")?.addEventListener("click", () => goToSlide(currentIndex + 1));
document.getElementById("btnOverview")?.addEventListener("click", () => toggleOverview());
document.getElementById("btnPrint")?.addEventListener("click", () => window.print());
document.getElementById("btnFullscreen")?.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }
});

window.addEventListener("keydown", (e) => {
  if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
  if (e.key === "ArrowRight" || e.key === "PageDown") {
    e.preventDefault();
    goToSlide(currentIndex + 1);
  } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
    e.preventDefault();
    goToSlide(currentIndex - 1);
  } else if (e.key === "g" || e.key === "G") {
    toggleOverview();
  } else if (e.key === "Escape") {
    toggleOverview(false);
  } else if (e.key === "f" || e.key === "F") {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  } else if (e.code === "Space" && slides[currentIndex]?.id === "slide-flocking-sim") {
    e.preventDefault();
    triggerParryPulse();
  } else if (e.key === "F8" && slides[currentIndex]?.id === "slide-ar-layers") {
    e.preventDefault();
    toggleARDemo();
  }
});

// Leer hash inicial (#slide-3)
const hashMatch = window.location.hash.match(/slide-(\d+)/);
goToSlide(hashMatch ? parseInt(hashMatch[1], 10) - 1 : 0);

// =========================================================================
// 2. SIMULADOR EN VIVO DE FLOCKING REYNOLDS + PILARES AABB + PARRY PULSE
//    Replica exactamente FlockingBehavior.cs (32 boids, 4 pilares, Parry)
// =========================================================================
const flockCanvas = document.getElementById("flockingCanvas");
let parryTimer = 0;

function triggerParryPulse() {
  parryTimer = 0.65;
}

document.getElementById("btnParryPulse")?.addEventListener("click", triggerParryPulse);

(function initFlockingSim() {
  if (!flockCanvas) return;
  const ctx = flockCanvas.getContext("2d");

  const chkSep = document.getElementById("chkSep");
  const chkAli = document.getElementById("chkAli");
  const chkCoh = document.getElementById("chkCoh");

  // Coordenadas lógicas de arena (escala equivalente a FlockingSwarmMinigame)
  const W = 640;
  const H = 310;
  flockCanvas.width = W;
  flockCanvas.height = H;

  const pillars = [
    { x: 150, y: 78, w: 54, h: 54 },
    { x: 436, y: 78, w: 54, h: 54 },
    { x: 150, y: 178, w: 54, h: 54 },
    { x: 436, y: 178, w: 54, h: 54 },
  ];

  const ryu = { x: W / 2, y: H / 2 };
  flockCanvas.addEventListener("mousemove", (e) => {
    const r = flockCanvas.getBoundingClientRect();
    ryu.x = ((e.clientX - r.left) / r.width) * W;
    ryu.y = ((e.clientY - r.top) / r.height) * H;
  });
  flockCanvas.addEventListener("click", triggerParryPulse);

  const boids = [];
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * Math.PI * 2;
    boids.push({
      x: W / 2 + Math.cos(ang) * 180,
      y: H / 2 + Math.sin(ang) * 105,
      vx: (Math.random() - 0.5) * 3,
      vy: (Math.random() - 0.5) * 3,
      trail: [],
      stun: 0,
    });
  }

  function limit(vx, vy, max) {
    const m = Math.hypot(vx, vy);
    if (m > max && m > 0.0001) return [(vx / m) * max, (vy / m) * max];
    return [vx, vy];
  }

  function step() {
    if (parryTimer > 0) parryTimer = Math.max(0, parryTimer - 0.016);

    const maxSpeed = 2.9;
    const maxForce = 0.14;
    const neighborR = 82;
    const sepR = 32;
    const obsMargin = 26;
    const parryR = 135;

    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      if (b.stun > 0) b.stun -= 0.016;

      let sepX = 0, sepY = 0, sepN = 0;
      let aliX = 0, aliY = 0, cohX = 0, cohY = 0, nCount = 0;

      for (let j = 0; j < boids.length; j++) {
        if (i === j) continue;
        const o = boids[j];
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.01 || d > neighborR) continue;
        nCount++;
        aliX += o.vx; aliY += o.vy;
        cohX += o.x; cohY += o.y;
        if (d < sepR) {
          sepX -= (dx / d) / Math.max(8, d);
          sepY -= (dy / d) / Math.max(8, d);
          sepN++;
        }
      }

      let fx = 0, fy = 0;

      // 1. Separación (w = 2.0)
      if ((!chkSep || chkSep.checked) && sepN > 0) {
        const m = Math.hypot(sepX, sepY) || 1;
        const [sx, sy] = limit((sepX / m) * maxSpeed - b.vx, (sepY / m) * maxSpeed - b.vy, maxForce);
        fx += sx * 2.0; fy += sy * 2.0;
      }
      // 2. Alineación (w = 1.25)
      if ((!chkAli || chkAli.checked) && nCount > 0) {
        const m = Math.hypot(aliX, aliY) || 1;
        const [sx, sy] = limit((aliX / m) * maxSpeed - b.vx, (aliY / m) * maxSpeed - b.vy, maxForce);
        fx += sx * 1.25; fy += sy * 1.25;
      }
      // 3. Cohesión (w = 1.05)
      if ((!chkCoh || chkCoh.checked) && nCount > 0) {
        const tx = cohX / nCount - b.x;
        const ty = cohY / nCount - b.y;
        const m = Math.hypot(tx, ty) || 1;
        const [sx, sy] = limit((tx / m) * maxSpeed - b.vx, (ty / m) * maxSpeed - b.vy, maxForce);
        fx += sx * 1.05; fy += sy * 1.05;
      }
      // 4. Evasión de Pilares AABB (w = 3.2)
      for (const p of pillars) {
        const cx = Math.max(p.x, Math.min(b.x, p.x + p.w));
        const cy = Math.max(p.y, Math.min(b.y, p.y + p.h));
        const ax = b.x - cx;
        const ay = b.y - cy;
        const d = Math.hypot(ax, ay);
        if (d < obsMargin) {
          const px = d > 0.01 ? ax / d : (b.x - (p.x + p.w / 2)) || 1;
          const py = d > 0.01 ? ay / d : (b.y - (p.y + p.h / 2)) || 1;
          const pm = Math.hypot(px, py) || 1;
          const strength = 1 - d / obsMargin;
          const [sx, sy] = limit((px / pm) * maxSpeed - b.vx, (py / pm) * maxSpeed - b.vy, maxForce);
          fx += sx * (3.2 * (0.4 + strength));
          fy += sy * (3.2 * (0.4 + strength));
        }
      }
      // 5. Seek / Flee reactivo (Parry Pulse w = 2.9 vs Seek w = 0.72)
      const rx = ryu.x - b.x;
      const ry = ryu.y - b.y;
      const rd = Math.hypot(rx, ry) || 1;
      if (parryTimer > 0 && rd < parryR) {
        const [sx, sy] = limit((-rx / rd) * maxSpeed * 1.4 - b.vx, (-ry / rd) * maxSpeed * 1.4 - b.vy, maxForce * 1.8);
        fx += sx * 2.9; fy += sy * 2.9;
        b.stun = 0.7;
      } else {
        const [sx, sy] = limit((rx / rd) * maxSpeed - b.vx, (ry / rd) * maxSpeed - b.vy, maxForce);
        fx += sx * 0.72; fy += sy * 0.72;
      }

      // Contención en bordes de arena
      const pad = 26;
      if (b.x < pad) fx += 0.35;
      if (b.x > W - pad) fx -= 0.35;
      if (b.y < pad) fy += 0.35;
      if (b.y > H - pad) fy -= 0.35;

      const [cfx, cfy] = limit(fx, fy, maxForce * 2.5);
      b.vx += cfx; b.vy += cfy;
      const [nvx, nvy] = limit(b.vx, b.vy, maxSpeed);
      b.vx = nvx; b.vy = nvy;
      b.x += b.vx; b.y += b.vy;

      b.trail.push([b.x, b.y]);
      if (b.trail.length > 7) b.trail.shift();
    }

    // Renderizar arena
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(251, 191, 36, 0.08)";
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Pilares físicos AABB
    for (const p of pillars) {
      ctx.fillStyle = "#3b2329";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 2;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeRect(p.x, p.y, p.w, p.h);
    }

    // Onda Parry Pulse
    if (parryTimer > 0) {
      const prog = 1 - parryTimer / 0.65;
      ctx.beginPath();
      ctx.arc(ryu.x, ryu.y, 18 + prog * 120, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - prog) * 0.9})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Ryu en el centro / puntero
    ctx.beginPath();
    ctx.arc(ryu.x, ryu.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 32 Boids Gou-Hadou + estelas
    for (const b of boids) {
      const isParried = b.stun > 0;
      if (b.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(b.trail[0][0], b.trail[0][1]);
        for (let k = 1; k < b.trail.length; k++) ctx.lineTo(b.trail[k][0], b.trail[k][1]);
        ctx.strokeStyle = isParried ? "rgba(34, 211, 238, 0.55)" : "rgba(244, 114, 182, 0.5)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.fillStyle = isParried ? "#22d3ee" : "#f472b6";
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-5, -4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    requestAnimationFrame(step);
  }
  step();
})();

// =========================================================================
// 3. DEMO INTERACTIVA DE CAPAS AR ([F8] SWAP NO DESTRUCTIVO)
// =========================================================================
const arDemo = document.getElementById("arStageDemo");
const arBanner = document.getElementById("arDemoBanner");
const btnToggleAR = document.getElementById("btnToggleAR");

function toggleARDemo() {
  if (!arDemo) return;
  const active = arDemo.classList.toggle("ar-on");
  if (arBanner) {
    arBanner.textContent = active
      ? "MODO ESPEJO AR ACTIVADO (WebCamTexture 1280×720) — Stage_* oculto, Física intacta"
      : "MODO ESCENARIO 2D (Suzaku Castle) — Pulsa [F8] o el botón para probar AR";
  }
  if (btnToggleAR) {
    btnToggleAR.textContent = active ? "Desactivar Modo Espejo AR [F8]" : "Simular Activación Modo AR [F8]";
  }
}

btnToggleAR?.addEventListener("click", toggleARDemo);

// =========================================================================
// 4. EXPLORADOR INTERACTIVO DE LOS 6 CAPÍTULOS DEL MODO HISTORIA
// =========================================================================
const CHAPTERS = [
  {
    header: "CAPÍTULO I / VI — LA LLAMA DEL ANSATSUKEN (JAPÓN)",
    scene: "Sandbox_Sebas · BGM_Japan",
    genre: "Duelo 2D CPS-3 + Calibración IA Genética",
    desc: "Ken viaja al Castillo Suzaku en Kioto para despejar la duda de Ryu antes de enfrentar el proyecto Aegis. El perfil Chapter1_Calibration suaviza la reacción enemiga para calibrar al jugador.",
    img: "../assets/img/hero_duel.webp",
  },
  {
    header: "CAPÍTULO II / VI — LA INFILTRACIÓN DEL SANTUARIO (SIGILO)",
    scene: "minijuegowaypoint · BGM_Japan",
    genre: "Sigilo Cenital 2.5D · Navegación A* + Raycast",
    desc: "Ryu infiltra el santuario de Olympus trazando rutas curvas A* alrededor de pilares, evitando conos de visión de 72 rayos y eliminando guardias para abrir el portal Rinnegan.",
    img: "../assets/img/hunter_assassin.webp",
  },
  {
    header: "CAPÍTULO III / VI — SOMBRAS EN SHANGHÁI (CHINA)",
    scene: "Sandbox_China · BGM_China",
    genre: "Duelo 2D CPS-3 en Crowded Street",
    desc: "Al cruzar el portal dimensional hacia Shanghái, Ryu se enfrenta en el mercado nocturno contra Chun-Li mientras siguen el rastro de los núcleos biocinéticos de Urien.",
    img: "../assets/img/story_duel.webp",
  },
  {
    header: "CAPÍTULO IV / VI — ASEDIO EN LAS AZOTEAS (HONG KONG)",
    scene: "NeonSiege · BGM_China",
    genre: "Física Predictiva · Balística Parabólica 2D",
    desc: "En las azoteas de Hong Kong, Ryu lanza disparos Hadou parabólicos calculando ángulos y velocidades para superar obstáculos y destruir los repetidores protegidos con barreras Aegis.",
    img: "../assets/img/neon_siege.webp",
  },
  {
    header: "CAPÍTULO V / VI — LA TORMENTA DEL ENJAMBRE (FLOCKING)",
    scene: "FlockingMinigame · BGM_Japan",
    genre: "Flocking Boids (32) + Parry Pulse + Modo Espejo AR",
    desc: "La energía corrupta forma una bandada de 32 Gou-Hadou oscuros que rodean pilares físicos. Ryu usa el Parry [ESPACIO] y recolecta 5 Orbes Denjin para purificar la brecha.",
    img: "../assets/img/kinect_studio.webp",
  },
  {
    header: "CAPÍTULO VI / VI (FINAL) — LA CRIPTA DEL TITÁN (GRECIA)",
    scene: "Sandbox_Tomb · BGM_Japan",
    genre: "Batalla Final vs Urien · Chapter6_BossAdaptive",
    desc: "En la Tumba Olímpica sumergida en el Mediterráneo, el algoritmo genético potencia el genoma con Chapter6_BossAdaptive (reacción más rápida, mayor guardia y agresividad) para el duelo final.",
    img: "../assets/img/suzaku_backdrop.webp",
  },
  {
    header: "EPÍLOGO — EL CAMINO DEL VERDADERO GUERRERO",
    scene: "StoryMode_Scene → MainMenu_Scene",
    genre: "Cierre Narrativo y Persistencia",
    desc: "El núcleo Aegis se fragmenta y el Satsui no Hadou se disipa. StoryCampaignProgress marca la campaña como completada y devuelve al jugador al Menú Principal conservando la evolución genética.",
    img: "../assets/img/hero_duel.webp",
  },
];

const chapBtns = Array.from(document.querySelectorAll(".chap-btn"));
function selectChapter(idx) {
  const c = CHAPTERS[idx];
  if (!c) return;
  chapBtns.forEach((b, i) => b.classList.toggle("is-active", i === idx));
  document.getElementById("chapHeader").textContent = c.header;
  document.getElementById("chapScene").textContent = c.scene;
  document.getElementById("chapGenre").textContent = c.genre;
  document.getElementById("chapDesc").textContent = c.desc;
  const img = document.getElementById("chapImg");
  if (img) img.src = c.img;
}
chapBtns.forEach((b, i) => b.addEventListener("click", () => selectChapter(i)));
selectChapter(0);

// =========================================================================
// 5. SIMULADOR EN VIVO DEL ALGORITMO GENÉTICO (GeneticEnemyEvolver.cs)
//    Población = 8, Top-2 Elitismo, Torneo k=3, Cruce Híbrido, Mutación 28%
// =========================================================================
(function initGASim() {
  const barsEl = document.getElementById("gaBars");
  const telEl = document.getElementById("gaTelemetry");
  const btnStep = document.getElementById("btnEvolveGen");
  const btnReset = document.getElementById("btnResetGen");
  if (!barsEl || !telEl) return;

  let gen = 1;
  let bestEver = 0;
  let pop = [];

  function rand(min, max) { return min + Math.random() * (max - min); }

  function evalFitness(g) {
    // Simulación fiel a ReportRoundOutcome: daño*1.4 + vidaIA*1.0 + (win?40:0) + clamp(dur*0.25,0,15)
    const skill = (0.52 - g.reaction) * 140 + g.guard * 55 + g.aggr * 65 - Math.abs(g.retreat - 0.3) * 35;
    const dmg = Math.max(10, Math.min(100, skill + rand(-18, 18)));
    const hp = Math.max(0, Math.min(100, skill * 0.72 + rand(-15, 22)));
    const win = dmg > 70 && hp > 25;
    const dur = rand(18, 55);
    return +(dmg * 1.4 + hp * 1.0 + (win ? 40 : 0) + Math.min(15, dur * 0.25)).toFixed(1);
  }

  function seed() {
    gen = 1;
    bestEver = 0;
    pop = Array.from({ length: 8 }, () => {
      const g = {
        reaction: rand(0.18, 0.46),
        guard: rand(0.15, 0.72),
        aggr: rand(0.30, 0.80),
        retreat: rand(0.15, 0.58),
      };
      g.fit = evalFitness(g);
      return g;
    });
    render();
  }

  function tournament() {
    let best = pop[Math.floor(Math.random() * 8)];
    for (let k = 0; k < 2; k++) {
      const cand = pop[Math.floor(Math.random() * 8)];
      if (cand.fit > best.fit) best = cand;
    }
    return best;
  }

  function evolve() {
    pop.sort((a, b) => b.fit - a.fit);
    const next = [
      { ...pop[0], elite: true },
      { ...pop[1], elite: true },
    ];
    while (next.length < 8) {
      const a = tournament();
      const b = tournament();
      const alpha = rand(0.25, 0.75);
      const child = {
        reaction: a.reaction + (b.reaction - a.reaction) * alpha,
        guard: Math.random() < 0.5 ? a.guard : b.guard,
        aggr: a.aggr + (b.aggr - a.aggr) * (1 - alpha),
        retreat: Math.random() < 0.5 ? a.retreat : b.retreat,
        elite: false,
      };
      if (Math.random() < 0.28) child.reaction = Math.max(0.12, Math.min(0.50, child.reaction + rand(-0.06, 0.06)));
      if (Math.random() < 0.28) child.guard = Math.max(0.10, Math.min(0.85, child.guard + rand(-0.14, 0.14)));
      if (Math.random() < 0.28) child.aggr = Math.max(0.25, Math.min(0.90, child.aggr + rand(-0.14, 0.14)));
      if (Math.random() < 0.28) child.retreat = Math.max(0.10, Math.min(0.65, child.retreat + rand(-0.14, 0.14)));
      child.fit = evalFitness(child);
      next.push(child);
    }
    next[0].fit = evalFitness(next[0]);
    next[1].fit = evalFitness(next[1]);
    pop = next;
    gen++;
    render();
  }

  function render() {
    pop.sort((a, b) => b.fit - a.fit);
    if (pop[0].fit > bestEver) bestEver = pop[0].fit;
    telEl.textContent = `GEN #${gen} | POBLACIÓN: 8 | ELITE TOP-2 | BEST FIT HISTÓRICO: ${bestEver.toFixed(1)}`;
    barsEl.innerHTML = pop
      .map((g, i) => {
        const pct = Math.min(100, Math.round((g.fit / 295) * 100));
        return `<div class="ga-row">
          <span>${i < 2 ? "★ E" + (i + 1) : "IND " + (i + 1)}</span>
          <div class="ga-track"><div class="ga-fill ${i < 2 ? "is-elite" : ""}" style="width:${pct}%"></div></div>
          <span>${g.fit.toFixed(1)}</span>
        </div>`;
      })
      .join("");
  }

  btnStep?.addEventListener("click", evolve);
  btnReset?.addEventListener("click", seed);
  seed();
})();
