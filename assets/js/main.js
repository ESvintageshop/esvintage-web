const CATEGORIES = [
  { key: "ropa", label: "Ropa", file: "content/ropa.json" },
  { key: "bolsos", label: "Bolsos", file: "content/bolsos.json" },
  { key: "zapatos", label: "Zapatos", file: "content/zapatos.json" },
  { key: "libros", label: "Libros", file: "content/libros.json" },
];

const TIPOS_ROPA = ["Chaqueta", "Mono", "Vestido", "Blusa", "Conjunto"];

function formatPrice(value) {
  if (value === undefined || value === null || value === "") return "";
  const num = Number(value);
  if (Number.isNaN(num)) return value;
  return num.toFixed(2).replace(/\.00$/, "") + " €";
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function renderCard(item, cat, idx) {
  const sold = item.disponible === false;
  const img = (item.imagenes && item.imagenes[0]) || "";
  const titulo = escapeHtml(item.titulo);
  const marca = item.marca
    ? `<div class="brand">${escapeHtml(item.marca)}</div>`
    : "";
  const comprarBtn = !sold && item.enlace_compra
    ? `<a class="btn-comprar" href="${escapeHtml(item.enlace_compra)}" target="_blank" rel="noopener">Comprar</a>`
    : "";
  const link = `producto.html?cat=${encodeURIComponent(cat)}&idx=${idx}`;
  return `
    <div class="card${sold ? " sold" : ""}">
      <a class="thumb-link" href="${link}">
        <div class="thumb">${img ? `<img src="${img}" alt="${titulo}" loading="lazy">` : ""}</div>
      </a>
      ${marca}
      <h3><a href="${link}">${titulo}</a></h3>
      <div class="price">${sold ? '<span class="sold-tag">Vendido</span>' : formatPrice(item.precio)}</div>
      ${comprarBtn}
    </div>
  `;
}

function setupImageInteractions({ container, imgEl, images, linkEl, getIndex, setIndex }) {
  if (!container || !imgEl || !images || images.length <= 1) return;

  const getIdx = typeof getIndex === "function" ? getIndex : () => 0;
  const setIdx = typeof setIndex === "function" ? setIndex : () => {};

  function show(i) {
    const clamped = ((i % images.length) + images.length) % images.length;
    setIdx(clamped);
    imgEl.src = images[clamped];
  }

  // Hover: auto-cycle through the photos once, then settle back (desktop)
  let hoverTimer = null;
  container.addEventListener("mouseenter", () => {
    const start = getIdx();
    let step = 0;
    hoverTimer = setInterval(() => {
      step++;
      if (step >= images.length) {
        clearInterval(hoverTimer);
        hoverTimer = null;
        show(start);
        return;
      }
      imgEl.src = images[(start + step) % images.length];
    }, 1100);
  });
  container.addEventListener("mouseleave", () => {
    if (hoverTimer) clearInterval(hoverTimer);
    hoverTimer = null;
    show(getIdx());
  });

  // Swipe: change photo on touch devices (mobile)
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let swiped = false;
  container.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    if (hoverTimer) {
      clearInterval(hoverTimer);
      hoverTimer = null;
    }
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    tracking = true;
    swiped = false;
  }, { passive: true });
  container.addEventListener("touchmove", (e) => {
    if (!tracking || swiped) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy)) swiped = true;
  }, { passive: true });
  container.addEventListener("touchend", (e) => {
    if (!tracking) return;
    tracking = false;
    if (!swiped) return;
    const touch = e.changedTouches[0];
    const dx = (touch ? touch.clientX : startX) - startX;
    show(getIdx() + (dx < 0 ? 1 : -1));
    if (linkEl) {
      const suppressClick = (ev) => {
        ev.preventDefault();
        linkEl.removeEventListener("click", suppressClick);
      };
      linkEl.addEventListener("click", suppressClick, { once: true });
    }
  });
}

function attachGridHoverCycles(grid, itemsList) {
  const cards = grid.querySelectorAll(".card");
  cards.forEach((card, i) => {
    const entry = itemsList[i];
    if (!entry) return;
    const item = entry.item || entry;
    const images = (item.imagenes || []).filter(Boolean);
    const thumbEl = card.querySelector(".thumb");
    const imgEl = card.querySelector(".thumb img");
    const linkEl = card.querySelector(".thumb-link");
    let current = 0;
    setupImageInteractions({
      container: thumbEl,
      imgEl,
      images,
      linkEl,
      getIndex: () => current,
      setIndex: (i2) => { current = i2; },
    });
  });
}

async function loadCategory(cat) {
  try {
    const res = await fetch(cat.file + "?v=" + Date.now());
    if (!res.ok) throw new Error("no file");
    const data = await res.json();
    return data.items || [];
  } catch (e) {
    return [];
  }
}

async function initStore() {
  const grid = document.getElementById("product-grid");
  const tabs = document.getElementById("cat-tabs");
  const tipoSelect = document.getElementById("filter-tipo");
  const marcaSelect = document.getElementById("filter-marca");
  const filtersToggle = document.getElementById("filters-toggle");
  const filtersBar = document.getElementById("filters-bar");
  if (!grid || !tabs) return;

  if (filtersToggle && filtersBar) {
    filtersToggle.addEventListener("click", () => {
      const isOpen = filtersBar.classList.toggle("open");
      filtersToggle.classList.toggle("active", isOpen);
    });
  }

  const params = new URLSearchParams(window.location.search);
  let active = params.get("cat") || CATEGORIES[0].key;
  let filtroTipo = "";
  let filtroMarca = "";

  const cache = {};
  for (const cat of CATEGORIES) {
    cache[cat.key] = await loadCategory(cat);
  }

  function updateFilterOptions() {
    const baseItems = cache[active] || [];

    if (tipoSelect) {
      tipoSelect.style.display = active === "ropa" ? "" : "none";
      if (active === "ropa") {
        tipoSelect.innerHTML = `<option value="">Todos los tipos</option>` +
          TIPOS_ROPA.map((t) => `<option value="${t}">${t}</option>`).join("");
        tipoSelect.value = TIPOS_ROPA.includes(filtroTipo) ? filtroTipo : "";
        filtroTipo = tipoSelect.value;
      } else {
        filtroTipo = "";
      }
    }

    const tipoFiltered = active === "ropa" && filtroTipo
      ? baseItems.filter((it) => it.tipo === filtroTipo)
      : baseItems;

    if (marcaSelect) {
      const marcas = Array.from(new Set(tipoFiltered.map((it) => (it.marca || "").trim()).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b, "es"));
      marcaSelect.innerHTML = `<option value="">Todas las marcas</option>` +
        marcas.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("");
      marcaSelect.value = marcas.includes(filtroMarca) ? filtroMarca : "";
      filtroMarca = marcaSelect.value;
    }
  }

  function filteredEntries() {
    const items = cache[active] || [];
    return items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (active === "ropa" && filtroTipo && item.tipo !== filtroTipo) return false;
        if (filtroMarca && (item.marca || "").trim() !== filtroMarca) return false;
        return true;
      });
  }

  function render() {
    tabs.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.cat === active);
    });
    const entries = filteredEntries();
    if (entries.length === 0) {
      grid.innerHTML = `<p class="empty-state">Próximamente, nuevas piezas…</p>`;
      return;
    }
    grid.innerHTML = entries.map(({ item, idx }) => renderCard(item, active, idx)).join("");
    attachGridHoverCycles(grid, entries.map(({ item }) => item));
  }

  tabs.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      active = btn.dataset.cat;
      filtroTipo = "";
      filtroMarca = "";
      const url = new URL(window.location);
      url.searchParams.set("cat", active);
      window.history.replaceState({}, "", url);
      updateFilterOptions();
      render();
    });
  });

  if (tipoSelect) {
    tipoSelect.addEventListener("change", () => {
      filtroTipo = tipoSelect.value;
      updateFilterOptions();
      render();
    });
  }

  if (marcaSelect) {
    marcaSelect.addEventListener("change", () => {
      filtroMarca = marcaSelect.value;
      render();
    });
  }

  updateFilterOptions();
  render();
}

async function initHomePreview() {
  const grid = document.getElementById("home-preview-grid");
  if (!grid) return;
  const all = [];
  for (const cat of CATEGORIES) {
    const items = await loadCategory(cat);
    items.forEach((item, idx) => all.push({ item, cat: cat.key, idx }));
  }
  if (all.length === 0) {
    grid.innerHTML = `<p class="empty-state">Próximamente, nuevas piezas…</p>`;
    return;
  }
  all.sort((a, b) => {
    const da = a.item.fecha_subida ? new Date(a.item.fecha_subida).getTime() : 0;
    const db = b.item.fecha_subida ? new Date(b.item.fecha_subida).getTime() : 0;
    return db - da;
  });
  const featured = all.slice(0, 4);
  grid.innerHTML = featured.map(({ item, cat, idx }) => renderCard(item, cat, idx)).join("");
  attachGridHoverCycles(grid, featured);
}

async function initAboutPage() {
  const el = document.getElementById("conocenos-text");
  if (!el) return;
  try {
    const res = await fetch("content/conocenos.json?v=" + Date.now());
    const data = await res.json();
    const parrafos = (data.texto || "").split(/\n\s*\n/);
    el.innerHTML = parrafos.map((p) => `<p>${escapeHtml(p.trim())}</p>`).join("");
  } catch (e) {
    el.innerHTML = "";
  }
}

async function initAjustes() {
  try {
    const res = await fetch("content/ajustes.json?v=" + Date.now());
    const data = await res.json();

    const navMap = {
      "nav-inicio": data.nav_inicio,
      "nav-productos": data.nav_productos,
      "nav-conocenos": data.nav_conocenos,
    };
    Object.entries(navMap).forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el && value) el.textContent = value;
    });

    const ig = document.getElementById("social-instagram");
    const tiktok = document.getElementById("social-tiktok");
    const email = document.getElementById("contact-email");
    if (ig && data.instagram) ig.href = data.instagram;
    if (tiktok && data.tiktok) tiktok.href = data.tiktok;
    if (email && data.email) {
      email.href = "mailto:" + data.email;
      email.textContent = data.email;
    }
  } catch (e) {}
}

async function initHome() {
  const heroTitulo = document.getElementById("hero-titulo");
  if (!heroTitulo) return;
  try {
    const res = await fetch("content/home.json?v=" + Date.now());
    const data = await res.json();
    if (data.hero_titulo) heroTitulo.textContent = data.hero_titulo;
    const sub = document.getElementById("hero-subtitulo");
    if (sub && data.hero_subtitulo) sub.textContent = data.hero_subtitulo;
    const btn = document.getElementById("hero-boton");
    if (btn && data.hero_boton) btn.textContent = data.hero_boton;
    const secTitulo = document.getElementById("seccion-titulo");
    if (secTitulo && data.seccion_titulo) secTitulo.textContent = data.seccion_titulo;
  } catch (e) {}
}

async function initTiendaPage() {
  const el = document.getElementById("tienda-titulo");
  if (!el) return;
  try {
    const res = await fetch("content/tienda.json?v=" + Date.now());
    const data = await res.json();
    if (data.titulo) el.textContent = data.titulo;
  } catch (e) {}
}

async function initProductoPage() {
  const tituloEl = document.getElementById("producto-titulo");
  if (!tituloEl) return;

  const params = new URLSearchParams(window.location.search);
  const catKey = params.get("cat");
  const idx = parseInt(params.get("idx"), 10);
  const cat = CATEGORIES.find((c) => c.key === catKey);
  const wrap = document.getElementById("producto-wrap");
  const notFound = document.getElementById("producto-no-encontrado");

  if (!cat || Number.isNaN(idx)) {
    if (wrap) wrap.style.display = "none";
    if (notFound) notFound.style.display = "block";
    return;
  }

  const items = await loadCategory(cat);
  const item = items[idx];

  if (!item) {
    if (wrap) wrap.style.display = "none";
    if (notFound) notFound.style.display = "block";
    return;
  }

  document.title = (item.titulo || "Producto") + " — ESvintage";

  const marcaEl = document.getElementById("producto-marca");
  if (marcaEl) marcaEl.textContent = item.marca || "";

  tituloEl.textContent = item.titulo || "";

  const tallaEl = document.getElementById("producto-talla");
  if (tallaEl) {
    if (item.talla) {
      tallaEl.textContent = "Talla: " + item.talla;
      tallaEl.style.display = "block";
    } else {
      tallaEl.style.display = "none";
    }
  }

  const descEl = document.getElementById("producto-descripcion");
  if (descEl) descEl.textContent = item.descripcion || "";

  const sold = item.disponible === false;
  const precioEl = document.getElementById("producto-precio");
  const agotadoEl = document.getElementById("producto-agotado");
  const comprarEl = document.getElementById("producto-comprar");

  if (sold) {
    if (precioEl) precioEl.style.display = "none";
    if (agotadoEl) agotadoEl.style.display = "block";
    if (comprarEl) comprarEl.style.display = "none";
  } else {
    if (precioEl) precioEl.textContent = formatPrice(item.precio);
    if (comprarEl) {
      if (item.enlace_compra) {
        comprarEl.href = item.enlace_compra;
      } else {
        comprarEl.style.display = "none";
      }
    }
  }

  const imagenes = (item.imagenes || []).filter(Boolean);
  const mainImg = document.getElementById("producto-img-principal");
  const miniaturas = document.getElementById("producto-miniaturas");

  if (imagenes.length && mainImg) {
    mainImg.src = imagenes[0];
    mainImg.alt = item.titulo || "";
  }

  let activeIndex = 0;

  if (imagenes.length > 1 && miniaturas) {
    miniaturas.innerHTML = imagenes
      .map((src, i) => `<button type="button" class="miniatura${i === 0 ? " active" : ""}" data-src="${escapeHtml(src)}"><img src="${escapeHtml(src)}" alt=""></button>`)
      .join("");
    miniaturas.querySelectorAll(".miniatura").forEach((btn, i) => {
      btn.addEventListener("click", () => {
        activeIndex = i;
        mainImg.src = btn.dataset.src;
        miniaturas.querySelectorAll(".miniatura").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });
  }

  const fotoPrincipal = document.querySelector(".producto-foto-principal");
  setupImageInteractions({
    container: fotoPrincipal,
    imgEl: mainImg,
    images: imagenes,
    getIndex: () => activeIndex,
    setIndex: (i) => {
      activeIndex = i;
      if (miniaturas) {
        miniaturas.querySelectorAll(".miniatura").forEach((b, bi) => b.classList.toggle("active", bi === i));
      }
    },
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initStore();
  initHomePreview();
  initAboutPage();
  initAjustes();
  initHome();
  initTiendaPage();
  initProductoPage();
});
