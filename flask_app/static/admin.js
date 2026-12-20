(function () {
  document.querySelectorAll(".delete-product-form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      const name = form.getAttribute("data-product-name") || "this product";
      if (!window.confirm("Delete " + name + "?")) {
        e.preventDefault();
      }
    });
  });

  const searchInput = document.getElementById("inventorySearch");
  const tbaBtn = document.getElementById("toggleTbaFilter");
  const cards = document.querySelectorAll("#inventoryList .inventory-card");

  function applyFilter() {
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const onlyTba = Boolean(tbaBtn && tbaBtn.getAttribute("data-active") === "true");

    cards.forEach(function (card) {
      const name = card.getAttribute("data-name") || "";
      const cat = card.getAttribute("data-category") || "";
      const isTba = card.getAttribute("data-tba") === "1";
      const matchesQuery = !q || name.indexOf(q) !== -1 || cat.indexOf(q) !== -1;
      const matchesTba = !onlyTba || isTba;
      card.style.display = matchesQuery && matchesTba ? "flex" : "none";
    });
  }

  if (searchInput) searchInput.addEventListener("input", applyFilter);
  if (tbaBtn) {
    tbaBtn.addEventListener("click", function () {
      const next = tbaBtn.getAttribute("data-active") !== "true";
      tbaBtn.setAttribute("data-active", next ? "true" : "false");
      tbaBtn.classList.toggle("active-filter", next);
      applyFilter();
    });
  }
})();
