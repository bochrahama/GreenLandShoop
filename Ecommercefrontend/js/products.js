"use strict";

const PLACEHOLDER_IMAGE =
    "data:image/svg+xml;utf8," +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4.4"><rect width="4" height="4.4" fill="#e9e6dc"/></svg>');

//Normalize the product data from the API to a consistent format for the frontend. The API has inconsistent field names, so we map them to a standard structure.
// Normalize the product data from the API to a consistent format for the frontend.
function normalizeProduct(raw) {
    const images = raw.imageUrls ?? (raw.images ? raw.images.map((i) => i.url ?? i.imageUrl) : []);
    const stock = raw.productQuantity ?? null;
    return {
        id: raw.productId,
        name: raw.productName,
        description: raw.productDescription ?? "",
        price: Number(raw.productPrice ?? 0),
        stock: stock === null ? null : Number(stock),
        category: raw.categoryName ?? raw.category?.name ?? "",
        image: images[0] || raw.imageUrl || PLACEHOLDER_IMAGE,
    };
}


// The API has no field for BEST SELLER / NEW / SALE, so the badge reflects stock.
function getBadge(product) {
    if (product.stock === null) return "";
    if (product.stock <= 0) return "SOLD OUT";
    if (product.stock <= 5) return "LOW STOCK";
    return "";
}

// Same tags and classes as the hardcoded <article class="card">; the button gets data-add-to-cart.
function renderProductCard(product) {
    const id = Number(product.id);
    const url = `product.html?id=${id}`;
    const badge = getBadge(product);
    const soldOut = product.stock !== null && product.stock <= 0;
    return `
    <article class="card" data-id="${id}">
      <a href="${url}"><figure><img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy">${badge ? `<span>${escapeHtml(badge)}</span>` : ""
        }</figure></a>
      <small>${escapeHtml(product.category)}</small>
      <h3><a href="${url}">${escapeHtml(product.name)}</a></h3>
      <footer><b>${formatPrice(product.price)}</b><button type="button" data-add-to-cart="${id}"${soldOut ? " disabled" : ""}>${soldOut ? "Sold out" : "Add to Cart"
        }</button></footer>
    </article>`;
}
//renderProducts takes a container element and an array of products, and renders
// the product cards inside the container. If there are no products, it displays an empty message instead.
function renderProducts(container, products, emptyMessage = "No products found.") {
    if (products.length === 0) {
        renderState(container, "empty", emptyMessage);
        return;
    }
    container.innerHTML = products.map(renderProductCard).join("");
}

// ---- Data access 
let categoriesCache = null;
async function getCategories() {
    if (!categoriesCache) {
        const raw = await api.get("/categories");
        categoriesCache = raw.map((c) => ({ id: c.id ?? c.categoryId, name: c.name ?? c.categoryName ?? "" }));
    }
    return categoriesCache;
}

// "Fashion & Style" == "fashion and style" == "  FASHION &  STYLE "
const normalizeName = (name) => String(name).toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();

// Look the id up by NAME: ids change when the database is rebuilt, names do not.
async function resolveCategoryId(name) {
    const wanted = normalizeName(name);
    const match = (await getCategories()).find((c) => normalizeName(c.name) === wanted);
    return match ? match.id : null;
}

async function fetchProducts(query = {}) {
    const raw = await api.get(`/products${buildQuery(query)}`);
    return raw.map(normalizeProduct);
}

// productId -> image URL (used by the cart page, whose API response has no pictures)
let imageMapCache = null;
async function getProductImageMap() {
    if (!imageMapCache) {
        const map = {};
        (await fetchProducts()).forEach((p) => { map[p.id] = p.image; });
        imageMapCache = map;
    }
    return imageMapCache;
}

// One product per category in turn, so "Best Sellers" is not four items of one kind.
function pickFeatured(products, limit) {
    const byCategory = new Map();
    products.forEach((p) => {
        if (!byCategory.has(p.category)) byCategory.set(p.category, []);
        byCategory.get(p.category).push(p);
    });
    const queues = [...byCategory.values()];
    const picked = [];
    while (picked.length < limit && queues.some((q) => q.length)) {
        for (const queue of queues) {
            if (queue.length && picked.length < limit) picked.push(queue.shift());
        }
    }
    return picked;
}

// ---- Which grid on which page shows what ----------------------------------------------------
// A grid can ALSO opt in from HTML with data-category="Skincare" or data-featured (+ data-limit="4").
const MERGE_FASHION_SECTIONS = true;
const PAGE_GRIDS = {
    "index.html": [{ selector: "#best .grid", featured: true, limit: 4 }],
    "skincare.html": [{ selector: "#best .grid.four", category: "Skincare" }],
    "floor.html": [{ selector: "#best .grid.four", category: "Home Decor" }],
    "fashion.html": MERGE_FASHION_SECTIONS
        ? [{ selector: "#women .grid.four", category: "Fashion & Style", heading: { selector: "#women h2", text: "The Collection" }, hide: ["#men"] }]
        : [],
};

async function loadGrid(grid, config) {
    renderState(grid, "loading", "Loading products…");
    try {
        const search = new URLSearchParams(location.search).get("search") || "";
        const query = { search };
        if (config.category) {
            const categoryId = await resolveCategoryId(config.category);
            if (categoryId === null) {
                throw new Error(`Category "${config.category}" was not found. Did the seed data run?`);
            }
            query.categoryId = categoryId;
        }

        let products = await fetchProducts(query);
        if (config.featured) products = pickFeatured(products, Number(config.limit) || products.length);
        else if (config.limit) products = products.slice(0, Number(config.limit));

        renderProducts(grid, products, search ? "No products match your search." : "No products yet.");
    } catch (error) {
        renderState(grid, "error", error.message);
    }
}

function initProductGrids() {
    const configs = [];

    for (const config of PAGE_GRIDS[currentPage()] || []) {
        const grid = $(config.selector);
        if (!grid) continue;
        configs.push({ grid, config });
        if (config.heading) { const h = $(config.heading.selector); if (h) h.textContent = config.heading.text; }
        (config.hide || []).forEach((selector) => { const el = $(selector); if (el) el.hidden = true; });
    }

    // grids that declare themselves in the HTML
    $$("[data-category], [data-featured]").forEach((grid) => {
        if (configs.some((entry) => entry.grid === grid)) return;
        configs.push({
            grid,
            config: { category: grid.dataset.category, featured: "featured" in grid.dataset, limit: grid.dataset.limit },
        });
    });

    configs.forEach(({ grid, config }) => loadGrid(grid, config));
}
// ---- Product detail page (product.html?id=7) ------------------------------------------------
function renderProductDetail(product) {
    const soldOut = product.stock !== null && product.stock <= 0;
    const stockText = soldOut ? "Out of stock" : product.stock !== null ? `${product.stock} in stock` : "In stock";
    const maxQty = product.stock !== null && product.stock > 0 ? product.stock : 99;
    return `
    <div>
      <small><mark>${escapeHtml((product.category || "PRODUCT").toUpperCase())}</mark> • ${escapeHtml(stockText)}</small>
      <h2>${escapeHtml(product.name)}</h2>
      <p>${escapeHtml(product.description || "No description available yet.")}</p>
      <b class="price">${formatPrice(product.price)}</b>
      <div class="qty-row">
        <label for="qty">Quantity</label>
        <input id="qty" class="qty" type="number" min="1" max="${maxQty}" value="1" ${soldOut ? "disabled" : ""}>
      </div>
      <button class="btn" type="button" data-add-to-cart="${Number(product.id)}" data-qty-source="#qty" ${soldOut ? "disabled" : ""}>
        ${soldOut ? "SOLD OUT" : "ADD TO CART →"}
      </button>
      <ul><li>Free Shipping Worldwide</li></ul>
    </div>
    <figure><img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}"></figure>`;
}

async function loadProductDetail() {
    const root = document.getElementById("product-root");
    if (!root) return;

    const id = Number(new URLSearchParams(location.search).get("id"));
    if (!Number.isInteger(id) || id <= 0) {
        renderState(root, "error", "Missing or invalid product id.");
        return;
    }

    renderState(root, "loading", "Loading product…");
    try {
        const product = normalizeProduct(await api.get(`/products/${id}`));
        document.title = `${product.name} — greenLand`;
        root.innerHTML = renderProductDetail(product);
    } catch (error) {
        renderState(root, "error", error.status === 404 ? "This product does not exist." : error.message);
    }
}

onReady(loadProductDetail);

onReady(initProductGrids);