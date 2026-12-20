(function () {
  async function copyText(text, feedbackEl, okMsg, fallbackMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement("textarea");
        temp.value = text;
        temp.setAttribute("readonly", "");
        temp.style.position = "fixed";
        temp.style.left = "-9999px";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
      }
      if (feedbackEl) feedbackEl.textContent = okMsg;
    } catch (_err) {
      if (feedbackEl) feedbackEl.textContent = fallbackMsg;
    }
  }

  const copyBtn = document.getElementById("copyOrderBtn");
  const refreshBtn = document.getElementById("refreshStatusBtn");
  const messageBox = document.getElementById("orderMessageText");
  const feedback = document.getElementById("copyOrderFeedback");

  if (copyBtn && messageBox) {
    copyBtn.addEventListener("click", function () {
      copyText(
        messageBox.value || "",
        feedback,
        "Order message copied! Paste it into WhatsApp anytime.",
        "Select the message box below and press Ctrl+C to copy."
      );
    });
  }

  const copyMomoBtn = document.getElementById("copyMomoBtn");
  const momoCodeEl = document.getElementById("momoUssdCode");
  const momoFeedback = document.getElementById("copyMomoFeedback");

  if (copyMomoBtn && momoCodeEl) {
    copyMomoBtn.addEventListener("click", function () {
      copyText(
        momoCodeEl.textContent.trim(),
        momoFeedback,
        "MoMo dial code copied! Paste it into your phone dialer and press Call.",
        "Please dial the code shown above on your phone."
      );
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      window.location.reload();
    });
  }

  const pushCard = document.querySelector("[data-poll-status-url]");
  if (pushCard) {
    const pollUrl = pushCard.getAttribute("data-poll-status-url");
    let attempts = 0;
    const maxAttempts = 24;
    if (pollUrl) {
      const timer = window.setInterval(async function () {
        attempts += 1;
        if (attempts > maxAttempts) {
          window.clearInterval(timer);
          return;
        }
        try {
          const resp = await fetch(pollUrl, { headers: { Accept: "application/json" } });
          if (!resp.ok) return;
          const data = await resp.json();
          if (data && data.payment_status === "Paid") {
            window.clearInterval(timer);
            window.location.reload();
          }
        } catch (_err) {
          // ignore transient network errors during background status check
        }
      }, 5000);
    }
  }
})();
