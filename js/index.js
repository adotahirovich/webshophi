import { db } from "./firebase-config.js";
import { collection, getDocs, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { addToCart, updateCartBadge } from "./cart.js";
import { formatPrice, showToast, escapeHtml, initScrollHeader } from "./utils.js";

initScrollHeader();
updateCartBadge();

const grid = document.getElementById("products-grid");
const noProducts = document.getElementById("no-products");
const filtersEl = document.getElementById("filters");

let allProducts = [];
let activeFilter = "all";

async function loadProducts() {
  try {
    const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    allProducts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    buildFilters();
    renderProducts(allProducts);
  } catch (err) {
    console.error("Greška:", err);
    grid.innerHTML = "";
    noProducts.style.display = "block";
  }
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
  products.forEach(p => grid.appendChild(createCard(p)));
}

function createCard(p) {
  const outOfStock = p.stock <= 0;
  const lowStock = p.stock > 0 && p.stock <= 5;
  const isNew = p.createdAt && (Date.now() - p.createdAt.toMillis() < 7 * 24 * 60 * 60 * 1000);

  const card = document.createElement("div");
  card.className = "product-card";
  card.innerHTML = `
    <div class="product-card__image-wrap">
      ${outOfStock ? '<span class="product-card__badge badge--out">Nema na zalihi</span>' : lowStock ? '<span class="product-card__badge badge--low">Malo na zalihi</span>' : isNew ? '<span class="product-card__badge badge--new">Novo</span>' : ""}
      <img src="${escapeHtml(p.images?.[0] || "")}" alt="${escapeHtml(p.name)}" loading="lazy"
        onerror="this.style.display='none';this.parentElement.style.background='var(--color-bg-muted)'" />
    </div>
    <div class="product-card__body">
      <div class="product-card__name">${escapeHtml(p.name)}</div>
      <div class="product-card__desc">${escapeHtml(p.description || "")}</div>
      <div class="product-card__footer">
        <span class="product-card__price">${formatPrice(p.price)}</span>
        <button class="product-card__add" data-id="${p.id}" aria-label="Dodaj u korpu" ${outOfStock ? "disabled" : ""}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
        </button>
      </div>
    </div>
  `;

  card.addEventListener("click", (e) => {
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
