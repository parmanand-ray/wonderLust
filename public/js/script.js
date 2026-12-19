// WanderLust — saara chhota client-side JS (koi framework nahi, bas vanilla JS)
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const store = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };

  // ---------- Dark / light theme toggle (localStorage me yaad rehta hai) ----------
  $$("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      store.set("wl-theme", next);
    });
  });

  // ---------- User menu: bahar click ya Esc pe band ----------
  document.addEventListener("click", (e) => {
    $$("details.user-menu[open]").forEach((d) => {
      if (!d.contains(e.target)) d.removeAttribute("open");
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $$("details.user-menu[open]").forEach((d) => d.removeAttribute("open"));
  });

  // ---------- Flash messages: close button + success wale 5 sec baad khud gayab ----------
  function dismiss(el) {
    el.classList.add("hide");
    setTimeout(() => el.remove(), 300);
  }
  $$(".flash").forEach((el) => {
    const btn = $(".flash-close", el);
    if (btn) btn.addEventListener("click", () => dismiss(el));
    if (el.hasAttribute("data-autohide")) setTimeout(() => dismiss(el), 5000);
  });

  // ---------- Confirm dialogs (delete se pehle "pakka?" pucho) ----------
  $$("form[data-confirm]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      if (!window.confirm(form.getAttribute("data-confirm"))) e.preventDefault();
    });
  });

  // ---------- Error page ka "Go back" ----------
  $$("[data-back]").forEach((a) => {
    a.addEventListener("click", (e) => {
      if (history.length > 1) {
        e.preventDefault();
        history.back();
      }
    });
  });

  // ---------- Category chips ke left/right scroll buttons ----------
  const chips = $("#chips");
  $$("[data-scroll-chips]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (chips) chips.scrollBy({ left: Number(btn.dataset.scrollChips) * 320, behavior: "smooth" });
    });
  });
  // Active chip ko view me laao (mobile pe "Towers" select kiya ho to woh dikhe)
  const activeChip = chips && $(".chip.active", chips);
  if (activeChip && activeChip.offsetLeft > chips.clientWidth) {
    chips.scrollLeft = activeChip.offsetLeft - 40;
  }

  // ---------- Sort dropdown badalte hi form submit ----------
  $$("[data-submit-on-change]").forEach((el) => {
    el.addEventListener("change", () => el.form && el.form.submit());
  });

  // ---------- "Total after taxes" toggle — preference yaad rehti hai ----------
  const taxToggles = $$("[data-tax-toggle]");
  function applyTax(on) {
    document.body.classList.toggle("show-tax", on);
    taxToggles.forEach((t) => (t.checked = on));
  }
  applyTax(store.get("wl-tax") === "1");
  taxToggles.forEach((t) =>
    t.addEventListener("change", () => {
      store.set("wl-tax", t.checked ? "1" : "0");
      applyTax(t.checked);
    })
  );

  // ---------- Wishlist heart — page reload ke bina (fetch), JS band ho to normal form chalega ----------
  $$("form[data-wishlist]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("button", form);
      btn.disabled = true;
      try {
        const res = await fetch(form.action, {
          method: "POST",
          headers: { Accept: "application/json" },
          credentials: "same-origin",
        });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const data = await res.json();
        if (!data.ok) throw new Error(data.message || "Failed");
        // Isi listing ke saare heart buttons update karo (card + booking card dono)
        $$(`form[data-wishlist][action="${form.getAttribute("action")}"] button`).forEach((b) => {
          b.classList.toggle("saved", data.saved);
          b.setAttribute("aria-pressed", String(data.saved));
          if (b.classList.contains("heart-btn")) {
            b.setAttribute("aria-label", data.saved ? "Remove from wishlist" : "Save to wishlist");
          }
          const icon = $("i.fa-heart", b);
          if (b.classList.contains("heart-inline") && icon) {
            icon.classList.toggle("fa-solid", data.saved);
            icon.classList.toggle("fa-regular", !data.saved);
          }
          const label = $("[data-label]", b);
          if (label) {
            const big = b.classList.contains("btn-block");
            label.textContent = data.saved ? (big ? "Saved to wishlist" : "Saved") : big ? "Save to wishlist" : "Save";
          }
        });
        // Wishlist page pe un-save kiya to card hata do
        if (!data.saved && location.pathname === "/wishlist") {
          const card = form.closest(".card");
          if (card) card.remove();
        }
      } catch (err) {
        form.submit(); // fallback: normal form submit
      } finally {
        btn.disabled = false;
      }
    });
  });

  // ---------- Share button (mobile pe native share, warna link copy) ----------
  $$("[data-share]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const label = $("[data-label]", btn);
      try {
        if (navigator.share) {
          await navigator.share({ title: document.title, url: location.href });
        } else {
          await navigator.clipboard.writeText(location.href);
          if (label) {
            label.textContent = "Link copied!";
            setTimeout(() => (label.textContent = "Share"), 2000);
          }
        }
      } catch (e) {}
    });
  });

  // ---------- Password show/hide ----------
  $$("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = btn.parentElement.querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      btn.innerHTML = show ? '<i class="fa-regular fa-eye-slash"></i>' : '<i class="fa-regular fa-eye"></i>';
    });
  });

  // ---------- Reset form: confirm password match check (browser me hi) ----------
  $$("form[data-reset-form]").forEach((form) => {
    const pw = $("#password", form);
    const cf = $("#confirm", form);
    const check = () => cf.setCustomValidity(cf.value && cf.value !== pw.value ? "Passwords don't match" : "");
    pw.addEventListener("input", check);
    cf.addEventListener("input", check);
  });

  // ---------- Upload se pehle photos ka preview ----------
  $$("[data-file-preview]").forEach((input) => {
    const box = $("[data-preview]");
    input.addEventListener("change", () => {
      if (!box) return;
      box.innerHTML = "";
      Array.from(input.files)
        .slice(0, 5)
        .forEach((file) => {
          const div = document.createElement("div");
          div.className = "thumb";
          const img = document.createElement("img");
          img.alt = file.name;
          img.src = URL.createObjectURL(file);
          div.appendChild(img);
          box.appendChild(div);
        });
    });
  });

  // ---------- Booking card: nights ke hisaab se total (GST ke saath) ----------
  const booking = $(".booking-card");
  if (booking) {
    const price = Number(booking.dataset.price) || 0;
    const tax = Number(booking.dataset.tax) || 0;
    let nights = 2;
    const fmt = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
    const render = () => {
      const sub = price * nights;
      $("[data-nights]", booking).textContent = nights;
      $("[data-nights-label]", booking).textContent = nights + (nights === 1 ? " night" : " nights");
      $("[data-subtotal]", booking).textContent = fmt(sub);
      $("[data-taxes]", booking).textContent = fmt(sub * tax);
      $("[data-total]", booking).textContent = fmt(sub * (1 + tax));
    };
    $$("[data-step]", booking).forEach((b) =>
      b.addEventListener("click", () => {
        nights = Math.min(30, Math.max(1, nights + Number(b.dataset.step)));
        render();
      })
    );
    render();
  }

  // ---------- Gallery lightbox (<dialog>) — keyboard arrows + Esc ----------
  const lb = $("[data-lightbox]");
  if (lb) {
    let urls = [];
    try {
      urls = JSON.parse($("[data-lb-images]", lb).textContent);
    } catch (e) {}
    let idx = 0;
    const img = $("[data-lb-img]", lb);
    const count = $("[data-lb-count]", lb);
    const show = (i) => {
      idx = (i + urls.length) % urls.length;
      img.src = urls[idx];
      img.alt = "Photo " + (idx + 1) + " of " + urls.length;
      count.textContent = idx + 1 + " / " + urls.length;
    };
    $$("[data-gallery] [data-index]").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (!urls.length || typeof lb.showModal !== "function") return;
        show(Number(btn.dataset.index));
        lb.showModal();
      })
    );
    $$("[data-lb-step]", lb).forEach((b) => b.addEventListener("click", () => show(idx + Number(b.dataset.lbStep))));
    $("[data-lb-close]", lb).addEventListener("click", () => lb.close());
    lb.addEventListener("click", (e) => {
      if (e.target === lb || e.target.classList.contains("lightbox-inner")) lb.close();
    });
    lb.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") show(idx + 1);
      if (e.key === "ArrowLeft") show(idx - 1);
    });
  }
})();
