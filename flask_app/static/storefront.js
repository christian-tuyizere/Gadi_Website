(function () {
  const bootstrap = document.getElementById("storefront-config");
  if (!bootstrap) return;

  const csrfToken = bootstrap.getAttribute("data-csrf") || "";
  const addUrl = bootstrap.getAttribute("data-add-url") || "/cart/add";
  const updateUrl = bootstrap.getAttribute("data-update-url") || "/cart/update";
  const cartDataUrl = bootstrap.getAttribute("data-cart-url") || "/cart/data";

  const drawer = document.getElementById("cartDrawer");
  const backdrop = document.getElementById("drawerBackdrop");
  const openCartBtn = document.getElementById("openCartBtn");
  const closeCartBtn = document.getElementById("closeCartBtn");
  const headerCartCount = document.getElementById("headerCartCount");
  const cartItemsContainer = document.getElementById("cartItemsContainer");
  const cartFooter = document.getElementById("cartFooter");
  const smartDeliveryBanner = document.getElementById("smartDeliveryBanner");
  const cartSubtotalDisplay = document.getElementById("cartSubtotalDisplay");
  const deliveryMethodSelect = document.getElementById("delivery_method");
  const neighborhoodField = document.getElementById("neighborhoodField");
  const neighborhoodInput = document.getElementById("neighborhood");

  function formatRWF(num) {
    const val = Number(num || 0);
    if (val <= 0) return "Price TBA";
    return val.toLocaleString("en-US") + " RWF";
  }

  function openDrawer() {
    if (drawer) drawer.classList.add("open");
    if (backdrop) backdrop.classList.add("open");
  }

  function closeDrawer() {
    if (drawer) drawer.classList.remove("open");
    if (backdrop) backdrop.classList.remove("open");
  }

  if (openCartBtn) openCartBtn.addEventListener("click", openDrawer);
  if (closeCartBtn) closeCartBtn.addEventListener("click", closeDrawer);
  if (backdrop) backdrop.addEventListener("click", closeDrawer);

  if (deliveryMethodSelect && neighborhoodField && neighborhoodInput) {
    deliveryMethodSelect.addEventListener("change", function () {
      const isPickup = this.value === "Store Pickup";
      neighborhoodField.style.display = isPickup ? "none" : "flex";
      neighborhoodInput.required = !isPickup;
    });
  }

  function renderCart(cart) {
    if (headerCartCount) headerCartCount.textContent = String(cart.total_items || 0);
    if (!cartItemsContainer || !cartFooter) return;
    cartItemsContainer.innerHTML = "";

    if (!cart.items || cart.items.length === 0) {
      cartFooter.style.display = "none";
      const empty = document.createElement("div");
      empty.className = "drawer-empty";
      empty.textContent = "Your shopping bag is currently empty.";
      cartItemsContainer.appendChild(empty);
      return;
    }

    cartFooter.style.display = "block";
    if (cartSubtotalDisplay) {
      cartSubtotalDisplay.textContent = cart.subtotal_label || formatRWF(cart.subtotal_rwf);
    }
    if (smartDeliveryBanner) {
      smartDeliveryBanner.className =
        "smart-delivery-box " + (cart.has_free_delivery ? "free" : "paid");
      smartDeliveryBanner.textContent = cart.delivery_status_label || "";
    }

    cart.items.forEach(function (item) {
      const card = document.createElement("div");
      card.className = "cart-item";

      const top = document.createElement("div");
      top.className = "cart-item-top";

      const info = document.createElement("div");
      const title = document.createElement("div");
      title.className = "cart-item-name";
      title.textContent = item.name;

      const sub = document.createElement("div");
      sub.className = "cart-item-sub";
      const parts = [item.unit_price_label || formatRWF(item.price_rwf)];
      if (item.size) parts.push("Option: " + item.size);
      if (item.free_delivery) parts.push("Free Delivery");
      sub.textContent = parts.join(" · ");

      info.appendChild(title);
      info.appendChild(sub);

      const lineTotal = document.createElement("div");
      lineTotal.className = "tabular-nums cart-line-total";
      lineTotal.textContent = item.line_total_label || formatRWF(item.line_total);

      top.appendChild(info);
      top.appendChild(lineTotal);

      const bottom = document.createElement("div");
      bottom.className = "cart-item-bottom";

      const stepper = document.createElement("div");
      stepper.className = "qty-stepper";

      const decBtn = document.createElement("button");
      decBtn.type = "button";
      decBtn.className = "qty-btn";
      decBtn.textContent = "-";
      decBtn.setAttribute("aria-label", "Decrease quantity of " + item.name);
      decBtn.addEventListener("click", function () {
        updateCartItem(item.key, "dec");
      });

      const qtyVal = document.createElement("span");
      qtyVal.className = "qty-val tabular-nums";
      qtyVal.textContent = String(item.qty);

      const incBtn = document.createElement("button");
      incBtn.type = "button";
      incBtn.className = "qty-btn";
      incBtn.textContent = "+";
      incBtn.setAttribute("aria-label", "Increase quantity of " + item.name);
      incBtn.addEventListener("click", function () {
        updateCartItem(item.key, "inc");
      });

      stepper.appendChild(decBtn);
      stepper.appendChild(qtyVal);
      stepper.appendChild(incBtn);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-link";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", function () {
        updateCartItem(item.key, "remove");
      });

      bottom.appendChild(stepper);
      bottom.appendChild(removeBtn);

      card.appendChild(top);
      card.appendChild(bottom);
      cartItemsContainer.appendChild(card);
    });
  }

  async function updateCartItem(key, action) {
    const res = await fetch(updateUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify({ key: key, action: action }),
    });
    if (res.ok) {
      renderCart(await res.json());
    }
  }

  document.querySelectorAll(".add-to-cart-form").forEach(function (form) {
    const sizeButtons = form.querySelectorAll(".size-btn");
    const sizeInput = form.querySelector(".selected-size-input");
    const errorBox = form.querySelector(".inline-error");

    sizeButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        sizeButtons.forEach(function (b) {
          b.classList.remove("selected");
        });
        btn.classList.add("selected");
        if (sizeInput) sizeInput.value = btn.getAttribute("data-size") || "";
        if (errorBox) errorBox.style.display = "none";
      });
    });

    async function submitProduct(quickOrder) {
      if (errorBox) errorBox.style.display = "none";

      if (sizeButtons.length > 0 && (!sizeInput || !sizeInput.value)) {
        if (errorBox) {
          errorBox.textContent = "Please choose an option or size before ordering.";
          errorBox.style.display = "block";
        }
        return;
      }

      const idField = form.querySelector("input[name='product_id']");
      const res = await fetch(addUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({
          product_id: idField ? idField.value : "",
          qty: 1,
          size: sizeInput ? sizeInput.value : "",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (errorBox) {
          errorBox.textContent = data.error || "Could not add item.";
          errorBox.style.display = "block";
        }
        return;
      }

      renderCart(data);
      openDrawer();

      if (quickOrder) {
        const paymentSelect = document.getElementById("payment_method");
        if (paymentSelect) paymentSelect.value = "Pay via MTN MoMo (Now)";
        const nameInput = document.getElementById("customer_name");
        if (nameInput) {
          nameInput.scrollIntoView({ behavior: "smooth", block: "center" });
          window.setTimeout(function () {
            nameInput.focus();
          }, 200);
        }
      }
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      submitProduct(false);
    });

    const quickOrderBtn = form.querySelector(".quick-order-btn");
    if (quickOrderBtn) {
      quickOrderBtn.addEventListener("click", function () {
        submitProduct(true);
      });
    }
  });

  fetch(cartDataUrl, { headers: { Accept: "application/json" } })
    .then(function (res) {
      return res.ok ? res.json() : { items: [], total_items: 0 };
    })
    .then(renderCart)
    .catch(function () {
      // ignore initial load error
    });
})();
