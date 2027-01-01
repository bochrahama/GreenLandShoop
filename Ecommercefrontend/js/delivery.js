"use strict";

// Checkout page: replaces the street address with "home or office" delivery.
// The choice is written into the old (hidden) field, so the order code still receives it.
(function () {
    function apply() {
    const input = document.querySelector('[placeholder^="Street, building"]');
    if (!input || input.dataset.delivery) return;
    input.dataset.delivery = "done";

    const label = (input.labels && input.labels[0]) || input;
    label.style.display = "none";
    input.style.display = "none";

    const box = document.createElement("fieldset");
    box.style.cssText = "border:0;padding:0;margin:16px 0;display:flex;gap:12px;flex-wrap:wrap";
    box.innerHTML = `
      <legend style="font-weight:600;margin-bottom:8px">Delivery</legend>
      <label><input type="radio" name="delivery" value="Home delivery" checked> توصيل للمنزل</label>
      <label><input type="radio" name="delivery" value="Office pickup"> توصيل للمكتب</label>`;
    label.before(box);

    function sync() {
        input.value = box.querySelector("input:checked").value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    box.addEventListener("change", sync);
    // also just before sending, in case the form was reset
    if (input.form) input.form.addEventListener("submit", sync, true);
    sync();

    // Remove the "Cash on delivery..." sentence.
    document.querySelectorAll("p, small, div").forEach((el) => {
        if (el.textContent.trim().startsWith("Cash on delivery")) el.remove();
    });
    }

    // The form may be drawn after the page loads, so watch for it.
    new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
    apply();
})();
