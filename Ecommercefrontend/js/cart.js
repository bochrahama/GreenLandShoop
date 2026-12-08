"use strict";


function normalizeCart(raw) {
    const items = (raw?.items ?? raw?.cartItems ?? []).map((i) => {
        const unitPrice = Number(i.price ?? i.unitPrice ?? 0);
        const quantity = Number(i.quantity ?? 0);
        return {
            cartItemId: i.cartItemId ?? i.id,
            productId: i.productId,
            name: i.productName ?? i.name ?? "Product",
            unitPrice,
            quantity,
            lineTotal: Number(i.totalPrice ?? i.lineTotal ?? unitPrice * quantity),
        };
    });
    const total = Number(raw?.totalPrice ?? raw?.grandTotal ?? raw?.total ?? items.reduce((sum, i) => sum + i.lineTotal, 0));
    return { items, total };
}

function countItems(cart) {
    return cart.items.reduce((sum, item) => sum + item.quantity, 0);
}

// ---- Header counter (every <i class="count"> on the page) ----------------------------------
function setCartCount(count) {
    try { localStorage.setItem(CART_COUNT_KEY, String(count)); } catch { /* storage blocked */ }
    $$(".count").forEach((el) => { el.textContent = count; });
}

async function fetchCart() {
    return normalizeCart(await api.get("/cart", { auth: true }));
}

async function refreshCartCount() {
    if (!isLoggedIn()) { setCartCount(0); return; }
    try {
        const cart = normalizeCart(await api.get("/cart", { auth: true, redirectOn401: false }));
        setCartCount(countItems(cart));
    } catch (error) {
        // Token rejected by the server: quietly log out. Any other error: keep the cached number.
        if (error.status === 401) { clearToken(); setCartCount(0); updateNavbar(); }
    }
}

// ---- Add to cart ------------------------------------------------------------------------------
async function addToCart(productId, quantity = 1) {
    const cart = normalizeCart(
        await api.post("/cart/items", { productId: Number(productId), quantity }, { auth: true })
    );
    setCartCount(countItems(cart)); // the response IS the updated cart: no second request
    return cart;
}

// ONE listener for every product card, including cards that JavaScript creates later.
document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-add-to-cart]");
    if (!button || button.disabled) return;

    if (!isLoggedIn()) { redirectToLogin(getToken() ? "expired" : "required"); return; }

    const label = button.textContent;
    button.disabled = true;
    button.textContent = "Adding…";
    try {
        await addToCart(button.dataset.addToCart, 1);
        showToast("Added to your cart");
        button.textContent = "Added ✓";
        setTimeout(() => { button.textContent = label; button.disabled = false; }, 1200);
    } catch (error) {
        if (error.status !== 401) showToast(error.message, "error"); // e.g. "Not enough stock available."
        button.textContent = label;
        button.disabled = false;
    }
});

// ---- Adapters for the inline scripts of cart.html and product.html ---------------------------------
// The inline code calls cartItems(await api("/api/cart")) and expects each line as
// { id, name, price, image, quantity }. For the REST calls below, "id" is the PRODUCT id,
// because that is what this API's PUT/DELETE /cart/items/{id} routes use.
function cartItems(data) {
    const list = Array.isArray(data) ? data : data?.items || [];
    return list.map((it) => {
        const p = it.product || it;
        return {
            id: it.id ?? it.productId ?? p.id,
            name: p.name || p.title || "Product",
            price: Number(p.price ?? it.price ?? 0),
            image: p.image || p.imageUrl || "",
            quantity: Number(it.quantity ?? 1),
        };
    });
}

onLegacy("GET", "/cart", async () => {
    const cart = await fetchCart();
    setCartCount(countItems(cart));

    // The cart response has no picture: look them up from the (public) product list. Failure is not fatal.
    let images = {};
    try { images = await getProductImageMap(); } catch { /* the cart still renders, just without pictures */ }

    return {
        total: cart.total,
        items: cart.items.map((i) => ({
            id: i.productId, productId: i.productId, cartItemId: i.cartItemId,
            name: i.name, price: i.unitPrice, quantity: i.quantity, image: images[i.productId] || "",
        })),
    };
});

// product.html: POST /api/cart { productId, quantity } -> POST /cart/items
onLegacy("POST", "/cart", async ({ body }) => {
    const cart = await api.post("/cart/items", { productId: Number(body.productId), quantity: Number(body.quantity) || 1 }, { auth: true });
    // product.html bumps the counter itself right after this call, so do not touch it now;
    // re-sync with the server a moment later instead.
    setTimeout(refreshCartCount, 200);
    return cart;
});

// cart.html: PUT /api/cart/{productId} { quantity } -> PUT /cart/items/{productId}
onLegacy("PUT", "/cart/:id", ({ params, body }) =>
    api.put(`/cart/items/${encodeURIComponent(params.id)}`, { quantity: Number(body.quantity) }, { auth: true })
);

// cart.html: DELETE /api/cart/{productId} -> DELETE /cart/items/{productId}
onLegacy("DELETE", "/cart/:id", ({ params }) =>
    api.del(`/cart/items/${encodeURIComponent(params.id)}`, { auth: true })
);

// ---- Start ------------------------------------------------------------------------------------------
// Paint the cached number immediately (no flash of 0), then confirm with the server.
function readCachedCount() {
    try { return Number(localStorage.getItem(CART_COUNT_KEY)) || 0; } catch { return 0; }
}
setCartCount(isLoggedIn() ? readCachedCount() : 0);
onReady(() => {
    // cart.html loads the cart itself (and updates the counter from it): do not ask twice.
    if (currentPage() !== "cart.html") refreshCartCount();
});

// ---- cart.html page: items, delivery form, place order (needs js/algeria.js) ----
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("order-form");
    if (!form) return; // this part runs only on cart.html
    const message = document.getElementById("cart-message");
    const list = document.getElementById("cart-items");
    const totalBox = document.getElementById("cart-total");
    const errorBox = document.getElementById("order-error");
    const wilayaSelect = document.getElementById("wilaya");
    const communeSelect = document.getElementById("commune");
    const submit = form.querySelector(".cp-submit");
    let images = {};

    // ---- Wilaya -> communes ----------------------------------------------
    ALGERIA.forEach((w) => wilayaSelect.add(new Option(`${w.code} - ${w.name}`, w.code)));

    wilayaSelect.addEventListener("change", () => {
        const wilaya = ALGERIA.find((w) => w.code === wilayaSelect.value);
        communeSelect.length = 1; // keep only "Choose a commune"
        wilaya?.communes.forEach((name) => communeSelect.add(new Option(name, name)));
        communeSelect.disabled = !wilaya;
    });

    // ---- Cart ------------------------------------------------------------
    function showMessage(html) {
        form.hidden = true;
        message.hidden = false;
        message.innerHTML = html;
    }

    function render(cart) {
        setCartCount(countItems(cart));
        if (!cart.items.length) {
            showMessage('Your cart is empty. <a href="index.html">Start shopping</a>');
            return;
        }
        list.innerHTML = cart.items.map((item) => `
      <article class="cp-item">
        ${images[item.productId]
                ? `<img src="${escapeHtml(images[item.productId])}" alt="">`
                : '<div class="cp-noimg"></div>'}
        <div>
          <h3>${escapeHtml(item.name)}</h3>
          <span class="cp-price">${formatPrice(item.unitPrice)}</span>
          <div class="cp-qty">
            <button type="button" aria-label="Less" data-id="${escapeHtml(item.productId)}" data-qty="${item.quantity - 1}">−</button>
            <span>${item.quantity}</span>
            <button type="button" aria-label="More" data-id="${escapeHtml(item.productId)}" data-qty="${item.quantity + 1}">+</button>
          </div>
        </div>
        <button type="button" class="cp-remove" aria-label="Remove" data-id="${escapeHtml(item.productId)}" data-qty="0">×</button>
      </article>`).join("");
        totalBox.textContent = formatPrice(cart.total);
        message.hidden = true;
        form.hidden = false;
    }

    // +, − and × : data-qty is the new quantity (0 = remove)
    list.addEventListener("click", async (event) => {
        const button = event.target.closest("button[data-id]");
        if (!button) return;
        const url = `/cart/items/${encodeURIComponent(button.dataset.id)}`;
        const quantity = Number(button.dataset.qty);
        list.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        submit.disabled = true;
        try {
            if (quantity < 1) await api.del(url, { auth: true });
            else await api.put(url, { quantity }, { auth: true });
        } catch (error) {
            if (error.status !== 401) showToast(error.message, "error");
        }
        try {
            render(await fetchCart()); // always show what the server really has
        } catch (error) {
            if (error.status !== 401) showMessage(escapeHtml(error.message));
        }
        submit.disabled = false;
    });

    // ---- Place order -----------------------------------------------------
    function showError(text) {
        errorBox.textContent = text;
        errorBox.hidden = !text;
        if (text) errorBox.scrollIntoView({ block: "center" });
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        Object.keys(data).forEach((key) => { data[key] = data[key].trim(); });
        const phone = (data.phone || "").replace(/[\s.-]/g, "").replace(/^(\+213|00213)/, "0");

        if (!data.firstName || !data.lastName) return showError("Enter your first and last name.");
        if (!/^0[567]\d{8}$/.test(phone)) return showError("Enter a valid mobile number, e.g. 0550 00 00 00.");
        if (!data.wilaya || !data.commune) return showError("Choose your wilaya and commune.");
        if (!data.address) return showError("Enter your address.");
        showError("");

        const wilaya = ALGERIA.find((w) => w.code === data.wilaya);
        const body = {
            customerName: `${data.firstName} ${data.lastName}`,
            phoneNumber: phone,
            shippingAddress: `${data.address}, ${data.commune}, ${wilaya.code} - ${wilaya.name}`,
        };

        submit.disabled = true;
        submit.textContent = "SENDING…";
        try {
            const order = await api.post("/order/checkout", body, { auth: true });
            setCartCount(0);
            showMessage(`<b>Thank you!</b> Order #${escapeHtml(order?.id ?? "")} was received. We will call you to confirm it.<br><br><a href="orders.html">View my orders</a>`);
        } catch (error) {
            if (error.status !== 401) showError(error.message);
            submit.disabled = false;
            submit.textContent = "PLACE ORDER";
        }
    });

    // ---- Start -----------------------------------------------------------
    async function start() {
        if (!isLoggedIn()) { redirectToLogin("required"); return; }
        try {
            const cart = await fetchCart();
            try { images = await getProductImageMap(); } catch { /* no pictures, not fatal */ }
            render(cart);
        } catch (error) {
            if (error.status !== 401) showMessage(escapeHtml(error.message));
        }
    }
    start();
});
