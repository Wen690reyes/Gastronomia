"use strict";

/* ===============================================================
   SABORÉ | Explorador Gastronómico (versión web para Vercel)
   - Consulta TheMealDB a través de /api/themealdb (función Python)
   - Los favoritos se guardan en el navegador (localStorage)
   =============================================================== */

const API = "https://www.themealdb.com/api/json/v1/1";
const FAV_KEY = "sabore_favoritos";

/* ---------- Utilidades ---------- */
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* si el navegador bloquea el almacenamiento, la app sigue funcionando */
  }
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// Solo se aceptan enlaces http(s) para los botones de video y fuente
function safeUrl(url) {
  return /^https?:\/\//i.test(url || "") ? url : "";
}

function loadFavs() {
  const stored = load(FAV_KEY, []);
  return Array.isArray(stored) ? stored.map(String) : [];
}

/* ---------- Estado ---------- */
const state = {
  page: "home",
  recipeId: null,                                   // receta abierta
  overlay: null,                                    // { label, meals } (búsqueda rápida / cocinas del inicio)
  explore: { term: "", label: "", meals: [] },
  cat: { selected: "", label: "", meals: [] },
  area: { selected: "", label: "", meals: [] },
  favs: loadFavs(),
};

const main = document.getElementById("main");

/* ---------- API ---------- */
async function getJSON(url, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// Dirección directa de TheMealDB (respaldo si la función de Vercel no existe)
const DIRECT = {
  search: (p) => `${API}/search.php?${new URLSearchParams({ s: p.s })}`,
  lookup: (p) => `${API}/lookup.php?${new URLSearchParams({ i: p.i })}`,
  categories: () => `${API}/categories.php`,
  areas: () => `${API}/list.php?a=list`,
  filter: (p) => `${API}/filter.php?${new URLSearchParams(p.c ? { c: p.c } : { a: p.a })}`,
};

async function request(endpoint, params) {
  try {
    return await getJSON(`/api/themealdb?${new URLSearchParams({ endpoint, ...params })}`);
  } catch (proxyError) {
    return await getJSON(DIRECT[endpoint](params));
  }
}

// Caché en memoria para no repetir consultas
const cache = new Map();
function api(endpoint, params = {}) {
  const key = `${endpoint}?${new URLSearchParams(params)}`;
  if (!cache.has(key)) {
    const promise = request(endpoint, params).catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, promise);
  }
  return cache.get(key);
}

const searchMeals = async (term) => (await api("search", { s: term })).meals || [];
const getCategories = async () => (await api("categories")).categories || [];
const getAreas = async () => (await api("areas")).meals || [];
const getMeal = async (id) => ((await api("lookup", { i: id })).meals || [])[0] || null;
const filterMeals = async (kind, value) => (await api("filter", { [kind]: value })).meals || [];

/* ---------- Piezas de interfaz ---------- */
const isFav = (id) => state.favs.includes(String(id));

function favButton(id, full) {
  const on = isFav(id);
  const label = on ? "♥ Quitar de favoritos" : (full ? "♡ Guardar en favoritos" : "♡ Guardar");
  return `<button class="btn ${full ? "wide" : "small"}" data-action="fav" data-meal="${esc(id)}">${on ? (full ? label : "♥ Quitar") : label}</button>`;
}

function mealCard(m) {
  const id = String(m.idMeal);
  const img = safeUrl(m.strMealThumb)
    ? `<img src="${esc(m.strMealThumb)}" alt="${esc(m.strMeal || "Receta")}" loading="lazy">`
    : "";
  return `<article class="card">
    ${img}
    <div class="meal-name">${esc(m.strMeal || "Receta")}</div>
    <div class="meal-meta">${esc(m.strArea || "Cocina internacional")} · ${esc(m.strCategory || "Receta")}</div>
    <div class="card-actions">
      <button class="btn small" data-action="open" data-meal="${esc(id)}">Ver receta →</button>
      ${favButton(id, false)}
    </div>
  </article>`;
}

function mealGrid(meals) {
  if (!meals.length) {
    return `<div class="notice">No encontramos recetas con esos criterios. Prueba otra búsqueda.</div>`;
  }
  return `<div class="grid">${meals.map(mealCard).join("")}</div>`;
}

function metric(label, value) {
  return `<div class="metric"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
}

const title = (text, sub) =>
  `<div class="section-title">${text}</div>${sub ? `<div class="subtle">${sub}</div>` : ""}`;

function resultsBlock(box) {
  if (!box.label) return "";
  return `<h3 class="result-title">${esc(box.label)}</h3>${mealGrid(box.meals)}`;
}

/* ---------- Vistas ---------- */
async function viewHome() {
  const [categories, areas, featured] = await Promise.all([
    getCategories(), getAreas(), searchMeals("chicken"),
  ]);
  const areaNames = areas.map((a) => a.strArea).filter(Boolean).slice(0, 8);
  return `<div class="metrics">
      ${metric("Categorías culinarias", categories.length)}
      ${metric("Cocinas del mundo", areas.length)}
      ${metric("Tus favoritos", state.favs.length)}
    </div>
    ${title("✨ ¿Qué se te antoja hoy?", "Una pequeña selección para despertar tu inspiración.")}
    <div style="height:1rem"></div>
    ${mealGrid(featured.slice(0, 6))}
    <hr>
    ${title("🌎 Explora culturas gastronómicas")}
    <div class="areas">
      ${areaNames.map((a) => `<button class="btn" data-action="area-go" data-area="${esc(a)}">🌐 ${esc(a)}</button>`).join("")}
    </div>`;
}

function viewExplore() {
  return `${title("🍽️ Explora el recetario", "Busca por nombre y descubre cómo preparar cada platillo.")}
    <form class="inline" id="exploreForm" autocomplete="off">
      <div class="field">
        <label for="exploreTerm">¿Qué receta estás buscando?</label>
        <input id="exploreTerm" type="text" placeholder="Ej. pasta, curry, salmon..." value="${esc(state.explore.term)}">
      </div>
      <button class="btn" type="submit">Descubrir recetas</button>
    </form>
    ${resultsBlock(state.explore)}`;
}

async function viewCategory() {
  const categories = await getCategories();
  const names = categories.map((c) => c.strCategory).filter(Boolean);
  if (!names.length) return `${title("🥗 Explora por categoría")}<div class="notice">No se pudieron cargar las categorías.</div>`;
  if (!names.includes(state.cat.selected)) state.cat.selected = names[0];
  const cat = categories.find((c) => c.strCategory === state.cat.selected) || {};
  return `${title("🥗 Explora por categoría", "Elige el tipo de platillo que quieres preparar.")}
    <form class="inline" id="catForm">
      <div class="field">
        <label for="catSelect">Categoría</label>
        <select id="catSelect">${names.map((n) => `<option ${n === state.cat.selected ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
      </div>
      <button class="btn" type="submit">Ver platillos</button>
    </form>
    <div class="cat-info">
      ${safeUrl(cat.strCategoryThumb) ? `<img src="${esc(cat.strCategoryThumb)}" alt="${esc(cat.strCategory)}">` : ""}
      ${cat.strCategoryDescription ? `<p>${esc(cat.strCategoryDescription)}</p>` : ""}
    </div>
    ${resultsBlock(state.cat)}`;
}

async function viewArea() {
  const areas = (await getAreas()).map((a) => a.strArea).filter(Boolean);
  if (!areas.length) return `${title("🗺️ Un viaje por la gastronomía")}<div class="notice">No se pudieron cargar las cocinas.</div>`;
  if (!areas.includes(state.area.selected)) state.area.selected = areas[0];
  return `${title("🗺️ Un viaje por la gastronomía", "Elige una región y descubre sus recetas tradicionales.")}
    <form class="inline" id="areaForm">
      <div class="field">
        <label for="areaSelect">Cocina del mundo</label>
        <select id="areaSelect">${areas.map((n) => `<option ${n === state.area.selected ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
      </div>
      <button class="btn" type="submit">Explorar esta cocina</button>
    </form>
    ${resultsBlock(state.area)}`;
}

async function viewFav() {
  const meals = (await Promise.all(state.favs.map((id) => getMeal(id).catch(() => null)))).filter(Boolean);
  return `${title("♥ Tu recetario personal", "Las recetas que guardaste para preparar después.")}
    <div style="height:1rem"></div>
    ${meals.length ? mealGrid(meals) : `<div class="notice">Todavía no tienes favoritos. Guarda recetas con el botón «♡ Guardar».</div>`}`;
}

function viewOverlay() {
  return `${title(esc(state.overlay.label))}
    <div style="height:1rem"></div>
    ${mealGrid(state.overlay.meals)}`;
}

async function viewRecipe(id) {
  const meal = await getMeal(id);
  const back = `<button class="btn" data-action="back">← Volver a explorar</button>`;
  if (!meal) {
    return `${title("Tu próxima creación")}${back}<div class="notice">No fue posible cargar los detalles de esta receta.</div>`;
  }

  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = String(meal[`strIngredient${i}`] || "").trim();
    const measure = String(meal[`strMeasure${i}`] || "").trim();
    if (name) ingredients.push(`<li><b>${esc(name)}</b>${measure ? ` — ${esc(measure)}` : ""}</li>`);
  }

  const steps = String(meal.strInstructions || "No hay instrucciones disponibles.")
    .replace(/\r/g, "\n").split(/\n+/).map((s) => s.trim()).filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`).join("");

  const video = safeUrl(meal.strYoutube);
  const source = safeUrl(meal.strSource);

  return `${title("Tu próxima creación")}
    ${back}
    <div class="recipe">
      <div class="recipe-side">
        ${safeUrl(meal.strMealThumb) ? `<img src="${esc(meal.strMealThumb)}" alt="${esc(meal.strMeal)}">` : ""}
        <div class="section-title">${esc(meal.strMeal || "Receta")}</div>
        <span class="pill">${esc(meal.strCategory || "Sin categoría")}</span><span class="pill">${esc(meal.strArea || "Internacional")}</span>
        <div class="stack">
          ${favButton(meal.idMeal, true)}
          ${video ? `<a class="linkbtn wide" href="${esc(video)}" target="_blank" rel="noopener noreferrer">▶ Ver video de preparación</a>` : ""}
          ${source ? `<a class="linkbtn wide" href="${esc(source)}" target="_blank" rel="noopener noreferrer">↗ Fuente original</a>` : ""}
        </div>
      </div>
      <div class="recipe-panel">
        <h3>🧺 Ingredientes</h3>
        ${ingredients.length ? `<ul>${ingredients.join("")}</ul>` : "<p>No hay ingredientes registrados.</p>"}
        <hr>
        <h3>👨‍🍳 Preparación</h3>
        ${steps}
      </div>
    </div>`;
}

/* ---------- Render ---------- */
let renderToken = 0;

function errorHTML(err) {
  return `<div class="notice error">No se pudo conectar con TheMealDB: ${esc(err.message)}. Intenta de nuevo en unos segundos.</div>`;
}

async function render(skeleton = false) {
  const token = ++renderToken;
  document.querySelectorAll("#nav button").forEach((b) => {
    b.classList.toggle("active", !state.recipeId && !state.overlay && b.dataset.page === state.page);
  });
  if (skeleton) main.innerHTML = `<div class="skeleton"></div>`;

  let html;
  try {
    if (state.recipeId) html = await viewRecipe(state.recipeId);
    else if (state.overlay) html = viewOverlay();
    else {
      const views = { home: viewHome, explore: viewExplore, category: viewCategory, area: viewArea, fav: viewFav };
      html = await views[state.page]();
    }
  } catch (err) {
    html = errorHTML(err);
  }
  if (token === renderToken) main.innerHTML = html;
}

// Muestra un esqueleto mientras se consulta la API y luego pinta la vista
async function withLoading(task) {
  main.innerHTML = `<div class="skeleton"></div>`;
  try {
    await task();
  } catch (err) {
    renderToken++;
    main.innerHTML = errorHTML(err);
    return;
  }
  await render();
}

const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

/* ---------- Eventos ---------- */
document.addEventListener("click", (e) => {
  const nav = e.target.closest("#nav button");
  if (nav) {
    state.page = nav.dataset.page;
    state.overlay = null;
    state.recipeId = null;
    render(true);
    toTop();
    return;
  }

  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === "open") {
    state.recipeId = btn.dataset.meal;
    render(true);
    toTop();
  } else if (action === "back") {
    state.recipeId = null;
    render();
    toTop();
  } else if (action === "fav") {
    const id = String(btn.dataset.meal);
    state.favs = isFav(id) ? state.favs.filter((x) => x !== id) : [...state.favs, id];
    save(FAV_KEY, state.favs);
    render();
  } else if (action === "area-go") {
    const area = btn.dataset.area;
    withLoading(async () => {
      state.overlay = { label: `Cocina de ${area}`, meals: await filterMeals("a", area) };
    });
    toTop();
  }
});

document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target.id;

  if (form === "quickForm") {
    const input = document.getElementById("quickTerm");
    const term = input.value.trim();
    if (!term) return;
    withLoading(async () => {
      state.recipeId = null;
      state.overlay = { label: `Resultados para «${term}»`, meals: await searchMeals(term) };
    });
    toTop();
  } else if (form === "exploreForm") {
    const term = document.getElementById("exploreTerm").value.trim();
    if (!term) return;
    state.explore.term = term;
    withLoading(async () => {
      state.explore.label = `Resultados para «${term}»`;
      state.explore.meals = await searchMeals(term);
    });
  } else if (form === "catForm") {
    const selected = document.getElementById("catSelect").value;
    state.cat.selected = selected;
    withLoading(async () => {
      state.cat.label = `Categoría: ${selected}`;
      state.cat.meals = await filterMeals("c", selected);
    });
  } else if (form === "areaForm") {
    const selected = document.getElementById("areaSelect").value;
    state.area.selected = selected;
    withLoading(async () => {
      state.area.label = `Cocina de ${selected}`;
      state.area.meals = await filterMeals("a", selected);
    });
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "exploreTerm") state.explore.term = e.target.value;
});

document.addEventListener("change", (e) => {
  if (e.target.id === "catSelect") {
    state.cat = { selected: e.target.value, label: "", meals: [] };
    render();
  } else if (e.target.id === "areaSelect") {
    state.area = { selected: e.target.value, label: "", meals: [] };
    render();
  }
});

render(true);
