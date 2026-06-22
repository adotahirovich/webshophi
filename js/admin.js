import { auth, db, storage } from "./firebase-config.js";
import {
  signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {
  ref, uploadBytesResumable, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";
import { formatPrice, showToast, escapeHtml } from "./utils.js";

let products = [];
let orders = [];
let pendingNewImages = [];
let imagesToDelete = [];

// ===== AUTH =====
onAuthStateChanged(auth, user => {
  if (user) {
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("admin-screen").style.display = "block";
    document.getElementById("sidebar-user-email").textContent = user.email;
    loadOrders();
    loadProducts();
  } else {
    document.getElementById("login-screen").style.display = "flex";
    document.getElementById("admin-screen").style.display = "none";
  }
});

document.getElementById("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const btn = document.getElementById("login-btn");
  const err = document.getElementById("login-error");
  err.style.display = "none";
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span>`;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch {
    err.textContent = "Pogrešan email ili lozinka.";
    err.style.display = "block";
    btn.disabled = false;
    btn.textContent = "Prijavi se";
  }
});

document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));

// ===== TABS =====
const tabMap = { orders: "tab-orders", products: "tab-products", "add-product": "tab-add-product" };
const tabTitles = { orders: "Narudžbe", products: "Svi proizvodi", "add-product": "Dodaj proizvod" };

document.querySelectorAll(".sidebar-nav-item").forEach(item => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".sidebar-nav-item").forEach(t => t.classList.remove("active"));
    item.classList.add("active");
    const key = item.dataset.tab;
    Object.values(tabMap).forEach(id => document.getElementById(id)?.classList.remove("active"));
    document.getElementById(tabMap[key])?.classList.add("active");
    document.getElementById("topbar-title").textContent = tabTitles[key] || "";
    if (key === "add-product") resetProductForm();
  });
});

// ===== ORDERS =====
async function loadOrders() {
  try {
    const snap = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
    orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderOrderStats();
    renderOrders();
  } catch (err) {
    console.error(err);
    document.getElementById("orders-list").innerHTML = `<p style="color:var(--color-error);padding:20px;">Greška pri učitavanju narudžbi.</p>`;
  }
}

function renderOrderStats() {
  document.getElementById("stat-total-orders").textContent = orders.length;
  document.getElementById("stat-revenue").textContent = formatPrice(orders.reduce((s, o) => s + (o.total || 0), 0));
  const today = new Date().toDateString();
  document.getElementById("stat-today").textContent = orders.filter(o => o.createdAt && new Date(o.createdAt.toMillis()).toDateString() === today).length;
}

function renderOrders() {
  const el = document.getElementById("orders-list");
  if (!orders.length) {
    el.innerHTML = `<div class="empty-state"><h3>Nema narudžbi</h3><p>Narudžbe će se ovdje pojaviti kada kupci naruče.</p></div>`;
    return;
  }
  el.innerHTML = orders.map(o => {
    const date = o.createdAt ? new Date(o.createdAt.toMillis()).toLocaleString("bs-BA") : "–";
    const items = (o.items || []).map(i => `
      <div class="order-product-line">
        <span>${escapeHtml(i.name)} × ${i.quantity}</span>
        <span>${formatPrice(i.subtotal || i.price * i.quantity)}</span>
      </div>`).join("");
    return `
      <div class="order-row" id="order-${o.id}">
        <div class="order-row-header" onclick="window._toggleOrder('${o.id}')">
          <div class="order-meta">
            <span class="order-num">${escapeHtml(o.orderNumber || o.id.slice(0,8))}</span>
            <span class="order-date">${date}</span>
            <span class="order-customer">${escapeHtml(o.customer?.fullName || "–")}</span>
            <span class="badge-status badge-status--new">${escapeHtml(o.status || "nova")}</span>
          </div>
          <div style="display:flex;align-items:center;gap:14px;">
            <span class="order-total">${formatPrice(o.total || 0)}</span>
            <div class="order-toggle">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" /></svg>
            </div>
          </div>
        </div>
        <div class="order-body">
          <div class="order-details-grid">
            <div><div class="order-detail-label">Telefon</div><div class="order-detail-value">${escapeHtml(o.customer?.phone || "–")}</div></div>
            <div><div class="order-detail-label">Grad</div><div class="order-detail-value">${escapeHtml(o.customer?.city || "–")}</div></div>
            <div><div class="order-detail-label">Adresa</div><div class="order-detail-value">${escapeHtml(o.customer?.address || "–")}</div></div>
            <div><div class="order-detail-label">Napomena</div><div class="order-detail-value">${escapeHtml(o.customer?.note || "–")}</div></div>
          </div>
          <div class="order-detail-label" style="margin-bottom:8px;">Naručeni proizvodi</div>
          <div class="order-products-list">${items}</div>
        </div>
      </div>`;
  }).join("");
}

window._toggleOrder = id => document.getElementById(`order-${id}`)?.classList.toggle("expanded");

// ===== PRODUCTS =====
async function loadProducts() {
  try {
    const snap = await getDocs(query(collection(db, "products"), orderBy("createdAt", "desc")));
    products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderProductsTable();
  } catch (err) {
    console.error(err);
  }
}

function renderProductsTable() {
  const tbody = document.getElementById("products-tbody");
  if (!products.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:36px;color:var(--color-text-muted);">Nema proizvoda – dodajte prvi!</td></tr>`;
    return;
  }
  tbody.innerHTML = products.map(p => `
    <tr>
      <td>
        <div class="product-mini">
          <img class="product-thumb"
            src="${escapeHtml(p.images?.[0] || "")}" alt=""
            onerror="this.style.background='var(--color-bg-muted)';this.removeAttribute('src')" />
          <span class="product-mini__name">${escapeHtml(p.name)}</span>
        </div>
      </td>
      <td>${formatPrice(p.price)}</td>
      <td>${p.stock ?? 0}</td>
      <td>${p.images?.length || 0}</td>
      <td>
        <div class="table-actions">
          <button class="icon-btn icon-btn--edit" onclick="window._openEdit('${p.id}')" title="Uredi">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
          </button>
          <button class="icon-btn icon-btn--delete" onclick="window._openDelete('${p.id}')" title="Obriši">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
          </button>
        </div>
      </td>
    </tr>`).join("");
}

// ===== ADD PRODUCT =====
const uploadArea = document.getElementById("upload-area");
const imageInput = document.getElementById("image-input");
const previewGrid = document.getElementById("image-preview-grid");

uploadArea.addEventListener("click", () => imageInput.click());
uploadArea.addEventListener("dragover", e => { e.preventDefault(); uploadArea.classList.add("dragover"); });
uploadArea.addEventListener("dragleave", () => uploadArea.classList.remove("dragover"));
uploadArea.addEventListener("drop", e => { e.preventDefault(); uploadArea.classList.remove("dragover"); addPreviewFiles(Array.from(e.dataTransfer.files), previewGrid, pendingNewImages); });
imageInput.addEventListener("change", () => { addPreviewFiles(Array.from(imageInput.files), previewGrid, pendingNewImages); imageInput.value = ""; });

function addPreviewFiles(files, grid, list) {
  files.filter(f => f.type.startsWith("image/")).forEach(file => {
    const url = URL.createObjectURL(file);
    list.push({ file, url });
    addPreviewItem(grid, url, () => { const idx = list.findIndex(i => i.url === url); if (idx > -1) list.splice(idx, 1); });
  });
}

function addPreviewItem(grid, url, onRemove) {
  const wrap = document.createElement("div");
  wrap.className = "image-preview-item";
  wrap.innerHTML = `<img src="${url}" alt="" /><button class="remove-img" type="button">×</button>`;
  wrap.querySelector(".remove-img").addEventListener("click", () => { wrap.remove(); onRemove(); });
  grid.appendChild(wrap);
}

document.getElementById("save-product-btn").addEventListener("click", saveProduct);

async function saveProduct() {
  const name = document.getElementById("p-name").value.trim();
  const price = parseFloat(document.getElementById("p-price").value);
  const desc = document.getElementById("p-desc").value.trim();
  const stock = parseInt(document.getElementById("p-stock").value) || 0;
  const category = document.getElementById("p-category").value.trim();

  if (!name || isNaN(price) || !desc) { showToast("Popunite sva obavezna polja (naziv, cijena, opis).", "error"); return; }

  const btn = document.getElementById("save-product-btn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Čuvanje...`;

  try {
    const prog = document.getElementById("upload-progress");
    const bar = document.getElementById("upload-progress-bar");
    const urls = await uploadImages(pendingNewImages.map(i => i.file), prog, bar);
    await addDoc(collection(db, "products"), { name, price, description: desc, stock, category, images: urls, createdAt: serverTimestamp() });
    showToast("Proizvod uspješno dodan!");
    resetProductForm();
    await loadProducts();
    document.querySelector('[data-tab="products"]').click();
  } catch (err) {
    console.error(err);
    showToast("Greška pri dodavanju.", "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:15px;height:15px;"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg> <span id="save-product-label">Dodaj proizvod</span>`;
  }
}

function resetProductForm() {
  ["p-name","p-price","p-desc","p-stock","p-category"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("edit-product-id").value = "";
  document.getElementById("product-form-title").textContent = "Dodaj novi proizvod";
  document.getElementById("cancel-edit-btn").style.display = "none";
  previewGrid.innerHTML = "";
  pendingNewImages.length = 0;
}

document.getElementById("cancel-edit-btn").addEventListener("click", resetProductForm);

// ===== EDIT MODAL =====
window._openEdit = id => {
  const p = products.find(x => x.id === id);
  if (!p) return;
  document.getElementById("modal-product-id").value = id;
  document.getElementById("modal-name").value = p.name || "";
  document.getElementById("modal-price").value = p.price || "";
  document.getElementById("modal-desc").value = p.description || "";
  document.getElementById("modal-stock").value = p.stock ?? 0;
  document.getElementById("modal-category").value = p.category || "";

  const grid = document.getElementById("modal-images-grid");
  grid.innerHTML = "";
  imagesToDelete.length = 0;
  const modalPending = [];

  (p.images || []).forEach(url => {
    const wrap = document.createElement("div");
    wrap.className = "image-preview-item";
    wrap.innerHTML = `<img src="${escapeHtml(url)}" alt="" onerror="this.style.display='none'" /><button class="remove-img" type="button">×</button>`;
    wrap.querySelector(".remove-img").addEventListener("click", () => { imagesToDelete.push(url); wrap.remove(); });
    grid.appendChild(wrap);
  });

  const modalInput = document.getElementById("modal-image-input");
  const modalArea = document.getElementById("modal-upload-area");
  modalArea.onclick = () => modalInput.click();
  modalInput.onchange = () => { addPreviewFiles(Array.from(modalInput.files), grid, modalPending); modalInput.value = ""; };

  document.getElementById("save-edit-btn").onclick = async () => {
    const name = document.getElementById("modal-name").value.trim();
    const price = parseFloat(document.getElementById("modal-price").value);
    const desc = document.getElementById("modal-desc").value.trim();
    const stock = parseInt(document.getElementById("modal-stock").value) || 0;
    const category = document.getElementById("modal-category").value.trim();
    if (!name || isNaN(price)) { showToast("Naziv i cijena su obavezni.", "error"); return; }

    const btn = document.getElementById("save-edit-btn");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>`;

    try {
      for (const url of imagesToDelete) { try { await deleteObject(ref(storage, url)); } catch {} }
      const prog = document.getElementById("modal-upload-progress");
      const bar = document.getElementById("modal-upload-progress-bar");
      const newUrls = await uploadImages(modalPending.map(i => i.file), prog, bar);
      const existing = (p.images || []).filter(u => !imagesToDelete.includes(u));
      await updateDoc(doc(db, "products", id), { name, price, description: desc, stock, category, images: [...existing, ...newUrls] });
      showToast("Proizvod ažuriran!");
      closeModal("edit-modal");
      await loadProducts();
    } catch (err) {
      console.error(err);
      showToast("Greška pri ažuriranju.", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Spremi promjene";
    }
  };

  openModal("edit-modal");
};

// ===== DELETE MODAL =====
window._openDelete = id => { document.getElementById("delete-product-id").value = id; openModal("delete-modal"); };

document.getElementById("confirm-delete-btn").addEventListener("click", async () => {
  const id = document.getElementById("delete-product-id").value;
  const p = products.find(x => x.id === id);
  if (!p) return;
  const btn = document.getElementById("confirm-delete-btn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span>`;
  try {
    for (const url of (p.images || [])) { try { await deleteObject(ref(storage, url)); } catch {} }
    await deleteDoc(doc(db, "products", id));
    showToast("Proizvod obrisan.");
    closeModal("delete-modal");
    await loadProducts();
  } catch (err) {
    console.error(err);
    showToast("Greška pri brisanju.", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Obriši";
  }
});

// ===== MODAL HELPERS =====
function openModal(id) { document.getElementById(id).classList.add("open"); document.body.style.overflow = "hidden"; }
function closeModal(id) { document.getElementById(id).classList.remove("open"); document.body.style.overflow = ""; }

["close-edit-modal","close-edit-modal-2"].forEach(id => document.getElementById(id)?.addEventListener("click", () => closeModal("edit-modal")));
["close-delete-modal","cancel-delete-btn"].forEach(id => document.getElementById(id)?.addEventListener("click", () => closeModal("delete-modal")));
document.querySelectorAll(".modal-overlay").forEach(o => o.addEventListener("click", e => { if (e.target === o) closeModal(o.id); }));

// ===== UPLOAD HELPER =====
async function uploadImages(files, progressEl, progressBar) {
  if (!files.length) return [];
  progressEl.style.display = "block";
  const urls = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const path = `products/${Date.now()}_${Math.random().toString(36).slice(2)}_${file.name}`;
    await new Promise((resolve, reject) => {
      const task = uploadBytesResumable(ref(storage, path), file);
      task.on("state_changed",
        snap => { progressBar.style.width = ((i / files.length + snap.bytesTransferred / snap.totalBytes / files.length) * 100) + "%"; },
        reject,
        async () => { urls.push(await getDownloadURL(task.snapshot.ref)); resolve(); }
      );
    });
  }
  progressBar.style.width = "100%";
  setTimeout(() => { progressEl.style.display = "none"; progressBar.style.width = "0%"; }, 600);
  return urls;
}
