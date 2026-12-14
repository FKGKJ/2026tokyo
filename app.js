(function () {
  "use strict";

  const DATA = window.TRIP_DATA;
  const STORAGE_KEYS = {
    tab: "tokyo2026_active_tab",
    day: "tokyo2026_active_day",
    packing: "tokyo2026_packing_v1",
    merch: "tokyo2026_merch_v1",
    meals: "tokyo2026_meals_v1",
    notes: "tokyo2026_notes_v1",
  };

  let mealOverrides = loadJson(STORAGE_KEYS.meals, {});
  let dayNotes = loadJson(STORAGE_KEYS.notes, {});
  let currentDayFilter = "all";

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota errors
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-visible");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2200);
  }

  // =========================================================================
  // 1. Main Tab Navigation
  // =========================================================================
  const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
  const tabPanels = {
    itinerary: document.getElementById("panel-itinerary"),
    merch: document.getElementById("panel-merch"),
    packing: document.getElementById("panel-packing"),
    info: document.getElementById("panel-info"),
  };

  function setActiveTab(tabName) {
    if (!tabPanels[tabName]) tabName = "itinerary";
    tabBtns.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    Object.entries(tabPanels).forEach(([name, panel]) => {
      const active = name === tabName;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    saveJson(STORAGE_KEYS.tab, tabName);
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  // =========================================================================
  // 2. Daily Itinerary Rendering (All or D1..D7)
  // =========================================================================
  const daysContainer = document.getElementById("days-container");
  const dayBtns = Array.from(document.querySelectorAll(".day-btn"));
  const dayViewHint = document.getElementById("day-view-hint");

  function renderDayCard(day) {
    const card = el("article", "day-card");
    card.id = `day-${day.day}`;

    // Header
    const header = el("div", "day-card-header");
    const titleGroup = el("div", "day-title-group");
    const chipRow = el("div", "day-chip-row");
    chipRow.appendChild(el("span", "day-code", day.code));
    chipRow.appendChild(el("span", "day-date-text", day.date));
    (day.tags || []).forEach((t) => chipRow.appendChild(el("span", "day-tag", t)));

    titleGroup.appendChild(chipRow);
    titleGroup.appendChild(el("h2", "day-theme", day.theme));
    header.appendChild(titleGroup);

    const wTone =
      day.weather.tone === "rain"
        ? " is-rain"
        : day.weather.tone === "warm"
        ? " is-warm"
        : "";
    const weatherText =
      day.weather.rain && day.weather.rain !== "—"
        ? `🌤️ ${day.weather.summary} ｜ ${day.weather.temp} ｜ 降雨 ${day.weather.rain}`
        : `✈️ ${day.weather.summary} ｜ ${day.weather.temp}`;
    header.appendChild(el("div", `weather-pill${wTone}`, weatherText));
    card.appendChild(header);

    // Block 1: Outfit (Innermost -> Outermost)
    const outfitBlock = el("section", "day-block day-block-outfit");
    outfitBlock.appendChild(el("h3", "block-title", "👕 當日穿衣順序（第 1 層貼身 ➔ 最外層）"));
    const chain = el("div", "outfit-chain");
    day.outfit.layers.forEach((layer, idx) => {
      let pillClass = "layer-pill";
      if (idx === 0) pillClass += " is-inner";
      if (idx === day.outfit.layers.length - 1) pillClass += " is-outer";
      chain.appendChild(el("span", pillClass, layer));
      if (idx < day.outfit.layers.length - 1) {
        chain.appendChild(el("span", "layer-arrow", "➔"));
      }
    });
    outfitBlock.appendChild(chain);
    if (day.outfit.note) {
      outfitBlock.appendChild(el("p", "outfit-note", `📌 ${day.outfit.note}`));
    }
    card.appendChild(outfitBlock);

    // Block 2: Schedule Timeline
    const schedBlock = el("section", "day-block");
    schedBlock.appendChild(el("h3", "block-title", "🗓️ 當日行程時間軸"));
    const timeline = el("div", "timeline");
    day.schedule.forEach((item) => {
      const cls =
        item.type === "alert"
          ? "timeline-item is-alert"
          : item.type === "highlight"
          ? "timeline-item is-highlight"
          : "timeline-item";
      const row = el("div", cls);
      row.appendChild(el("span", "tl-time", item.time));
      const body = el("div", "tl-body");
      body.appendChild(el("div", "tl-title", item.title));
      if (item.detail) {
        body.appendChild(el("div", "tl-detail", item.detail));
      }
      if (item.links && item.links.length) {
        const linkWrap = el("div", "tl-links");
        item.links.forEach((lnk) => {
          const a = el("a", "action-btn is-primary tl-link-btn", lnk.label);
          a.href = lnk.href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          linkWrap.appendChild(a);
        });
        body.appendChild(linkWrap);
      }
      row.appendChild(body);
      timeline.appendChild(row);
    });
    schedBlock.appendChild(timeline);
    card.appendChild(schedBlock);

    // Block 3: Meals (with mobile-friendly inline edit)
    const mealsBlock = el("section", "day-block day-block-meals");
    mealsBlock.appendChild(el("h3", "block-title", "🍽️ 當日餐廳＆美食"));
    const mealsGrid = el("div", "meals-grid");
    day.meals.forEach((m, mealIdx) => {
      const mealKey = `${day.day}_${mealIdx}`;
      const overrideText = mealOverrides[mealKey];
      const hasOverride = typeof overrideText === "string" && overrideText.trim().length > 0;

      const row = el("div", !hasOverride && m.isTbd ? "meal-row is-tbd" : "meal-row");
      const rowMain = el("div", "meal-row-main");

      const leftWrap = el("div", "meal-left");
      leftWrap.appendChild(el("span", "meal-slot", m.slot));
      const content = el("div", "meal-content");
      if (hasOverride) {
        content.appendChild(el("span", "edited-badge", "自訂"));
        content.appendChild(document.createTextNode(overrideText));
      } else if (m.isTbd) {
        content.appendChild(el("span", "tbd-badge", "待定"));
        content.appendChild(
          document.createTextNode(m.text.replace(/^待定（?/, "（").replace(/^（?地點：/, "地點："))
        );
      } else {
        content.textContent = m.text;
      }
      leftWrap.appendChild(content);
      rowMain.appendChild(leftWrap);

      const editBtn = el("button", "meal-edit-btn", "✏️");
      editBtn.type = "button";
      editBtn.setAttribute("aria-label", "編輯餐廳");
      editBtn.title = "編輯餐廳";
      rowMain.appendChild(editBtn);
      row.appendChild(rowMain);

      let editorEl = null;
      function closeEditor() {
        if (editorEl) {
          editorEl.remove();
          editorEl = null;
        }
      }

      editBtn.addEventListener("click", () => {
        if (editorEl) {
          closeEditor();
          return;
        }

        editorEl = el("div", "meal-editor");
        const input = el("input", "meal-input");
        input.type = "text";
        input.value = hasOverride ? overrideText : m.text;
        input.placeholder = "輸入想吃的餐廳名稱與備註...";
        input.setAttribute("aria-label", `${m.slot}餐廳內容`);

        const actions = el("div", "meal-editor-actions");
        const saveBtn = el("button", "action-btn is-primary", "儲存");
        saveBtn.type = "button";
        const cancelBtn = el("button", "action-btn", "取消");
        cancelBtn.type = "button";

        function handleSave() {
          const val = input.value.trim();
          if (val.length > 0) {
            mealOverrides[mealKey] = val;
            saveJson(STORAGE_KEYS.meals, mealOverrides);
            renderDays(currentDayFilter);
            showToast("已儲存餐廳變更！");
          } else {
            delete mealOverrides[mealKey];
            saveJson(STORAGE_KEYS.meals, mealOverrides);
            renderDays(currentDayFilter);
            showToast("已還原預設內容");
          }
        }

        saveBtn.addEventListener("click", handleSave);
        cancelBtn.addEventListener("click", closeEditor);
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleSave();
          } else if (e.key === "Escape") {
            e.preventDefault();
            closeEditor();
          }
        });

        actions.appendChild(saveBtn);
        actions.appendChild(cancelBtn);

        if (hasOverride) {
          const resetBtn = el("button", "ghost-btn", "還原預設");
          resetBtn.type = "button";
          resetBtn.addEventListener("click", () => {
            delete mealOverrides[mealKey];
            saveJson(STORAGE_KEYS.meals, mealOverrides);
            renderDays(currentDayFilter);
            showToast("已還原預設內容");
          });
          actions.appendChild(resetBtn);
        }

        editorEl.appendChild(input);
        editorEl.appendChild(actions);
        row.appendChild(editorEl);
        input.focus();
      });

      mealsGrid.appendChild(row);
    });
    mealsBlock.appendChild(mealsGrid);
    card.appendChild(mealsBlock);

    // Block 4: Per-day Quick Note
    const noteBlock = el("section", "day-block day-block-note");
    const noteHead = el("div", "note-head");
    noteHead.appendChild(el("h3", "block-title note-title", "📝 當日隨手筆記"));
    const noteEditBtn = el("button", "ghost-btn note-edit-btn", "✏️ 筆記");
    noteEditBtn.type = "button";
    noteHead.appendChild(noteEditBtn);
    noteBlock.appendChild(noteHead);

    const savedNote = typeof dayNotes[day.day] === "string" ? dayNotes[day.day].trim() : "";
    const notePreview = el(
      "p",
      savedNote ? "note-preview" : "note-preview is-empty",
      savedNote || "還沒寫筆記，點右側新增臨時想去的店或備忘"
    );
    noteBlock.appendChild(notePreview);

    let noteEditor = null;
    function closeNoteEditor() {
      if (noteEditor) {
        noteEditor.remove();
        noteEditor = null;
      }
      notePreview.hidden = false;
    }

    noteEditBtn.addEventListener("click", () => {
      if (noteEditor) {
        closeNoteEditor();
        return;
      }
      notePreview.hidden = true;
      noteEditor = el("div", "meal-editor");
      const textarea = el("textarea", "note-input");
      textarea.rows = 2;
      textarea.value = savedNote;
      textarea.placeholder = "例如：想順路買的伴手禮、跟朋友約的時間地點...";
      textarea.setAttribute("aria-label", `${day.code} 當日隨手筆記`);

      const actions = el("div", "meal-editor-actions");
      const saveBtn = el("button", "action-btn is-primary", "儲存");
      saveBtn.type = "button";
      const cancelBtn = el("button", "action-btn", "取消");
      cancelBtn.type = "button";

      saveBtn.addEventListener("click", () => {
        const val = textarea.value.trim();
        if (val.length > 0) {
          dayNotes[day.day] = val;
          saveJson(STORAGE_KEYS.notes, dayNotes);
          renderDays(currentDayFilter);
          showToast("已儲存當日筆記！");
        } else {
          delete dayNotes[day.day];
          saveJson(STORAGE_KEYS.notes, dayNotes);
          renderDays(currentDayFilter);
          showToast("已清除當日筆記");
        }
      });

      cancelBtn.addEventListener("click", closeNoteEditor);
      actions.appendChild(saveBtn);
      actions.appendChild(cancelBtn);

      if (savedNote) {
        const clearBtn = el("button", "ghost-btn", "清除");
        clearBtn.type = "button";
        clearBtn.addEventListener("click", () => {
          delete dayNotes[day.day];
          saveJson(STORAGE_KEYS.notes, dayNotes);
          renderDays(currentDayFilter);
          showToast("已清除當日筆記");
        });
        actions.appendChild(clearBtn);
      }

      noteEditor.appendChild(textarea);
      noteEditor.appendChild(actions);
      noteBlock.appendChild(noteEditor);
      textarea.focus();
    });

    card.appendChild(noteBlock);

    return card;
  }

  function renderDays(selectedDay) {
    const val = String(selectedDay || "all");
    currentDayFilter = val;
    dayBtns.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.day === val);
    });

    daysContainer.innerHTML = "";
    const filtered =
      val === "all"
        ? DATA.days
        : DATA.days.filter((d) => String(d.day) === val);

    filtered.forEach((d) => {
      daysContainer.appendChild(renderDayCard(d));
    });

    if (dayViewHint) {
      dayViewHint.textContent =
        val === "all"
          ? "目前顯示：全部 7 天（同區連續瀏覽）"
          : `目前顯示：${filtered[0].code}｜${filtered[0].date}`;
    }

    saveJson(STORAGE_KEYS.day, val);
  }

  dayBtns.forEach((btn) => {
    btn.addEventListener("click", () => renderDays(btn.dataset.day));
  });

  // =========================================================================
  // 3. Saucy Dog Merch & Budget Calculator
  // =========================================================================
  function getDefaultMerchState() {
    const state = {};
    DATA.merch.forEach((item) => {
      state[item.id] = {
        wanted: Boolean(item.defaultWanted),
        bought: false,
        turns: item.isGacha ? item.defaultTurns || 3 : 1,
      };
    });
    return state;
  }

  let merchState = Object.assign(getDefaultMerchState(), loadJson(STORAGE_KEYS.merch, {}));

  const merchContainer = document.getElementById("merch-list-container");
  const merchPlannedEl = document.getElementById("merch-planned-total");
  const merchBoughtEl = document.getElementById("merch-bought-total");
  const merchCountEl = document.getElementById("merch-bought-count");

  function updateMerchTotals() {
    let planned = 0;
    let bought = 0;
    let wantedCount = 0;
    let boughtCount = 0;

    DATA.merch.forEach((item) => {
      const st = merchState[item.id];
      const qty = item.isGacha ? Math.max(0, Number(st.turns) || 0) : 1;
      const subtotal = item.price * qty;
      if (st.wanted) {
        planned += subtotal;
        wantedCount += 1;
      }
      if (st.bought) {
        bought += subtotal;
        boughtCount += 1;
      }
    });

    merchPlannedEl.textContent = `¥${planned.toLocaleString()}`;
    merchBoughtEl.textContent = `¥${bought.toLocaleString()}`;
    merchCountEl.textContent = `${boughtCount} / ${wantedCount || DATA.merch.length}`;
  }

  function renderMerch() {
    merchContainer.innerHTML = "";
    DATA.merch.forEach((item) => {
      const st = merchState[item.id];
      const qty = item.isGacha ? Math.max(0, Number(st.turns) || 0) : 1;
      const subtotal = item.price * qty;

      const card = el("div", st.bought ? "merch-item-card is-bought" : "merch-item-card");

      const top = el("div", "merch-top");
      const titleWrap = el("div", "merch-title-wrap");
      titleWrap.appendChild(el("div", "merch-name", item.name));
      titleWrap.appendChild(el("div", "merch-meta", item.note));
      top.appendChild(titleWrap);
      top.appendChild(
        el(
          "div",
          "merch-price",
          item.isGacha ? `¥${item.price}/轉（共 ¥${subtotal.toLocaleString()}）` : `¥${item.price.toLocaleString()}`
        )
      );
      card.appendChild(top);

      const controls = el("div", "merch-controls");

      const wantLabel = el("label", "check-pill");
      const wantCb = el("input");
      wantCb.type = "checkbox";
      wantCb.checked = Boolean(st.wanted);
      wantCb.addEventListener("change", () => {
        st.wanted = wantCb.checked;
        saveJson(STORAGE_KEYS.merch, merchState);
        updateMerchTotals();
      });
      wantLabel.appendChild(wantCb);
      wantLabel.appendChild(document.createTextNode("列入預算"));
      controls.appendChild(wantLabel);

      const boughtLabel = el("label", "check-pill");
      const boughtCb = el("input");
      boughtCb.type = "checkbox";
      boughtCb.checked = Boolean(st.bought);
      boughtCb.addEventListener("change", () => {
        st.bought = boughtCb.checked;
        if (st.bought) st.wanted = true;
        saveJson(STORAGE_KEYS.merch, merchState);
        renderMerch();
      });
      boughtLabel.appendChild(boughtCb);
      boughtLabel.appendChild(document.createTextNode("已買到"));
      controls.appendChild(boughtLabel);

      if (item.isGacha) {
        const counter = el("div", "gacha-counter");
        const minus = el("button", "counter-btn", "−");
        minus.type = "button";
        minus.setAttribute("aria-label", "減少扭蛋次數");
        minus.addEventListener("click", () => {
          st.turns = Math.max(0, (Number(st.turns) || 0) - 1);
          saveJson(STORAGE_KEYS.merch, merchState);
          renderMerch();
        });

        const valSpan = el("span", "counter-val", `${qty} 轉`);

        const plus = el("button", "counter-btn", "+");
        plus.type = "button";
        plus.setAttribute("aria-label", "增加扭蛋次數");
        plus.addEventListener("click", () => {
          st.turns = Math.min(30, (Number(st.turns) || 0) + 1);
          saveJson(STORAGE_KEYS.merch, merchState);
          renderMerch();
        });

        counter.appendChild(minus);
        counter.appendChild(valSpan);
        counter.appendChild(plus);
        controls.appendChild(counter);
      }

      card.appendChild(controls);
      merchContainer.appendChild(card);
    });

    updateMerchTotals();
  }

  document.getElementById("reset-merch-btn").addEventListener("click", () => {
    merchState = getDefaultMerchState();
    saveJson(STORAGE_KEYS.merch, merchState);
    renderMerch();
    showToast("已重設 Saucy Dog 物販清單");
  });

  // =========================================================================
  // 4. Interactive Packing Checklist
  // =========================================================================
  let packingState = loadJson(STORAGE_KEYS.packing, {});
  const packingContainer = document.getElementById("packing-container");
  const packingProgressText = document.getElementById("packing-progress-text");
  const packingProgressFill = document.getElementById("packing-progress-fill");

  function updatePackingProgress() {
    let total = 0;
    let done = 0;
    DATA.packing.forEach((cat) => {
      cat.items.forEach((it) => {
        total += 1;
        if (packingState[it.id]) done += 1;
      });
    });
    const pct = total ? Math.round((done / total) * 100) : 0;
    packingProgressText.textContent = `${done} / ${total} (${pct}%)`;
    packingProgressFill.style.width = `${pct}%`;
  }

  function renderPacking() {
    packingContainer.innerHTML = "";
    DATA.packing.forEach((cat) => {
      const catCard = el("section", "packing-cat-card");
      const head = el("div", "packing-cat-head");
      head.appendChild(el("h3", "packing-cat-title", cat.title));
      const catDone = cat.items.filter((i) => packingState[i.id]).length;
      const countBadge = el("span", "packing-cat-count", `${catDone} / ${cat.items.length}`);
      head.appendChild(countBadge);
      catCard.appendChild(head);

      const list = el("div", "packing-items");
      cat.items.forEach((item) => {
        const checked = Boolean(packingState[item.id]);
        const row = el("label", checked ? "packing-row is-checked" : "packing-row");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = checked;
        cb.addEventListener("change", () => {
          packingState[item.id] = cb.checked;
          saveJson(STORAGE_KEYS.packing, packingState);
          row.classList.toggle("is-checked", cb.checked);
          const updatedDone = cat.items.filter((i) => packingState[i.id]).length;
          countBadge.textContent = `${updatedDone} / ${cat.items.length}`;
          updatePackingProgress();
        });

        const textWrap = el("div", "packing-text");
        textWrap.appendChild(el("span", "packing-label", item.label));
        if (item.note) {
          textWrap.appendChild(el("span", "packing-note", item.note));
        }

        row.appendChild(cb);
        row.appendChild(textWrap);
        list.appendChild(row);
      });

      catCard.appendChild(list);
      packingContainer.appendChild(catCard);
    });

    updatePackingProgress();
  }

  document.getElementById("reset-packing-btn").addEventListener("click", () => {
    packingState = {};
    saveJson(STORAGE_KEYS.packing, packingState);
    renderPacking();
    showToast("已重設行李打包清單");
  });

  // =========================================================================
  // 5. Quick Info Cards
  // =========================================================================
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast("已複製飯店地址！"))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("已複製飯店地址！");
    } catch {
      showToast("請手動選取複製地址");
    }
    document.body.removeChild(ta);
  }

  function renderQuickInfo() {
    const container = document.getElementById("info-container");
    container.innerHTML = "";
    DATA.quickInfo.forEach((sec) => {
      const card = el("article", "info-card");
      card.appendChild(el("h3", "", sec.title));
      const ul = el("ul", "info-list");
      sec.items.forEach((line) => {
        ul.appendChild(el("li", "", line));
      });
      card.appendChild(ul);

      if (sec.actions && sec.actions.length) {
        const actions = el("div", "info-actions");
        sec.actions.forEach((act) => {
          if (act.type === "copy") {
            const btn = el("button", "action-btn is-primary", act.label);
            btn.type = "button";
            btn.addEventListener("click", () => copyText(act.value));
            actions.appendChild(btn);
          } else if (act.type === "link") {
            const a = el("a", "action-btn", act.label);
            a.href = act.href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            actions.appendChild(a);
          }
        });
        card.appendChild(actions);
      }
      container.appendChild(card);
    });
  }

  // =========================================================================
  // Init
  // =========================================================================
  renderDays(loadJson(STORAGE_KEYS.day, "all"));
  renderMerch();
  renderPacking();
  renderQuickInfo();
  setActiveTab(loadJson(STORAGE_KEYS.tab, "itinerary"));

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
