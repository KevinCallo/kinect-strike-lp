// Pétalos de Sakura flotando sobre el Castillo Suzaku (respeta prefers-reduced-motion)
(function initSakuraPetals() {
  const canvas = document.getElementById("sakura-canvas");
  if (!canvas) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ctx = canvas.getContext("2d");
  const hero = canvas.parentElement;
  let w = 0;
  let h = 0;
  const petals = [];
  const COUNT = 34;

  function resize() {
    w = canvas.width = hero ? hero.clientWidth : window.innerWidth;
    h = canvas.height = hero ? hero.clientHeight : window.innerHeight;
  }

  resize();
  window.addEventListener("resize", resize);

  for (let i = 0; i < COUNT; i++) {
    petals.push({
      x: Math.random() * w,
      y: Math.random() * h,
      size: Math.random() * 5 + 4,
      vx: Math.random() * 0.7 + 0.35,
      vy: Math.random() * 0.55 + 0.3,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.03,
      sway: Math.random() * Math.PI * 2,
      color: i % 4 === 0 ? "rgba(253, 224, 71, 0.55)" : "rgba(255, 209, 220, 0.72)"
    });
  }

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const p of petals) {
      p.sway += 0.018;
      p.x += p.vx + Math.sin(p.sway) * 0.35;
      p.y += p.vy;
      p.angle += p.spin;

      if (p.y > h + 16 || p.x > w + 16) {
        p.x = Math.random() * (w * 0.9) - 40;
        p.y = -12;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(tick);
  }
  tick();
})();

// Menú móvil
const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");
if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });
}

// Pestañas de Controles (Teclado / Azure Kinect)
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.id === targetId);
    });
  });
});

// Lightbox de capturas
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxCaption = document.getElementById("lightboxCaption");
const lightboxClose = document.getElementById("lightboxClose");

function closeLightbox() {
  if (!lightbox) return;
  lightbox.classList.remove("is-open");
  lightbox.setAttribute("aria-hidden", "true");
}

document.querySelectorAll("[data-lightbox]").forEach((card) => {
  card.addEventListener("click", () => {
    if (!lightbox || !lightboxImg || !lightboxCaption) return;
    lightboxImg.src = card.dataset.lightbox;
    lightboxImg.alt = card.dataset.caption || "Captura de KINECT STRIKE 2D";
    lightboxCaption.textContent = card.dataset.caption || "";
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
  });
});

if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
if (lightbox) {
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });
}

// Modal bajo demanda para Encuesta GUESS-18 (lazy load del iframe al abrir)
const openSurveyBtn = document.getElementById("openSurveyModal");
const surveyModal = document.getElementById("surveyModal");
const closeSurveyBtn = document.getElementById("closeSurveyModal");
const surveyIframe = document.getElementById("surveyIframe");

function openSurveyModal() {
  if (!surveyModal) return;
  if (surveyIframe && !surveyIframe.getAttribute("src") && surveyIframe.dataset.src) {
    surveyIframe.setAttribute("src", surveyIframe.dataset.src);
  }
  surveyModal.classList.add("is-open");
  surveyModal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeSurveyModal() {
  if (!surveyModal) return;
  surveyModal.classList.remove("is-open");
  surveyModal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

if (openSurveyBtn) openSurveyBtn.addEventListener("click", openSurveyModal);
if (closeSurveyBtn) closeSurveyBtn.addEventListener("click", closeSurveyModal);
if (surveyModal) {
  surveyModal.addEventListener("click", (e) => {
    if (e.target === surveyModal) closeSurveyModal();
  });
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeLightbox();
    closeSurveyModal();
  }
});
