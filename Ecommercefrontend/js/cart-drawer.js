"use strict";

// Opens your existing cart.html in a side panel, so all cart features keep working.
(function () {
    if (window.top !== window.self) return; // not inside the panel itself

    const COUNT_KEY = "onearth_cart_count";

    function openDrawer() {
        if (document.getElementById("cart-drawer")) return;
        const before = localStorage.getItem(COUNT_KEY);

        const shade = document.createElement("div");
        shade.id = "cart-drawer";
        shade.style.cssText = "position:fixed;inset:0;background:#0006;z-index:1000";

        const panel = document.createElement("div");
        panel.style.cssText = "position:absolute;top:0;bottom:0;right:0;width:min(480px,100%);background:#f4f2ec;display:flex;flex-direction:column";

        const close = document.createElement("button");
        close.type = "button";
        close.textContent = "✕ Close";
        close.style.cssText = "border:0;background:#1f4a3a;color:#fff;padding:14px;cursor:pointer;font:inherit;font-weight:600";

        const frame = document.createElement("iframe");
        frame.src = "cart.html";
        frame.title = "Cart";
        frame.style.cssText = "flex:1;border:0;width:100%";

        frame.addEventListener("load", () => {
            const inside = frame.contentWindow;
            // Checkout, login or a product page: open it in the full window.
            if (!inside.location.pathname.includes("cart")) {
                location.href = inside.location.href;
                return;
            }
            const style = inside.document.createElement("style");
            style.textContent = "header, footer { display:none !important }";
            inside.document.head.append(style);
            const title = [...inside.document.querySelectorAll("h1, h2, h3")]
                .find((h) => h.textContent.trim() === "Delivery details");
            if (title) {
                const card = title.parentElement;
                card.parentElement.style.display = "flex";
                card.parentElement.style.flexDirection = "column";
                card.style.order = "1";
            }
        });

        function closeDrawer() {
            shade.remove();
            // refresh the page only if the cart changed, to update the counter
            if (localStorage.getItem(COUNT_KEY) !== before) location.reload();
        }

        close.onclick = closeDrawer;
        shade.onclick = (e) => { if (e.target === shade) closeDrawer(); };

        panel.append(close, frame);
        shade.append(panel);
        document.body.append(shade);
    }

    document.addEventListener("click", (e) => {
        if (!e.target.closest('header a[href*="cart"]')) return;
        e.preventDefault();
        openDrawer();
    });
})();
