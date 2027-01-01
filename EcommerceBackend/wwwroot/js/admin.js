"use strict";

(function () { // UX convenience ONLY. Anyone can delete this check in DevTools. The real security
    // boundary is [Authorize(Roles = "Admin")] on the API, which can't be bypassed from here.
    if (!requireLogin()) return;
    if (!getUserRoles().includes("Admin")) {
        location.replace("index.html");
        return;
    }

    const LOW_STOCK = 5;          // same default as GET /products/low-stock
    const PAGE_SIZE = 10;
    const ORDER_STATUSES = ["Pending", "Processing", "Completed", "Cancelled"];
    const VIEW_NAMES = ["dashboard", "products", "orders", "categories"];

    const state = {
        view: "dashboard",
        products: [], categories: [], orders: [],
        loaded: false,
        query: "",
        showStats: true,
        // products
        stockFilter: "all", categoryFilter: "", sort: { key: "name", dir: "asc" }, page: 1,
        selected: new Set(),
        // orders
        orderFilter: "all", orderPage: 1,
    };
    let pendingQuery = "";

    const ICONS = {
        dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
        package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
        cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
        tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
        store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
        logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
        calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
        menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
        plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
        filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
        sort: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
        edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
        trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
        layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
        eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        dollar: '<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
        bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
        chart: '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>',
    };
    const icon = (name) =>
        `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

    // ---- Small helpers ---------------------------------------------------------------------
    const esc = escapeHtml;                                   // from ui.js
    const sum = (list, fn) => list.reduce((t, x) => t + fn(x), 0);
    const num = (n) => Number(n || 0).toLocaleString("en-US");
    const shortId = (id) => "#" + String(id).slice(0, 8).toUpperCase();
    const initial = (text) => (String(text || "?").trim().charAt(0) || "?").toUpperCase();
    const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();
    const pct = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

    function normProduct(r) {
        return {
            id: r.productId,
            name: r.productName ?? "",
            description: r.productDescription ?? "",
            price: Number(r.productPrice ?? 0),
            stock: Number(r.productQuantity ?? 0),
            category: r.categoryName ?? "",
            categoryId: r.categoryId ?? null,
            image: (r.imageUrls && r.imageUrls[0]) || "",
        };
    }

    function normOrder(r) {
        const items = (r.items ?? []).map((i) => ({
            productId: i.productId,
            name: i.productName ?? "Product",
            qty: Number(i.quantity ?? 0),
            price: Number(i.unitPrice ?? 0),
        }));
        return {
            id: r.orderId,
            date: r.orderDate,
            status: String(r.status ?? "Pending"),
            address: r.shippingAddress ?? "",
            customer: r.customerName ?? "",
            email: r.customerEmail ?? "",
            items,
            total: sum(items, (i) => i.qty * i.price),
        };
    }

    const stockStatus = (p) => (p.stock <= 0 ? "out" : p.stock <= LOW_STOCK ? "low" : "in");
    const STOCK_LABEL = { in: "In Stock", low: "Low Stock", out: "Out of Stock" };


    const liveOrders = () => state.orders.filter((o) => o.status !== "Cancelled");

    function productRows() {
        const sales = new Map();
        for (const o of liveOrders()) {
            for (const i of o.items) {
                const e = sales.get(i.productId) || { units: 0, revenue: 0 };
                e.units += i.qty;
                e.revenue += i.qty * i.price;
                sales.set(i.productId, e);
            }
        }
        return state.products.map((p) => {
            const s = sales.get(p.id) || { units: 0, revenue: 0 };
            return { ...p, units: s.units, revenue: s.revenue, status: stockStatus(p) };
        });
    }

    function computeStats() {
        const live = liveOrders();
        const now = new Date();
        const thisM = monthKey(now);
        const prevM = thisM - 1;
        const inMonth = (o, key) => { const d = new Date(o.date); return !Number.isNaN(d.getTime()) && monthKey(d) === key; };
        const month = (key) => {
            const list = live.filter((o) => inMonth(o, key));
            return { revenue: sum(list, (o) => o.total), units: sum(list, (o) => sum(o.items, (i) => i.qty)) };
        };
        const cur = month(thisM), prev = month(prevM);
        const revenue = sum(live, (o) => o.total);
        const units = sum(live, (o) => sum(o.items, (i) => i.qty));
        const dates = live.map((o) => new Date(o.date)).filter((d) => !Number.isNaN(d.getTime()));
        const first = dates.length ? new Date(Math.min(...dates)) : null;
        const months = first ? Math.max(1, thisM - monthKey(first) + 1) : 1;
        const rows = state.products;
        return {
            totalProducts: rows.length,
            low: rows.filter((p) => stockStatus(p) === "low").length,
            out: rows.filter((p) => stockStatus(p) === "out").length,
            revenue, units,
            revenuePct: pct(cur.revenue, prev.revenue),
            unitsPct: pct(cur.units, prev.units),
            avgMonthly: revenue / months,
            orderCount: live.length,
        };
    }

    // ---- Feedback: toast, dialogs ----------------------------------------------------------
    const dlg = () => document.getElementById("dlg");

    function confirmBox({ title, message, ok = "Confirm", danger = false }) {
        return new Promise((resolve) => {
            const box = document.getElementById("confirm");
            box.innerHTML = `
        <div class="dlg-head"><h2 id="confirm-title">${esc(title)}</h2></div>
        <div class="dlg-body"><p class="confirm-text">${esc(message)}</p></div>
        <div class="dlg-actions">
          <button type="button" class="btn ghost" data-v="0">Cancel</button>
          <button type="button" class="btn ${danger ? "danger" : ""}" data-v="1">${esc(ok)}</button>
        </div>`;
            box.onclick = (e) => {
                const b = e.target.closest("[data-v]");
                if (b) { box.close(); resolve(b.dataset.v === "1"); }
                else if (e.target === box) { box.close(); resolve(false); }
            };
            box.oncancel = () => resolve(false);     // Esc
            box.showModal();
            box.querySelector("[data-v='0']").focus();
        });
    }

    // Opens a form dialog. fields = HTML for the inputs, onSubmit(FormData) may throw to show an error.
    function openForm({ title, subtitle = "", fields, submit = "Save", onSubmit, onOpen }) {
        const d = dlg();
        d.className = "";
        d.innerHTML = `
      <form class="dlg-form">
        <div class="dlg-head">
          <div><h2 id="dlg-title">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>
          <button type="button" class="row-btn" data-act="close" aria-label="Close">${icon("x")}</button>
        </div>
        <div class="dlg-body">
          ${fields}
          <div class="form-error" role="alert" hidden></div>
        </div>
        <div class="dlg-actions">
          <button type="button" class="btn ghost" data-act="close">Cancel</button>
          <button type="submit" class="btn">${esc(submit)}</button>
        </div>
      </form>`;
        const form = d.querySelector("form");
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = form.querySelector("[type=submit]");
            const err = form.querySelector(".form-error");
            btn.disabled = true;
            err.hidden = true;
            try {
                await onSubmit(new FormData(form));
                d.close();
            } catch (ex) {
                err.textContent = ex.message || "Something went wrong.";
                err.hidden = false;
                btn.disabled = false;
            }
        });
        if (onOpen) onOpen(form);
        d.showModal();
        const first = form.querySelector("input:not([type=hidden]), select, textarea");
        if (first) first.focus();
    }

    function openInfo({ title, subtitle = "", body, wide = false }) {
        const d = dlg();
        d.className = wide ? "wide" : "";
        d.innerHTML = `
      <div class="dlg-head">
        <div><h2 id="dlg-title">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>
        <button type="button" class="row-btn" data-act="close" aria-label="Close">${icon("x")}</button>
      </div>
      <div class="dlg-body">${body}</div>
      <div class="dlg-actions"><button type="button" class="btn ghost" data-act="close">Close</button></div>`;
        d.showModal();
    }

    // ---- CSV export ------------------------------------------------------------------------
    function downloadCsv(filename, rows) {
        const cell = (v) => {
            if (typeof v === "number") return String(v);
            let s = String(v ?? "");
            if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;       // stop spreadsheet formula injection
            return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const text = "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
        const a = Object.assign(document.createElement("a"), { href: url, download: filename });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // ---- Shared view pieces ----------------------------------------------------------------
    function deltaChip(value) {
        if (value === null || !Number.isFinite(value)) return `<span class="delta flat">–</span>`;
        const up = value >= 0;
        return `<span class="delta ${up ? "up" : "down"}">${up ? "↑" : "↓"} ${Math.abs(value).toFixed(0)}%</span>`;
    }

    function statsHtml() {
        const s = computeStats();
        const card = (tone, ic, label, value, chip, note) => `
      <article class="stat">
        <span class="stat-icon tone-${tone}">${icon(ic)}</span>
        <p class="stat-label">${label}</p>
        <strong>${value}</strong>
        <small>${chip}${note}</small>
      </article>`;
        const stockChip = s.low + s.out > 0
            ? `<span class="delta warn">${s.low + s.out} need restock</span>`
            : `<span class="delta up">All stocked</span>`;
        return `<section class="stats" aria-label="Store statistics">
      ${card("green", "package", "Total Products", num(s.totalProducts), stockChip, "active in store")}
      ${card("gold", "dollar", "Product Revenue", formatPrice(s.revenue), deltaChip(s.revenuePct), "vs last month")}
      ${card("blue", "bag", "Products Sold", num(s.units), deltaChip(s.unitsPct), "vs last month")}
      ${card("clay", "chart", "Avg. Monthly Sales", formatPrice(s.avgMonthly), `<span class="delta flat">${num(s.orderCount)} orders</span>`, "excl. cancelled")}
    </section>`;
    }

    function thumb(p) {
        return `<span class="thumb">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : esc(initial(p.name))}</span>`;
    }

    function pager(total, page, size, key) {
        const pages = Math.max(1, Math.ceil(total / size));
        const from = total === 0 ? 0 : (page - 1) * size + 1;
        const to = Math.min(total, page * size);
        const nums = [];
        for (let n = 1; n <= pages; n++) {
            if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n);
            else if (nums[nums.length - 1] !== "…") nums.push("…");
        }
        const btn = (label, n, opts = {}) =>
            `<button type="button" data-page="${n}" data-key="${key}" ${opts.disabled ? "disabled" : ""} class="${opts.active ? "is-active" : ""}" ${opts.label ? `aria-label="${opts.label}"` : ""} ${opts.active ? 'aria-current="page"' : ""}>${label}</button>`;
        return `<div class="pager"><span>Showing ${from}-${to} of ${num(total)}</span>
      <div class="pages">
        ${btn("‹", page - 1, { disabled: page <= 1, label: "Previous page" })}
        ${nums.map((n) => (n === "…" ? "<span>…</span>" : btn(n, n, { active: n === page }))).join("")}
        ${btn("›", page + 1, { disabled: page >= pages, label: "Next page" })}
      </div></div>`;
    }

    const orderBadge = (status) => `<span class="badge ${esc(status.toLowerCase())}">${esc(status)}</span>`;

    // ---- View: Dashboard -------------------------------------------------------------------
    function dashboardView() {
        const rows = productRows();
        const recent = state.orders.slice(0, 6);
        const attention = rows.filter((p) => p.status !== "in").sort((a, b) => a.stock - b.stock).slice(0, 6);
        const top = rows.filter((p) => p.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
        const name = getUserName().split(" ")[0] || "there";

        return `
      <div class="page-head">
        <div><h1>Welcome back, ${esc(name)}</h1><p>Here is how GreenLand Shoop is doing today.</p></div>
        <div class="actions"><a class="btn" href="#products" data-act="go-add">${icon("plus")} Add New Product</a></div>
      </div>
      ${statsHtml()}
      <div class="cols">
        <section class="panel">
          <header><h2>Recent orders</h2><a href="#orders">View all</a></header>
          ${recent.length ? `<div class="table-wrap" style="border:0;border-radius:0"><table>
            <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th><th></th></tr></thead>
            <tbody>${recent.map((o) => `
              <tr>
                <td><b>${shortId(o.id)}</b></td>
                <td>${esc(o.customer || o.email || "—")}</td>
                <td class="muted">${esc(formatDate(o.date))}</td>
                <td class="num">${formatPrice(o.total)}</td>
                <td>${orderBadge(o.status)}</td>
                <td class="c-act"><button type="button" class="row-btn" data-act="view-order" data-id="${esc(o.id)}" aria-label="View order" title="View order">${icon("eye")}</button></td>
              </tr>`).join("")}</tbody></table></div>`
                : `<div class="empty"><b>No orders yet</b>Orders placed in the store will appear here.</div>`}
        </section>
        <div class="stack">
          <section class="panel">
            <header><h2>Needs restocking</h2><a href="#products">All products</a></header>
            ${attention.length ? `<ul class="list">${attention.map((p) => `
              <li>${thumb(p)}<span class="grow"><b>${esc(p.name)}</b><small>${p.stock <= 0 ? "Sold out" : p.stock + " left"}</small></span>
              <button type="button" class="btn ghost sm" data-act="stock-product" data-id="${p.id}">Restock</button></li>`).join("")}</ul>`
                : `<div class="empty"><b>All stocked</b>Nothing is running low.</div>`}
          </section>
          <section class="panel">
            <header><h2>Top sellers</h2></header>
            ${top.length ? `<ul class="list">${top.map((p, i) => `
              <li><span class="rank">${i + 1}</span><span class="grow"><b>${esc(p.name)}</b><small>${num(p.units)} sold</small></span><b class="num">${formatPrice(p.revenue)}</b></li>`).join("")}</ul>`
                : `<div class="empty"><b>No sales yet</b>Your best sellers will show up here.</div>`}
          </section>
        </div>
      </div>`;
    }

    // ---- View: Products --------------------------------------------------------------------
    const SORTS = {
        "name:asc": "Name (A–Z)", "name:desc": "Name (Z–A)",
        "price:asc": "Price (low to high)", "price:desc": "Price (high to low)",
        "units:desc": "Best selling", "revenue:desc": "Highest revenue",
        "stock:asc": "Lowest stock", "stock:desc": "Highest stock",
    };

    function visibleProducts() {
        const q = state.query.trim().toLowerCase();
        let list = productRows();
        const counts = { all: list.length, in: 0, low: 0, out: 0 };
        list.forEach((p) => { counts[p.status]++; });
        list = list.filter((p) =>
            (state.stockFilter === "all" || p.status === state.stockFilter) &&
            (!state.categoryFilter || String(p.categoryId) === state.categoryFilter) &&
            (!q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)));
        const { key, dir } = state.sort;
        const m = dir === "asc" ? 1 : -1;
        list.sort((a, b) => (key === "name" ? a.name.localeCompare(b.name) * m : (a[key] - b[key]) * m || a.name.localeCompare(b.name)));
        return { list, counts };
    }

    function sortTh(label, key) {
        const active = state.sort.key === key;
        const aria = active ? (state.sort.dir === "asc" ? "ascending" : "descending") : "none";
        return `<th aria-sort="${aria}"><button type="button" class="th-sort" data-sort="${key}">${label} ${icon("sort")}</button></th>`;
    }

    function productsView() {
        const { list, counts } = visibleProducts();
        const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        if (state.page > pages) state.page = pages;
        const pageRows = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
        const allOnPage = pageRows.length > 0 && pageRows.every((p) => state.selected.has(p.id));
        const chip = (key, label) => `<button type="button" class="chip ${state.stockFilter === key ? "is-active" : ""}" data-stock="${key}">${label} (${counts[key]})</button>`;
        const sortValue = `${state.sort.key}:${state.sort.dir}`;

        return `
      <div class="page-head">
        <div><h1>Products</h1><p>Manage your products, track inventory, and grow your store</p></div>
        <div class="actions">
          <button type="button" class="btn ghost" data-act="export-products">${icon("download")} Export</button>
          <button type="button" class="btn" data-act="add-product">${icon("plus")} Add New Product</button>
        </div>
      </div>
      ${state.showStats ? statsHtml() : ""}
      <div class="toolbar">
        ${chip("all", "All Products")}${chip("in", "In Stock")}${chip("out", "Out of Stock")}${chip("low", "Low Stock")}
        <span class="spacer"></span>
        <label class="select">${icon("filter")}<select data-bind="category" aria-label="Filter by category">
          <option value="">All categories</option>
          ${state.categories.map((c) => `<option value="${c.id}" ${String(c.id) === state.categoryFilter ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
        </select></label>
        <label class="select">${icon("sort")}<select data-bind="sort" aria-label="Sort products">
          ${!SORTS[sortValue] ? `<option value="" selected>Sorted by column</option>` : ""}
          ${Object.entries(SORTS).map(([v, l]) => `<option value="${v}" ${v === sortValue ? "selected" : ""}>${l}</option>`).join("")}
        </select></label>
        <label class="switch"><span>Show Statistics</span><input type="checkbox" role="switch" data-bind="stats" ${state.showStats ? "checked" : ""}><i></i></label>
      </div>
      ${state.selected.size ? `<div class="bulk" role="status">${state.selected.size} selected
        <button type="button" class="btn danger sm" data-act="remove-selected">${icon("trash")} Remove from store</button>
        <button type="button" class="btn ghost sm" data-act="clear-selection">Clear</button></div>` : ""}
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th class="c-check"><input type="checkbox" class="cb" data-sel-all ${allOnPage ? "checked" : ""} aria-label="Select all on this page"></th>
            ${sortTh("Product", "name")}<th>Category</th>${sortTh("Price", "price")}${sortTh("Sales", "units")}${sortTh("Revenue", "revenue")}${sortTh("Stock", "stock")}
            <th>Status</th><th class="c-act">Action</th>
          </tr></thead>
          <tbody>
            ${pageRows.length ? pageRows.map((p) => `
            <tr class="${state.selected.has(p.id) ? "is-sel" : ""}">
              <td class="c-check"><input type="checkbox" class="cb" data-sel="${p.id}" ${state.selected.has(p.id) ? "checked" : ""} aria-label="Select ${esc(p.name)}"></td>
              <td><div class="prod">${thumb(p)}<b title="${esc(p.name)}">${esc(p.name)}</b></div></td>
              <td class="muted">${esc(p.category || "—")}</td>
              <td class="num">${formatPrice(p.price)}</td>
              <td class="num">${num(p.units)} pcs</td>
              <td class="num">${formatPrice(p.revenue)}</td>
              <td class="num">${num(p.stock)} pcs</td>
              <td><span class="badge ${p.status}">${STOCK_LABEL[p.status]}</span></td>
              <td class="c-act">
                <button type="button" class="row-btn" data-act="edit-product" data-id="${p.id}" aria-label="Edit ${esc(p.name)}" title="Edit">${icon("edit")}</button>
                <button type="button" class="row-btn" data-act="stock-product" data-id="${p.id}" aria-label="Adjust stock of ${esc(p.name)}" title="Adjust stock">${icon("layers")}</button>
                <button type="button" class="row-btn danger" data-act="remove-product" data-id="${p.id}" aria-label="Remove ${esc(p.name)}" title="Remove from store">${icon("trash")}</button>
              </td>
            </tr>`).join("")
                : `<tr><td colspan="9"><div class="empty"><b>No products found</b>${state.products.length ? "Try a different filter or search." : "Add your first product to get started."}</div></td></tr>`}
          </tbody>
        </table>
      </div>
      ${pager(list.length, state.page, PAGE_SIZE, "page")}`;
    }

    // ---- View: Orders ----------------------------------------------------------------------
    function visibleOrders() {
        const q = state.query.trim().toLowerCase();
        const counts = { all: state.orders.length };
        ORDER_STATUSES.forEach((s) => { counts[s] = state.orders.filter((o) => o.status === s).length; });
        const list = state.orders.filter((o) =>
            (state.orderFilter === "all" || o.status === state.orderFilter) &&
            (!q || o.id.toLowerCase().includes(q) || o.customer.toLowerCase().includes(q) || o.email.toLowerCase().includes(q) ||
                o.items.some((i) => i.name.toLowerCase().includes(q))));
        return { list, counts };
    }

    function statusSelect(o) {
        const locked = o.status === "Cancelled";
        return `<select class="status-select st-${o.status.toLowerCase()}" data-order="${esc(o.id)}" aria-label="Status of order ${shortId(o.id)}" ${locked ? "disabled" : ""}>
      ${ORDER_STATUSES.map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select>`;
    }

    function ordersView() {
        const { list, counts } = visibleOrders();
        const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        if (state.orderPage > pages) state.orderPage = pages;
        const pageRows = list.slice((state.orderPage - 1) * PAGE_SIZE, state.orderPage * PAGE_SIZE);
        const chip = (key, label) => `<button type="button" class="chip ${state.orderFilter === key ? "is-active" : ""}" data-order-filter="${key}">${label} (${counts[key]})</button>`;

        return `
      <div class="page-head">
        <div><h1>Orders</h1><p>Review customer orders and move them through fulfilment</p></div>
        <div class="actions"><button type="button" class="btn ghost" data-act="export-orders">${icon("download")} Export</button></div>
      </div>
      <div class="toolbar">${chip("all", "All Orders")}${ORDER_STATUSES.map((s) => chip(s, s)).join("")}</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th class="c-act">Action</th></tr></thead>
          <tbody>
            ${pageRows.length ? pageRows.map((o) => `
            <tr>
              <td><b>${shortId(o.id)}</b></td>
              <td><div class="prod"><span class="thumb">${esc(initial(o.customer || o.email))}</span>
                <span><b>${esc(o.customer || "Customer")}</b><small>${esc(o.email)}</small></span></div></td>
              <td class="muted">${esc(formatDate(o.date))}</td>
              <td class="num">${num(sum(o.items, (i) => i.qty))}</td>
              <td class="num">${formatPrice(o.total)}</td>
              <td>${statusSelect(o)}</td>
              <td class="c-act"><button type="button" class="row-btn" data-act="view-order" data-id="${esc(o.id)}" aria-label="View order ${shortId(o.id)}" title="View order">${icon("eye")}</button></td>
            </tr>`).join("")
                : `<tr><td colspan="7"><div class="empty"><b>No orders found</b>${state.orders.length ? "Try a different filter or search." : "Orders placed in the store will appear here."}</div></td></tr>`}
          </tbody>
        </table>
      </div>
      ${pager(list.length, state.orderPage, PAGE_SIZE, "orderPage")}`;
    }

    // ---- View: Categories ------------------------------------------------------------------
    function categoriesView() {
        const q = state.query.trim().toLowerCase();
        const counts = new Map();
        state.products.forEach((p) => counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1));
        const list = state.categories.filter((c) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q));
        return `
      <div class="page-head">
        <div><h1>Categories</h1><p>Group your products so customers can browse the store</p></div>
        <div class="actions"><button type="button" class="btn" data-act="add-category">${icon("plus")} Add Category</button></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Description</th><th>Products</th><th class="c-act">Action</th></tr></thead>
          <tbody>
            ${list.length ? list.map((c) => {
            const n = counts.get(c.id) || 0;
            return `<tr>
              <td><div class="prod"><span class="thumb">${esc(initial(c.name))}</span><b>${esc(c.name)}</b></div></td>
              <td class="muted" style="white-space:normal;max-width:420px">${esc(c.description || "—")}</td>
              <td class="num">${n}</td>
              <td class="c-act">
                <button type="button" class="row-btn" data-act="edit-category" data-id="${c.id}" aria-label="Edit ${esc(c.name)}" title="Edit">${icon("edit")}</button>
                <button type="button" class="row-btn danger" data-act="delete-category" data-id="${c.id}" aria-label="Delete ${esc(c.name)}" title="${n ? "Move or remove its products first" : "Delete"}" ${n ? "disabled" : ""}>${icon("trash")}</button>
              </td></tr>`;
        }).join("")
                : `<tr><td colspan="4"><div class="empty"><b>No categories</b>Create a category before adding products.</div></td></tr>`}
          </tbody>
        </table>
      </div>`;
    }

    // ---- Rendering & routing ---------------------------------------------------------------
    const VIEWS = { dashboard: dashboardView, products: productsView, orders: ordersView, categories: categoriesView };
    const PLACEHOLDERS = { dashboard: "Search products…", products: "Search products or categories…", orders: "Search orders, customers, items…", categories: "Search categories…" };

    function updateChrome() {
        document.querySelectorAll(".nav a[data-view]").forEach((a) => {
            const on = a.dataset.view === state.view;
            a.classList.toggle("is-active", on);
            if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
        });
        const pending = state.orders.filter((o) => o.status === "Pending").length;
        for (const id of ["nav-pending", "bell-count"]) {
            const el = document.getElementById(id);
            el.textContent = pending > 99 ? "99+" : pending;
            el.hidden = pending === 0;
        }
        document.getElementById("search").placeholder = PLACEHOLDERS[state.view];
        document.title = `${state.view[0].toUpperCase() + state.view.slice(1)} — GreenLand Admin`;
    }

    function render() {
        updateChrome();
        if (!state.loaded) return;
        document.getElementById("view").innerHTML = VIEWS[state.view]();
    }

    function route() {
        const name = location.hash.slice(1);
        state.view = VIEW_NAMES.includes(name) ? name : "dashboard";
        state.query = pendingQuery;
        document.getElementById("search").value = pendingQuery;
        pendingQuery = "";
        state.page = 1;
        state.orderPage = 1;
        document.getElementById("side").classList.remove("open");
        render();
        window.scrollTo(0, 0);
    }

    // ---- Data loading ----------------------------------------------------------------------
    async function loadAll() {
        const view = document.getElementById("view");
        if (!state.loaded) view.innerHTML = `<p class="state" role="status">Loading your store…</p>`;
        try {
            const [products, categories, orders] = await Promise.all([
                api.get("/products"),
                api.get("/categories"),
                api.get("/admin/orders", { auth: true }),
            ]);
            state.products = products.map(normProduct);
            state.categories = categories.map((c) => ({ id: c.id, name: c.name ?? "", description: c.description ?? "" }));
            state.orders = orders.map(normOrder).sort((a, b) => new Date(b.date) - new Date(a.date));
            state.loaded = true;
            // drop selections of products that no longer exist
            const ids = new Set(state.products.map((p) => p.id));
            state.selected.forEach((id) => { if (!ids.has(id)) state.selected.delete(id); });
            render();
        } catch (error) {
            if (error.status === 403) { location.replace("index.html"); return; }   // logged in but not an admin
            if (error.status === 401) return;                                        // api.js already redirects to login
            if (!state.loaded) {
                view.innerHTML = `<div class="state state--error" role="alert">${esc(error.message)}<br><button type="button" class="btn" data-act="reload">Try again</button></div>`;
            } else {
                showToast(error.message, "error");
            }
        }
    }

    // Runs an API action, then reloads data. Shows the API's error message on failure.
    async function mutate(action, successMessage) {
        try {
            await action();
            await loadAll();
            if (successMessage) showToast(successMessage);
            return true;
        } catch (error) {
            if (error.status !== 401) showToast(error.message, "error");
            return false;
        }
    }

    // ---- Product dialogs -------------------------------------------------------------------
    function productDto(fd) {
        return {
            productName: String(fd.get("name")).trim(),
            productDescription: String(fd.get("description")).trim() || null,
            productPrice: Number(fd.get("price")),
            productQuantity: Math.trunc(Number(fd.get("stock"))),
            productCategoryId: Number(fd.get("categoryId")),
            imageUrl: String(fd.get("image")).trim(),
        };
    }

    function openProductForm(product) {
        if (!state.categories.length) {
            showToast("Create a category first, then add products to it.", "error");
            location.hash = "categories";
            return;
        }
        const editing = Boolean(product);
        const p = product || { name: "", description: "", price: "", stock: 0, categoryId: state.categories[0].id, image: "" };
        openForm({
            title: editing ? "Edit product" : "Add new product",
            subtitle: editing ? `Updating “${p.name}”` : "It appears in the store as soon as you save.",
            submit: editing ? "Save changes" : "Add product",
            fields: `
        <label>Product name<input name="name" required maxlength="200" value="${esc(p.name)}" placeholder="e.g. Organic Cotton Hoodie"></label>
        <label>Description<textarea name="description" placeholder="A short description for the product page">${esc(p.description)}</textarea></label>
        <div class="two">
          <label>Price (DA)<input name="price" type="number" required min="0.01" max="100000" step="0.01" value="${esc(p.price)}"></label>
          <label>Stock (pcs)<input name="stock" type="number" required min="0" step="1" value="${esc(p.stock)}"></label>
        </div>
        <label>Category<select name="categoryId" required>
          ${state.categories.map((c) => `<option value="${c.id}" ${Number(c.id) === Number(p.categoryId) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
        </select></label>
        <label>Upload pictures<input name="files" type="file" multiple accept=".jpg,.jpeg,.png,.webp"></label>
        <div class="img-row">
          <label>Image path or URL<input name="image" list="known-images" maxlength="500" value="${esc(p.image)}" placeholder="images/home/p2.jpg">
            <span class="hint">Pick one of the store images or paste a link. Leave empty for no image.</span></label>
          <span class="thumb" id="img-preview" style="width:44px;height:44px">${p.image ? `<img src="${esc(p.image)}" alt="">` : esc(initial(p.name))}</span>
        </div>`,
            onOpen(form) {
                const preview = form.querySelector("#img-preview");
                form.elements.image.addEventListener("input", (e) => {
                    const v = e.target.value.trim();
                    preview.textContent = "";
                    if (v) { const img = new Image(); img.alt = ""; img.src = v; preview.appendChild(img); }
                    else preview.textContent = initial(form.elements.name.value);
                });
            },
            async onSubmit(fd) {
                const dto = productDto(fd);
                let productId = p.id;
                if (editing) {
                    await api.put(`/products/${p.id}`, dto, { auth: true });
                } else {
                    const created = await api.post("/products", dto, { auth: true });
                    productId = created.productId;
                }

                const files = fd.getAll("files").filter((f) => f.size > 0);
                let failed = false;
                if (files.length) {
                    const data = new FormData();
                    files.forEach((f) => data.append("files", f));
                    const res = await fetch(`/api/admin/manage/${productId}/images`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${getToken()}` },
                        body: data,
                    });
                    failed = !res.ok;
                }

                await loadAll();
                if (failed) showToast("Product saved, but the upload failed.", "error");
                else showToast(editing ? "Product updated" : "Product added");
            },
        });
    }

    function openStockForm(product) {
        openForm({
            title: "Adjust stock",
            subtitle: `${product.name} · currently ${num(product.stock)} pcs`,
            submit: "Update stock",
            fields: `
        <div class="two">
          <label>Change by<input name="delta" type="number" required step="1" value="10" aria-describedby="stock-preview"><span class="hint">Use a negative number to remove stock.</span></label>
          <label>Reason<input name="reason" required maxlength="120" value="Restock" list="stock-reasons"></label>
        </div>
        <datalist id="stock-reasons"><option value="Restock"><option value="Damaged"><option value="Inventory count"><option value="Returned"></datalist>
        <p class="preview-out" id="stock-preview" role="status"></p>`,
            onOpen(form) {
                const out = form.querySelector("#stock-preview");
                const update = () => {
                    const next = product.stock + Math.trunc(Number(form.elements.delta.value || 0));
                    out.textContent = next < 0 ? "Stock can’t go below 0." : `New stock: ${num(next)} pcs`;
                    out.classList.toggle("bad", next < 0);
                    form.querySelector("[type=submit]").disabled = next < 0;
                };
                form.elements.delta.addEventListener("input", update);
                update();
            },
            async onSubmit(fd) {
                const quantity = Math.trunc(Number(fd.get("delta")));
                await api.post(`/products/${product.id}/stock`, { quantity, reason: String(fd.get("reason")).trim() }, { auth: true });
                await loadAll();
                showToast("Stock updated");
            },
        });
    }

    async function removeProducts(ids) {
        const many = ids.length > 1;
        const ok = await confirmBox({
            title: many ? `Remove ${ids.length} products?` : "Remove this product?",
            message: "They will disappear from the store. Past orders keep them, so your sales history stays correct.".replace("They", many ? "They" : "It").replace("keep them", many ? "keep them" : "keeps it"),
            ok: "Remove", danger: true,
        });
        if (!ok) return;
        const results = await Promise.allSettled(ids.map((id) => api.del(`/products/${id}`, { auth: true })));
        const failed = results.filter((r) => r.status === "rejected");
        ids.forEach((id) => state.selected.delete(id));
        await loadAll();
        if (failed.length) showToast(`${failed.length} could not be removed: ${failed[0].reason.message}`, "error");
        else showToast(many ? "Products removed" : "Product removed");
    }

    // ---- Category dialogs ------------------------------------------------------------------
    function openCategoryForm(category) {
        const editing = Boolean(category);
        const c = category || { name: "", description: "" };
        openForm({
            title: editing ? "Edit category" : "Add category",
            submit: editing ? "Save changes" : "Add category",
            fields: `
        <label>Name<input name="name" required maxlength="100" value="${esc(c.name)}" placeholder="e.g. Skincare"></label>
        <label>Description<textarea name="description" placeholder="Shown to customers on the category page">${esc(c.description)}</textarea></label>`,
            async onSubmit(fd) {
                const dto = { name: String(fd.get("name")).trim(), description: String(fd.get("description")).trim() || null };
                if (editing) await api.put(`/categories/${c.id}`, dto, { auth: true });
                else await api.post("/categories", dto, { auth: true });
                await loadAll();
                showToast(editing ? "Category updated" : "Category added");
            },
        });
    }

    // ---- Order dialog & status changes -----------------------------------------------------
    function openOrder(order) {
        openInfo({
            title: `Order ${shortId(order.id)}`,
            subtitle: `Placed ${formatDate(order.date)}`,
            wide: true,
            body: `
        <div class="kv">
          <div><small>Customer</small><span>${esc(order.customer || "—")}</span></div>
          <div><small>Email</small><span>${esc(order.email || "—")}</span></div>
          <div><small>Ship to</small><span>${esc(order.address || "—")}</span></div>
          <div><small>Status</small><span>${statusSelect(order)}</span></div>
        </div>
        <ul class="order-items">
          ${order.items.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><span class="num">${formatPrice(i.qty * i.price)}</span></li>`).join("")}
          <li class="total"><span>Total</span><span class="num">${formatPrice(order.total)}</span></li>
        </ul>`,
        });
    }

    async function changeOrderStatus(select) {
        const order = state.orders.find((o) => o.id === select.dataset.order);
        if (!order) return;
        const next = select.value;
        const revert = () => { select.value = order.status; };
        if (next === order.status) return;

        if (next === "Cancelled") {
            const units = sum(order.items, (i) => i.qty);
            const ok = await confirmBox({
                title: `Cancel order ${shortId(order.id)}?`,
                message: `${units} item${units === 1 ? "" : "s"} will go back into stock. A cancelled order can’t be reopened.`,
                ok: "Cancel order", danger: true,
            });
            if (!ok) { revert(); return; }
        }
        select.disabled = true;
        try {
            await api.put(`/admin/orders/${order.id}/status`, { status: next }, { auth: true });
            await loadAll();                        // refreshes stock too (cancelling returns items)
            showToast(`Order ${shortId(order.id)} is now ${next}`);
        } catch (error) {
            revert();
            select.disabled = false;
            if (error.status !== 401) showToast(error.message, "error");
        }
        const d = dlg();
        if (d.open && d.querySelector(".order-items")) d.close();    // the dialog's data is stale now
    }

    // ---- Exports ---------------------------------------------------------------------------
    function exportProducts() {
        const { list } = visibleProducts();
        downloadCsv("greenland-products.csv", [
            ["ID", "Name", "Category", "Price", "Units sold", "Revenue", "Stock", "Status"],
            ...list.map((p) => [p.id, p.name, p.category, p.price, p.units, Number(p.revenue.toFixed(2)), p.stock, STOCK_LABEL[p.status]]),
        ]);
    }
    function exportOrders() {
        const { list } = visibleOrders();
        downloadCsv("greenland-orders.csv", [
            ["Order", "Date", "Customer", "Email", "Items", "Total", "Status", "Shipping address"],
            ...list.map((o) => [o.id, formatDate(o.date), o.customer, o.email, sum(o.items, (i) => i.qty), Number(o.total.toFixed(2)), o.status, o.address]),
        ]);
    }

    // ---- Events ----------------------------------------------------------------------------
    const byId = (list, id) => list.find((x) => String(x.id) === String(id));

    document.addEventListener("click", (e) => {
        const pageBtn = e.target.closest("[data-page]");
        if (pageBtn && !pageBtn.disabled) {
            state[pageBtn.dataset.key] = Number(pageBtn.dataset.page);
            render();
            document.getElementById("view").scrollIntoView({ block: "start" });
            return;
        }
        const sortBtn = e.target.closest("[data-sort]");
        if (sortBtn) {
            const key = sortBtn.dataset.sort;
            state.sort = state.sort.key === key ? { key, dir: state.sort.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" };
            state.page = 1;
            render();
            return;
        }
        const stockBtn = e.target.closest("[data-stock]");
        if (stockBtn) { state.stockFilter = stockBtn.dataset.stock; state.page = 1; render(); return; }
        const orderChip = e.target.closest("[data-order-filter]");
        if (orderChip) { state.orderFilter = orderChip.dataset.orderFilter; state.orderPage = 1; render(); return; }

        const el = e.target.closest("[data-act]");
        if (!el) return;
        const id = el.dataset.id;
        switch (el.dataset.act) {
            case "menu": document.getElementById("side").classList.toggle("open"); break;
            case "close": el.closest("dialog").close(); break;
            case "logout": logout(); break;
            case "reload": loadAll(); break;
            case "bell": state.orderFilter = "Pending"; if (location.hash === "#orders") route(); else location.hash = "orders"; break;
            case "go-add": e.preventDefault(); location.hash = "products"; setTimeout(() => openProductForm(null), 0); break;
            case "add-product": openProductForm(null); break;
            case "edit-product": { const p = byId(state.products, id); if (p) openProductForm(p); break; }
            case "stock-product": { const p = byId(state.products, id); if (p) openStockForm(p); break; }
            case "remove-product": removeProducts([Number(id)]); break;
            case "remove-selected": removeProducts([...state.selected]); break;
            case "clear-selection": state.selected.clear(); render(); break;
            case "export-products": exportProducts(); break;
            case "export-orders": exportOrders(); break;
            case "view-order": { const o = byId(state.orders, id); if (o) openOrder(o); break; }
            case "add-category": openCategoryForm(null); break;
            case "edit-category": { const c = byId(state.categories, id); if (c) openCategoryForm(c); break; }
            case "delete-category": {
                const c = byId(state.categories, id);
                if (!c) break;
                confirmBox({ title: `Delete “${c.name}”?`, message: "This category will be removed. It has no products.", ok: "Delete", danger: true })
                    .then((ok) => ok && mutate(() => api.del(`/categories/${c.id}`, { auth: true }), "Category deleted"));
                break;
            }
        }
    });

    document.addEventListener("change", (e) => {
        const t = e.target;
        if (t.matches("[data-sel-all]")) {
            const { list } = visibleProducts();
            list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE).forEach((p) => (t.checked ? state.selected.add(p.id) : state.selected.delete(p.id)));
            render();
        } else if (t.matches("[data-sel]")) {
            const id = Number(t.dataset.sel);
            if (t.checked) state.selected.add(id); else state.selected.delete(id);
            render();
        } else if (t.matches("[data-order]")) {
            changeOrderStatus(t);
        } else if (t.matches("[data-bind='category']")) {
            state.categoryFilter = t.value; state.page = 1; render();
        } else if (t.matches("[data-bind='sort']")) {
            if (t.value) { const [key, dir] = t.value.split(":"); state.sort = { key, dir }; state.page = 1; render(); }
        } else if (t.matches("[data-bind='stats']")) {
            state.showStats = t.checked; render();
        }
    });

    // Image that fails to load -> fall back to the initial letter.
    document.addEventListener("error", (e) => {
        const img = e.target;
        if (img.tagName === "IMG" && img.closest(".thumb")) {
            const holder = img.parentElement;
            const label = holder.closest("tr, li")?.querySelector("b")?.textContent;
            holder.textContent = initial(label || "");
        }
    }, true);

    // Click on a dialog's backdrop closes it.
    document.getElementById("dlg").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

    document.getElementById("search").addEventListener("input", (e) => {
        if (state.view === "dashboard") {         // searching from the dashboard jumps to the product list
            pendingQuery = e.target.value;
            location.hash = "products";
            return;
        }
        state.query = e.target.value;
        state.page = 1;
        state.orderPage = 1;
        render();
    });

    window.addEventListener("hashchange", route);

    // ---- Start -----------------------------------------------------------------------------
    document.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
    const fullName = getUserName();
    document.getElementById("me-name").textContent = fullName || "Admin";
    document.getElementById("me-avatar").textContent = initial(fullName || "A");
    const now = new Date();
    document.getElementById("today-date").textContent =
        `${now.toLocaleDateString("en-US", { weekday: "short" })}, ${now.getDate()} ${now.toLocaleDateString("en-US", { month: "short" })} ${now.getFullYear()}`;

    state.view = VIEW_NAMES.includes(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard";
    updateChrome();
    loadAll();
})();
