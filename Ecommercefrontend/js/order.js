"use strict";

function normalizeOrder(raw) {
    return {
        id: raw.id ?? raw.orderId,
        date: raw.orderDate ?? raw.createdAt ?? raw.date ?? null,
        status: String(raw.status ?? "Pending"),
        total: Number(raw.totalAmount ?? raw.totalPrice ?? raw.total ?? 0),
        customer: raw.customerName ?? "",
        phone: raw.phoneNumber ?? "",
        address: raw.shippingAddress ?? "",
        items: (raw.items ?? raw.orderItems ?? []).map((i) => ({
            name: i.productName ?? i.name ?? "Product",
            quantity: Number(i.quantity ?? 0),
            price: Number(i.unitPriceAtPurchase ?? i.unitPrice ?? i.price ?? 0),
        })),
    };
}

function renderOrder(order) {
    const items = order.items
        .map((i) => `<li><span>${escapeHtml(i.name)} × ${i.quantity}</span><span>${formatPrice(i.price * i.quantity)}</span></li>`)
        .join("");
    const contact = [order.customer, order.phone].filter(Boolean).join(" · ");
    return `
    <article class="order">
      <div class="order-head">
        <div><b>Order #${escapeHtml(order.id)}</b><br><small>${escapeHtml(formatDate(order.date))}</small></div>
        <span class="status">${escapeHtml(order.status)}</span>
      </div>
      <ul>${items}</ul>
      <div class="cart-summary"><span>Total</span><b>${formatPrice(order.total)}</b></div>
      ${contact ? `<small>${escapeHtml(contact)}</small><br>` : ""}
      ${order.address ? `<small>Ship to: ${escapeHtml(order.address)}</small>` : ""}
    </article>`;
}

async function loadOrdersPage() {
    const root = document.getElementById("orders-root");
    if (!root || !requireLogin()) return;
    renderState(root, "loading", "Loading your orders…");
    try {
        const data = await api.get("/order", { auth: true });
        const orders = (Array.isArray(data) ? data : data?.items ?? []).map(normalizeOrder);
        orders.sort((a, b) => new Date(b.date) - new Date(a.date));
        root.innerHTML = orders.length
            ? orders.map(renderOrder).join("")
            : `<p class="state state--empty">You have no orders yet. <a href="index.html"><b>Start shopping</b></a></p>`;
    } catch (error) {
        if (error.status !== 401) renderState(root, "error", error.message);
    }
}

onReady(loadOrdersPage);