"use strict";

// Needs api.js and auth.js to be loaded before this file.
(function () {
    function el(tag, props, ...children) {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    }

    function addAccountArea() {
        if (document.getElementById("account-area")) return;
        const cart = document.querySelector('header a[href*="cart"]');
        const header = document.querySelector("header");
        if (!cart && !header) return;

        const area = el("span", { id: "account-area" });
        area.style.cssText = "display:inline-flex;gap:12px;align-items:center;margin-inline:12px;color:#fff";
        const linkStyle = "color:#fff;font-weight:600;text-decoration:none";

        if (!isLoggedIn()) {
            const login = el("a", { href: "login.html", textContent: "Login" });
            login.style.cssText = linkStyle;
            area.append(login);
        } else {
            // The API still checks the role; this only shows or hides the button.
            if (getUserRoles().includes("Admin")) {
                const admin = el("a", { href: "admin.html", textContent: "Admin" });
                admin.style.cssText = "background:#d99a1e;color:#1d2b24;padding:4px 12px;border-radius:999px;font-weight:700;text-decoration:none";
                area.append(admin);
            }

            const summary = el("summary", { textContent: getUserName() || "My account" });
            summary.style.cssText = "cursor:pointer;font-weight:600";

            const out = el("button", { type: "button", textContent: "Log out", onclick: () => logout() });
            out.style.cssText = "background:#1f4a3a;color:#fff;border:0;border-radius:6px;padding:8px 14px;cursor:pointer";

            const profile = el("a", { href: "profile.html", textContent: "My profile" });
            profile.style.cssText = "display:block;background:#1f4a3a;color:#fff;border-radius:6px;padding:8px 14px;margin-bottom:8px;text-align:center;text-decoration:none;font-weight:600";

            const panel = el("div", {}, profile, out);
            panel.style.cssText = "position:absolute;inset-inline-end:0;top:calc(100% + 8px);background:#fff;padding:10px;border-radius:8px;box-shadow:0 4px 14px #0003;white-space:nowrap;z-index:100";

            const menu = el("details", {}, summary, panel);
            menu.style.position = "relative";
            area.append(menu);
        }

        if (cart) cart.before(area);
        else header.append(area);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addAccountArea);
    else addAccountArea();
})();

// ---- Favorites (saved in this browser, one list per account) ----
function userEmail() {
    const data = (isLoggedIn() && parseJwt(getToken())) || {};
    return data.email || data["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress"] || "";
}

const favKey = () => "greenland_fav_" + (userEmail() || getUserName());

function getFavorites() {
    try { return JSON.parse(localStorage.getItem(favKey())) || []; } catch { return []; }
}

// Adds a heart to every product card, including cards loaded later.
(function () {
    function paint() {
        if (!isLoggedIn()) return;
        const favs = getFavorites();
        document.querySelectorAll("article.card[data-id]").forEach((card) => {
            let btn = card.querySelector("[data-fav]");
            if (!btn) {
                btn = document.createElement("button");
                btn.type = "button";
                btn.dataset.fav = card.dataset.id;
                btn.setAttribute("aria-label", "Favorite");
                btn.style.cssText = "background:none;border:0;font-size:24px;color:#b4443c;cursor:pointer";
                card.append(btn);
            }
            const heart = favs.includes(Number(card.dataset.id)) ? "\u2665" : "\u2661";
            if (btn.textContent !== heart) btn.textContent = heart;
        });
    }

    document.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-fav]");
        if (!btn) return;
        const id = Number(btn.dataset.fav);
        const favs = getFavorites();
        const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
        localStorage.setItem(favKey(), JSON.stringify(next));
        paint();
    });

    new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });
    paint();
})();
// ---- Mobile header ----
(function () {
    const css = `
      .menu-admin { display:none; }
      @media (max-width:700px) {
        header, header > div { flex-wrap:wrap; }
        #account-area { margin-inline:4px !important; }
        #account-area > a[href="admin.html"] { display:none !important; }
        #account-area .menu-admin { display:block; margin-bottom:8px; color:#1f4a3a; font-weight:700; text-align:center; }
        #account-area summary { font-size:0; list-style:none; width:32px; height:32px; border-radius:50%; background:#fff; display:flex; align-items:center; justify-content:center; }
        #account-area summary::-webkit-details-marker { display:none; }
        #account-area summary::after { content:attr(data-initial); font-size:15px; color:#1f4a3a; }
      }`;
    document.head.append(Object.assign(document.createElement("style"), { textContent: css }));

    function tweak() {
        const summary = document.querySelector("#account-area summary");
        if (!summary || summary.dataset.initial) return;
        summary.dataset.initial = summary.textContent.trim().charAt(0).toUpperCase();
        if (getUserRoles().includes("Admin")) {
            const link = Object.assign(document.createElement("a"), { href: "admin.html", textContent: "Admin", className: "menu-admin" });
            document.querySelector("#account-area details > div").prepend(link);
        }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tweak);
    else tweak();
})();