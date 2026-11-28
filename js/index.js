import { db } from "./firebase-config.js";
import { collection, getDocs, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { addToCart, updateCartBadge } from "./cart.js";
import { formatPrice, showToast, escapeHtml, initScrollHeader } from "./utils.js";
import { localProducts } from "./local-products.js";

initScrollHeader();
updateCartBadge();
initScentShowcase();
initRevealAnimations();

function initScentShowcase() {
  const carousel = document.getElementById("scent-carousel");
  const track = document.getElementById("scent-track");
  const slides = [...document.querySelectorAll(".scent-slide")];
  const dots = document.getElementById("scent-dots");
  const previous = document.getElementById("scent-prev");
  const next = document.getElementById("scent-next");
  if (!carousel || !track || !slides.length || !dots || !previous || !next) return;

  let current = 0;
  let timer;
  slides.forEach((_, index) => {
    const dot = document.createElement("button");
    dot.className = `scent-carousel__dot${index === 0 ? " active" : ""}`;
    dot.type = "button";
    dot.setAttribute("aria-label", `Prikaži miris ${index + 1}`);
    dot.addEventListener("click", () => showSlide(index));
    dots.appendChild(dot);
  });

  function showSlide(index) {
    current = (index + slides.length) % slides.length;
    track.style.transform = `translateX(-${current * 100}%)`;
    slides.forEach((slide, slideIndex) => slide.classList.toggle("scent-slide--active", slideIndex === current));
    dots.querySelectorAll("button").forEach((dot, dotIndex) => dot.classList.toggle("active", dotIndex === current));
    restartTimer();
  }

  function restartTimer() {
    window.clearInterval(timer);
    timer = window.setInterval(() => showSlide(current + 1), 6000);
  }

  previous.addEventListener("click", () => showSlide(current - 1));
  next.addEventListener("click", () => showSlide(current + 1));
  carousel.addEventListener("mouseenter", () => window.clearInterval(timer));
  carousel.addEventListener("mouseleave", restartTimer);
  restartTimer();
}

function initRevealAnimations() {
  const revealItems = document.querySelectorAll(".reveal-on-scroll");
  if (!("IntersectionObserver" in window)) {
    revealItems.forEach(item => item.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  revealItems.forEach(item => observer.observe(item));
}

const grid = document.getElementById("products-grid");
const noProducts = document.getElementById("no-products");
const filtersEl = document.getElementById("filters");

let allProducts = [];
let activeFilter = "all";

async function loadProducts() {
  // Abort early if Firebase config is still placeholder
  if (isFirebasePlaceholder()) {
    allProducts = localProducts;
    buildFilters();
    renderProducts(allProducts);
    return;
  }

  // Set a 8s timeout so we don't wait forever on bad config
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), 8000)
  );

  try {
    const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const snap = await Promise.race([getDocs(q), timeout]);
    allProducts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    buildFilters();
    renderProducts(allProducts);
  } catch (err) {
    console.error("Greška:", err);
    grid.innerHTML = "";
    if (err.message === "timeout" || err.code === "unavailable" || err.code === "permission-denied") {
      allProducts = localProducts;
      buildFilters();
      renderProducts(allProducts);
    } else {
      noProducts.style.display = "block";
    }
  }
}

function isFirebasePlaceholder() {
  // Detect if someone forgot to replace the placeholder config
  try {
    const app = db.app;
    return app.options.apiKey === "YOUR_API_KEY" || !app.options.projectId || app.options.projectId === "YOUR_PROJECT_ID";
  } catch { return false; }
}

function showConfigWarning() {
  grid.innerHTML = `
    <div style="grid-column:1/-1;">
      <div style="background:#fff8e6;border:1.5px solid #f0c040;border-radius:16px;padding:32px;text-align:center;max-width:560px;margin:0 auto;">
        <div style="font-size:2rem;margin-bottom:12px;">🔧</div>
        <h3 style="font-family:var(--font-serif);font-size:1.3rem;margin-bottom:10px;">Firebase nije konfigurisan</h3>
        <p style="color:var(--color-text-muted);font-size:0.88rem;line-height:1.7;margin-bottom:16px;">
          Da bi shop radio, potrebno je unijeti Firebase config.<br>
          Otvori fajl <code style="background:#f4f2ee;padding:2px 7px;border-radius:4px;font-size:0.82rem;">js/firebase-config.js</code> i zamijeni placeholder vrijednosti sa stvarnim Firebase projektom.
        </p>
        <a href="https://console.firebase.google.com/" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;padding:10px 20px;background:var(--color-primary);color:#fff;border-radius:10px;font-size:0.85rem;font-weight:600;">
          Otvori Firebase Console
        </a>
      </div>
    </div>
  `;
}

function buildFilters() {
  const categories = [...new Set(allProducts.map(p => p.category).filter(Boolean))];
  categories.forEach(cat => {
    const btn = document.createElement("button");
    btn.className = "filter-btn";
    btn.dataset.filter = cat;
    btn.textContent = cat;
    filtersEl.appendChild(btn);
  });
  filtersEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-btn");
    if (!btn) return;
    filtersEl.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    const filtered = activeFilter === "all" ? allProducts : allProducts.filter(p => p.category === activeFilter);
    renderProducts(filtered);
  });
}

function renderProducts(products) {
  grid.innerHTML = "";
  if (!products.length) { noProducts.style.display = "block"; return; }
  noProducts.style.display = "none";
  products.forEach((p, index) => {
    const card = createCard(p, index);
    grid.appendChild(card);
  });
  requestAnimationFrame(() => {
    grid.querySelectorAll(".product-card").forEach(card => card.classList.add("product-card--visible"));
  });
}

function createCard(p, index = 0) {
  const outOfStock = p.stock <= 0;
  const lowStock = p.stock > 0 && p.stock <= 5;
  const isNew = p.createdAt && (Date.now() - p.createdAt.toMillis() < 7 * 24 * 60 * 60 * 1000);

  const card = document.createElement("div");
  card.className = "product-card";
  card.style.setProperty("--card-index", index);
  card.innerHTML = `
    <div class="product-card__image-wrap">
      <span class="product-card__brand"><img src="/hiscc.jpg" alt="" /> Hareem Istanbul</span>
      ${outOfStock ? '<span class="product-card__badge badge--out">Nema na zalihi</span>' : lowStock ? '<span class="product-card__badge badge--low">Malo na zalihi</span>' : isNew ? '<span class="product-card__badge badge--new">Novo</span>' : ""}
      <img class="product-card__product-image" src="${escapeHtml(p.images?.[0] || "")}" alt="${escapeHtml(p.name)}" loading="lazy"
        onerror="this.style.display='none';this.parentElement.style.background='var(--color-bg-muted)'" />
      <div class="product-card__reveal" aria-hidden="true">
        <span class="product-card__reveal-hint">Povuci i otkrij</span>
        <div class="product-card__details">
          <span class="product-card__detail"><b>Jačina</b>${escapeHtml(p.profile?.intensity || "Srednja")}</span>
          <span class="product-card__detail"><b>Trajanje</b>${escapeHtml(p.profile?.longevity || "8 sati")}</span>
          <span class="product-card__detail"><b>Karakter</b>${escapeHtml(p.profile?.mood || "Elegantna")}</span>
        </div>
      </div>
    </div>
    <div class="product-card__body">
      <div class="product-card__name">${escapeHtml(p.name)}</div>
      <div class="product-card__desc">${escapeHtml(p.description || "Mirisni potpis Hareem Istanbul kolekcije.")}</div>
      <div class="product-card__footer">
        <span class="product-card__price">${formatPrice(p.price)}</span>
        <button class="product-card__add" data-id="${p.id}" aria-label="Dodaj u korpu" ${outOfStock ? "disabled" : ""}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
        </button>
      </div>
    </div>
  `;

  let dragStartX = 0;
  let dragStartY = 0;
  let hasDragged = false;
  let dragging = false;

  card.addEventListener("pointerdown", e => {
    if (e.target.closest(".product-card__add")) return;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    hasDragged = false;
    dragging = true;
    card.classList.add("product-card--dragging");
    card.setPointerCapture(e.pointerId);
  });

  card.addEventListener("pointermove", e => {
    const bounds = card.getBoundingClientRect();
    if (!dragging) {
      const x = (e.clientX - bounds.left) / bounds.width - 0.5;
      const y = (e.clientY - bounds.top) / bounds.height - 0.5;
      card.style.setProperty("--image-rotate-y", `${x * 12}deg`);
      card.style.setProperty("--image-rotate-x", `${y * -12}deg`);
      card.style.setProperty("--image-scale", "1.07");
      return;
    }
    const distanceX = e.clientX - dragStartX;
    const distanceY = e.clientY - dragStartY;
    const distance = Math.min(1, Math.hypot(distanceX, distanceY) / 110);
    hasDragged = hasDragged || Math.abs(distanceX) + Math.abs(distanceY) > 6;
    card.style.setProperty("--image-rotate-y", `${Math.max(-32, Math.min(32, distanceX / 2))}deg`);
    card.style.setProperty("--image-rotate-x", `${Math.max(-20, Math.min(20, distanceY / -2))}deg`);
    card.style.setProperty("--image-scale", `${1 + distance * 0.12}`);
    card.classList.toggle("product-card--reveal-1", distance > 0.18);
    card.classList.toggle("product-card--reveal-2", distance > 0.42);
    card.classList.toggle("product-card--reveal-3", distance > 0.7);
  });

  const releaseDrag = e => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove("product-card--dragging", "product-card--reveal-1", "product-card--reveal-2", "product-card--reveal-3");
    card.style.setProperty("--image-rotate-y", "0deg");
    card.style.setProperty("--image-rotate-x", "0deg");
    card.style.setProperty("--image-scale", "1");
    if (card.hasPointerCapture(e.pointerId)) card.releasePointerCapture(e.pointerId);
  };
  card.addEventListener("pointerup", releaseDrag);
  card.addEventListener("pointercancel", releaseDrag);
  card.addEventListener("pointerleave", () => {
    if (!dragging) {
      card.style.setProperty("--image-rotate-y", "0deg");
      card.style.setProperty("--image-rotate-x", "0deg");
      card.style.setProperty("--image-scale", "1");
    }
  });

  card.addEventListener("click", (e) => {
    if (hasDragged) {
      e.preventDefault();
      hasDragged = false;
      return;
    }
    if (e.target.closest(".product-card__add")) {
      e.stopPropagation();
      if (!outOfStock) {
        addToCart(p, 1);
        showToast(`${p.name} dodano u korpu`);
      }
      return;
    }
    window.location.href = `/product.html?id=${p.id}`;
  });

  return card;
}

loadProducts();
