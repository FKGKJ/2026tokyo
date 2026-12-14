(function () {
  "use strict";

  const DATA = window.TRIP_DATA;
  const STORAGE_KEYS = {
    tab: "tokyo2026_active_tab",
    day: "tokyo2026_active_day",
    packing: "tokyo2026_packing_v1",
    merch: "tokyo2026_merch_v1",
    otherItems: "tokyo2026_other_items_v1",
    shopCustom: "tokyo2026_shop_custom_v1",
    shopOverrides: "tokyo2026_shop_overrides_v1",
    meals: "tokyo2026_meals_v1",
    notes: "tokyo2026_notes_v1",
    schedules: "tokyo2026_schedules_v1",
  };

  let mealOverrides = loadJson(STORAGE_KEYS.meals, {});
  let dayNotes = loadJson(STORAGE_KEYS.notes, {});
  let scheduleOverrides = loadJson(STORAGE_KEYS.schedules, {});
  if (!scheduleOverrides || typeof scheduleOverrides !== "object" || Array.isArray(scheduleOverrides)) {
    scheduleOverrides = {};
  }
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

    // Block 2: Schedule Timeline (Add, Edit, Move Day, Drag-and-Drop Reorder)
    const schedBlock = el("section", "day-block");
    const schedHead = el("div", "sched-head");
    schedHead.appendChild(el("h3", "block-title sched-title", "🗓️ 當日行程時間軸"));

    const schedActions = el("div", "sched-head-actions");
    const addSchedBtn = el("button", "ghost-btn sched-add-btn", "＋ 新增行程");
    addSchedBtn.type = "button";
    schedActions.appendChild(addSchedBtn);

    if (Array.isArray(scheduleOverrides[day.day])) {
      const resetSchedBtn = el("button", "ghost-btn", "還原預設");
      resetSchedBtn.type = "button";
      resetSchedBtn.addEventListener("click", () => {
        delete scheduleOverrides[day.day];
        saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
        rerenderDaysKeepScroll();
        showToast("已還原當日預設行程");
      });
      schedActions.appendChild(resetSchedBtn);
    }

    schedHead.appendChild(schedActions);
    schedBlock.appendChild(schedHead);

    const addSchedSlot = el("div", "sched-add-slot");
    schedBlock.appendChild(addSchedSlot);
    addSchedBtn.addEventListener("click", () => toggleScheduleAddForm(day, addSchedSlot));

    const timeline = el("div", "timeline");
    getDaySchedule(day).forEach((item, itemIdx) => {
      timeline.appendChild(renderTimelineItem(day, item, itemIdx, timeline));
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

  function cloneScheduleList(list) {
    return (Array.isArray(list) ? list : []).map((it) => {
      const copy = {
        time: it.time || "",
        title: it.title || "",
        detail: it.detail || "",
      };
      if (it.type) copy.type = it.type;
      if (Array.isArray(it.links) && it.links.length) {
        copy.links = it.links.map((l) => Object.assign({}, l));
      }
      return copy;
    });
  }

  function getDaySchedule(dayObj) {
    return Array.isArray(scheduleOverrides[dayObj.day])
      ? scheduleOverrides[dayObj.day]
      : dayObj.schedule;
  }

  function ensureMutableSchedule(dayNum) {
    if (!Array.isArray(scheduleOverrides[dayNum])) {
      const baseDay = DATA.days.find((d) => d.day === dayNum);
      scheduleOverrides[dayNum] = cloneScheduleList(baseDay ? baseDay.schedule : []);
    }
    return scheduleOverrides[dayNum];
  }

  function rerenderDaysKeepScroll() {
    const y = window.scrollY;
    renderDays(currentDayFilter);
    window.scrollTo(0, y);
  }

  function buildTypeSelect(currentType) {
    const sel = el("select", "meal-input");
    [
      { value: "", label: "一般行程" },
      { value: "highlight", label: "💜 重點標記" },
      { value: "alert", label: "🌸 注意提醒" },
    ].forEach((opt) => {
      const o = el("option", "", opt.label);
      o.value = opt.value;
      if ((currentType || "") === opt.value) o.selected = true;
      sel.appendChild(o);
    });
    return sel;
  }

  function toggleScheduleAddForm(day, slot) {
    if (slot.childElementCount > 0) {
      slot.innerHTML = "";
      return;
    }

    const form = el("form", "shop-add-form");
    form.appendChild(el("p", "shop-form-title", `＋ 新增 ${day.code} 行程`));

    const timeInput = el("input", "meal-input");
    timeInput.type = "text";
    timeInput.placeholder = "例如 15:30 或 下午（選填）";

    const titleInput = el("input", "meal-input");
    titleInput.type = "text";
    titleInput.placeholder = "輸入行程名稱...";

    const detailInput = el("textarea", "note-input");
    detailInput.rows = 2;
    detailInput.placeholder = "輸入交通方式、備註或地點（選填）...";

    const typeSelect = buildTypeSelect("");

    const linkInput = el("input", "meal-input");
    linkInput.type = "url";
    linkInput.placeholder = "https://...（選填）";

    form.appendChild(createShopField("時間（選填）", timeInput));
    form.appendChild(createShopField("行程標題（必填）", titleInput));
    form.appendChild(createShopField("詳細備註（選填）", detailInput));
    form.appendChild(createShopField("樣式標記", typeSelect));
    form.appendChild(createShopField("相關連結（選填）", linkInput));

    const actions = el("div", "meal-editor-actions");
    const submitBtn = el("button", "action-btn is-primary", "加入行程");
    submitBtn.type = "submit";
    const cancelBtn = el("button", "action-btn", "取消");
    cancelBtn.type = "button";
    cancelBtn.addEventListener("click", () => {
      slot.innerHTML = "";
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = titleInput.value.trim();
      if (!title) {
        showToast("請輸入行程標題");
        titleInput.focus();
        return;
      }
      const rawLink = linkInput.value.trim();
      const safeLink = sanitizeUrl(rawLink);
      if (rawLink && !safeLink) {
        showToast("連結格式不正確，請輸入 http(s):// 開頭網址");
        linkInput.focus();
        return;
      }

      const newItem = {
        time: timeInput.value.trim() || "彈性",
        title,
        detail: detailInput.value.trim(),
      };
      if (typeSelect.value) newItem.type = typeSelect.value;
      if (safeLink) {
        newItem.links = [{ label: "🔗 相關連結", href: safeLink }];
      }

      ensureMutableSchedule(day.day).push(newItem);
      saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
      rerenderDaysKeepScroll();
      showToast("已新增行程！");
    });

    actions.appendChild(submitBtn);
    actions.appendChild(cancelBtn);
    form.appendChild(actions);
    slot.appendChild(form);
    titleInput.focus();
  }

  function attachDragReorder(dragHandle, row, timeline, dayNum) {
    dragHandle.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();

      const origIdx = Array.from(timeline.children).indexOf(row);
      if (origIdx === -1) return;
      let currentIdx = origIdx;
      let startY = e.clientY;
      const pointerId = e.pointerId;

      try {
        dragHandle.setPointerCapture(pointerId);
      } catch {
        // Ignore if capture is unsupported
      }

      row.classList.add("is-dragging");
      timeline.classList.add("is-reordering");

      function onMove(ev) {
        if (ev.pointerId !== pointerId) return;
        if (ev.cancelable) ev.preventDefault();

        const dy = ev.clientY - startY;
        row.style.transform = `translate3d(0, ${dy}px, 0) scale(1.015)`;

        const dragRect = row.getBoundingClientRect();
        const centerY = dragRect.top + dragRect.height / 2;

        const prev = row.previousElementSibling;
        if (prev) {
          const prevRect = prev.getBoundingClientRect();
          if (centerY < prevRect.top + prevRect.height / 2) {
            const beforeTop = row.getBoundingClientRect().top;
            timeline.insertBefore(row, prev);
            const afterTop = row.getBoundingClientRect().top;
            startY += afterTop - beforeTop;
            currentIdx -= 1;
            row.style.transform = `translate3d(0, ${ev.clientY - startY}px, 0) scale(1.015)`;
          }
        }

        const next = row.nextElementSibling;
        if (next) {
          const nextRect = next.getBoundingClientRect();
          if (centerY > nextRect.top + nextRect.height / 2) {
            const beforeTop = row.getBoundingClientRect().top;
            timeline.insertBefore(next, row);
            const afterTop = row.getBoundingClientRect().top;
            startY += afterTop - beforeTop;
            currentIdx += 1;
            row.style.transform = `translate3d(0, ${ev.clientY - startY}px, 0) scale(1.015)`;
          }
        }

        if (ev.clientY < 60) {
          window.scrollBy(0, -10);
        } else if (ev.clientY > window.innerHeight - 60) {
          window.scrollBy(0, 10);
        }
      }

      function onEnd(ev) {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);

        try {
          if (dragHandle.hasPointerCapture(pointerId)) {
            dragHandle.releasePointerCapture(pointerId);
          }
        } catch {
          // Ignore release errors
        }

        row.style.transform = "";
        row.classList.remove("is-dragging");
        timeline.classList.remove("is-reordering");

        if (currentIdx !== origIdx) {
          const list = ensureMutableSchedule(dayNum);
          const [moved] = list.splice(origIdx, 1);
          if (moved) {
            list.splice(currentIdx, 0, moved);
            saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
            rerenderDaysKeepScroll();
            showToast("已調換行程順序！");
          }
        }
      }

      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
    });
  }

  function renderTimelineItem(day, item, itemIdx, timeline) {
    const cls =
      item.type === "alert"
        ? "timeline-item is-alert"
        : item.type === "highlight"
        ? "timeline-item is-highlight"
        : "timeline-item";
    const row = el("div", cls);

    const tlRow = el("div", "tl-row");
    tlRow.appendChild(el("span", "tl-time", item.time || "彈性"));

    const body = el("div", "tl-body");
    body.appendChild(el("div", "tl-title", item.title));
    if (item.detail) {
      body.appendChild(el("div", "tl-detail", item.detail));
    }
    if (item.links && item.links.length) {
      const linkWrap = el("div", "tl-links");
      item.links.forEach((lnk) => {
        const safeHref = sanitizeUrl(lnk.href);
        if (!safeHref) return;
        const a = el("a", "action-btn is-primary tl-link-btn", lnk.label);
        a.href = safeHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        linkWrap.appendChild(a);
      });
      if (linkWrap.childElementCount > 0) {
        body.appendChild(linkWrap);
      }
    }
    tlRow.appendChild(body);

    const tlActions = el("div", "tl-actions");
    const editBtn = el("button", "tl-icon-btn tl-edit-btn", "✏️");
    editBtn.type = "button";
    editBtn.setAttribute("aria-label", "編輯行程");
    editBtn.title = "編輯或移動行程";

    const dragHandle = el("button", "tl-icon-btn tl-drag-handle", "☰");
    dragHandle.type = "button";
    dragHandle.setAttribute("aria-label", "按住上下拖拉調整順序");
    dragHandle.title = "按住上下拖拉調整順序";

    tlActions.appendChild(editBtn);
    tlActions.appendChild(dragHandle);
    tlRow.appendChild(tlActions);
    row.appendChild(tlRow);

    attachDragReorder(dragHandle, row, timeline, day.day);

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

      editorEl = el("div", "meal-editor shop-editor");

      const timeInput = el("input", "meal-input");
      timeInput.type = "text";
      timeInput.value = item.time || "";
      timeInput.placeholder = "例如 15:30 或 彈性";

      const titleInput = el("input", "meal-input");
      titleInput.type = "text";
      titleInput.value = item.title || "";
      titleInput.placeholder = "輸入行程標題...";

      const detailInput = el("textarea", "note-input");
      detailInput.rows = 2;
      detailInput.value = item.detail || "";
      detailInput.placeholder = "輸入詳細備註（選填）...";

      const typeSelect = buildTypeSelect(item.type || "");

      const daySelect = el("select", "meal-input");
      DATA.days.forEach((d) => {
        const opt = el("option", "", `${d.code} ${d.date}`);
        opt.value = String(d.day);
        if (d.day === day.day) opt.selected = true;
        daySelect.appendChild(opt);
      });

      editorEl.appendChild(createShopField("時間", timeInput));
      editorEl.appendChild(createShopField("行程標題", titleInput));
      editorEl.appendChild(createShopField("詳細備註", detailInput));
      editorEl.appendChild(createShopField("樣式標記", typeSelect));
      editorEl.appendChild(createShopField("所屬天數（可調換到其他天）", daySelect));

      const actions = el("div", "meal-editor-actions");
      const saveBtn = el("button", "action-btn is-primary", "儲存");
      saveBtn.type = "button";
      const cancelBtn = el("button", "action-btn", "取消");
      cancelBtn.type = "button";
      const deleteBtn = el("button", "ghost-btn is-danger", "🗑️ 刪除");
      deleteBtn.type = "button";

      saveBtn.addEventListener("click", () => {
        const nextTitle = titleInput.value.trim();
        if (!nextTitle) {
          showToast("請輸入行程標題");
          titleInput.focus();
          return;
        }

        const updated = {
          time: timeInput.value.trim() || "彈性",
          title: nextTitle,
          detail: detailInput.value.trim(),
        };
        if (typeSelect.value) updated.type = typeSelect.value;
        if (Array.isArray(item.links) && item.links.length) {
          updated.links = item.links.map((l) => Object.assign({}, l));
        }

        const targetDay = Number(daySelect.value) || day.day;
        const srcList = ensureMutableSchedule(day.day);

        if (targetDay !== day.day) {
          srcList.splice(itemIdx, 1);
          ensureMutableSchedule(targetDay).push(updated);
          saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
          rerenderDaysKeepScroll();
          showToast(`已移動行程至 D${targetDay}！`);
        } else {
          srcList[itemIdx] = updated;
          saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
          rerenderDaysKeepScroll();
          showToast("已儲存行程變更！");
        }
      });

      cancelBtn.addEventListener("click", closeEditor);

      deleteBtn.addEventListener("click", () => {
        const list = ensureMutableSchedule(day.day);
        list.splice(itemIdx, 1);
        saveJson(STORAGE_KEYS.schedules, scheduleOverrides);
        rerenderDaysKeepScroll();
        showToast("已刪除行程");
      });

      actions.appendChild(saveBtn);
      actions.appendChild(cancelBtn);
      actions.appendChild(deleteBtn);
      editorEl.appendChild(actions);
      row.appendChild(editorEl);
      titleInput.focus();
    });

    return row;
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
  // 3. Must-Buy Shopping Sections (物販購買 & 其他物品, independent budgets)
  // =========================================================================
  function sanitizeUrl(raw) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && /^[^\s]+\.[^\s]+/.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return "";
  }

  function parsePriceInput(raw) {
    const num = Number(String(raw ?? "").trim());
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num);
  }

  const rawCustomShop = loadJson(STORAGE_KEYS.shopCustom, {});
  const customShopItems = {
    merch: Array.isArray(rawCustomShop && rawCustomShop.merch) ? rawCustomShop.merch : [],
    other: Array.isArray(rawCustomShop && rawCustomShop.other) ? rawCustomShop.other : [],
  };
  let shopOverrides = loadJson(STORAGE_KEYS.shopOverrides, {});
  if (!shopOverrides || typeof shopOverrides !== "object" || Array.isArray(shopOverrides)) {
    shopOverrides = {};
  }

  const SHOP_SECTIONS = {
    merch: {
      title: "物販購買",
      storageKey: STORAGE_KEYS.merch,
      baseItems: Array.isArray(DATA.merch) ? DATA.merch : [],
      listEl: document.getElementById("merch-list-container"),
      plannedEl: document.getElementById("merch-planned-total"),
      boughtEl: document.getElementById("merch-bought-total"),
      countEl: document.getElementById("merch-bought-count"),
      formSlotEl: document.getElementById("add-merch-form-slot"),
      addBtnEl: document.getElementById("add-merch-btn"),
      resetBtnEl: document.getElementById("reset-merch-btn"),
      resetToast: "已重設物販購買勾選",
      state: {},
    },
    other: {
      title: "其他物品",
      storageKey: STORAGE_KEYS.otherItems,
      baseItems: Array.isArray(DATA.otherItems) ? DATA.otherItems : [],
      listEl: document.getElementById("other-list-container"),
      plannedEl: document.getElementById("other-planned-total"),
      boughtEl: document.getElementById("other-bought-total"),
      countEl: document.getElementById("other-bought-count"),
      formSlotEl: document.getElementById("add-other-form-slot"),
      addBtnEl: document.getElementById("add-other-btn"),
      resetBtnEl: document.getElementById("reset-other-btn"),
      resetToast: "已重設其他物品勾選",
      state: {},
    },
  };

  function getSectionItems(sectionKey) {
    const cfg = SHOP_SECTIONS[sectionKey];
    const builtIns = cfg.baseItems.map((item) => {
      const ov = shopOverrides[item.id];
      const hasOverride = Boolean(ov && typeof ov === "object");
      return Object.assign({}, item, hasOverride ? ov : null, {
        id: item.id,
        isCustom: false,
        hasOverride,
      });
    });
    const customs = customShopItems[sectionKey].map((item) =>
      Object.assign({}, item, {
        isCustom: true,
        hasOverride: false,
      })
    );
    return builtIns.concat(customs);
  }

  function buildDefaultSectionState(sectionKey) {
    const state = {};
    getSectionItems(sectionKey).forEach((item) => {
      state[item.id] = {
        wanted: item.defaultWanted !== undefined ? Boolean(item.defaultWanted) : true,
        bought: false,
        turns: item.isGacha ? item.defaultTurns || 3 : 1,
      };
    });
    return state;
  }

  function ensureShopItemState(sectionKey, item) {
    const cfg = SHOP_SECTIONS[sectionKey];
    if (!cfg.state[item.id]) {
      cfg.state[item.id] = {
        wanted: item.defaultWanted !== undefined ? Boolean(item.defaultWanted) : true,
        bought: false,
        turns: item.isGacha ? item.defaultTurns || 3 : 1,
      };
    }
    return cfg.state[item.id];
  }

  Object.keys(SHOP_SECTIONS).forEach((sectionKey) => {
    const cfg = SHOP_SECTIONS[sectionKey];
    cfg.state = Object.assign(
      buildDefaultSectionState(sectionKey),
      loadJson(cfg.storageKey, {})
    );
  });

  function updateSectionTotals(sectionKey) {
    const cfg = SHOP_SECTIONS[sectionKey];
    const items = getSectionItems(sectionKey);
    let planned = 0;
    let bought = 0;
    let wantedCount = 0;
    let boughtCount = 0;

    items.forEach((item) => {
      const st = ensureShopItemState(sectionKey, item);
      const qty = item.isGacha ? Math.max(0, Number(st.turns) || 0) : 1;
      const price = Math.max(0, Number(item.price) || 0);
      const subtotal = price * qty;
      if (st.wanted) {
        planned += subtotal;
        wantedCount += 1;
      }
      if (st.bought) {
        bought += subtotal;
        boughtCount += 1;
      }
    });

    cfg.plannedEl.textContent = `¥${planned.toLocaleString()}`;
    cfg.boughtEl.textContent = `¥${bought.toLocaleString()}`;
    cfg.countEl.textContent = `${boughtCount} / ${wantedCount || items.length}`;
  }

  function createShopField(labelText, inputEl) {
    const wrap = el("label", "shop-field");
    wrap.appendChild(el("span", "shop-field-label", labelText));
    wrap.appendChild(inputEl);
    return wrap;
  }

  function renderShoppingSection(sectionKey) {
    const cfg = SHOP_SECTIONS[sectionKey];
    const items = getSectionItems(sectionKey);
    cfg.listEl.innerHTML = "";

    items.forEach((item) => {
      const st = ensureShopItemState(sectionKey, item);
      const qty = item.isGacha ? Math.max(0, Number(st.turns) || 0) : 1;
      const price = Math.max(0, Number(item.price) || 0);
      const subtotal = price * qty;

      const card = el("div", st.bought ? "merch-item-card is-bought" : "merch-item-card");

      const top = el("div", "merch-top");
      const titleWrap = el("div", "merch-title-wrap");
      const nameEl = el("div", "merch-name");
      if (item.isCustom || item.hasOverride) {
        nameEl.appendChild(el("span", "edited-badge", "自訂"));
      }
      nameEl.appendChild(document.createTextNode(item.name));
      titleWrap.appendChild(nameEl);

      if (item.note && item.note.trim().length > 0) {
        titleWrap.appendChild(el("div", "merch-meta", item.note));
      }

      const safeHref = sanitizeUrl(item.link);
      if (safeHref) {
        const linkWrap = el("div", "tl-links");
        const a = el("a", "action-btn tl-link-btn", item.linkLabel || "🔗 商品連結");
        a.href = safeHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        linkWrap.appendChild(a);
        titleWrap.appendChild(linkWrap);
      }

      const rightWrap = el("div", "merch-right");
      const priceText = item.isGacha
        ? `¥${price.toLocaleString()}/轉（共 ¥${subtotal.toLocaleString()}）`
        : price > 0
        ? `¥${price.toLocaleString()}`
        : "價格待填";
      rightWrap.appendChild(el("div", "merch-price", priceText));

      const editBtn = el("button", "meal-edit-btn", "✏️");
      editBtn.type = "button";
      editBtn.setAttribute("aria-label", "編輯品項");
      editBtn.title = "編輯名稱、價格、備註或連結";
      rightWrap.appendChild(editBtn);

      top.appendChild(titleWrap);
      top.appendChild(rightWrap);
      card.appendChild(top);

      const controls = el("div", "merch-controls");

      const wantLabel = el("label", "check-pill");
      const wantCb = el("input");
      wantCb.type = "checkbox";
      wantCb.checked = Boolean(st.wanted);
      wantCb.addEventListener("change", () => {
        st.wanted = wantCb.checked;
        saveJson(cfg.storageKey, cfg.state);
        updateSectionTotals(sectionKey);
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
        saveJson(cfg.storageKey, cfg.state);
        renderShoppingSection(sectionKey);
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
          saveJson(cfg.storageKey, cfg.state);
          renderShoppingSection(sectionKey);
        });

        const valSpan = el("span", "counter-val", `${qty} 轉`);

        const plus = el("button", "counter-btn", "+");
        plus.type = "button";
        plus.setAttribute("aria-label", "增加扭蛋次數");
        plus.addEventListener("click", () => {
          st.turns = Math.min(30, (Number(st.turns) || 0) + 1);
          saveJson(cfg.storageKey, cfg.state);
          renderShoppingSection(sectionKey);
        });

        counter.appendChild(minus);
        counter.appendChild(valSpan);
        counter.appendChild(plus);
        controls.appendChild(counter);
      }

      card.appendChild(controls);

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

        editorEl = el("div", "meal-editor shop-editor");

        const nameInput = el("input", "meal-input");
        nameInput.type = "text";
        nameInput.value = item.name || "";
        nameInput.placeholder = "輸入品項名稱...";

        const priceInput = el("input", "meal-input");
        priceInput.type = "number";
        priceInput.min = "0";
        priceInput.inputMode = "numeric";
        priceInput.value = String(price);
        priceInput.placeholder = "例如 4740";

        const noteInput = el("textarea", "note-input");
        noteInput.rows = 2;
        noteInput.value = item.note || "";
        noteInput.placeholder = "輸入備註（例如購買地點、型號、顏色尺寸...）";

        const linkInput = el("input", "meal-input");
        linkInput.type = "url";
        linkInput.value = item.link || "";
        linkInput.placeholder = "https://...（選填）";

        editorEl.appendChild(createShopField("品項名稱", nameInput));
        editorEl.appendChild(createShopField("價格 ¥（不確定可填 0）", priceInput));
        editorEl.appendChild(createShopField("備註", noteInput));
        editorEl.appendChild(createShopField("商品連結（選填）", linkInput));

        const actions = el("div", "meal-editor-actions");
        const saveBtn = el("button", "action-btn is-primary", "儲存");
        saveBtn.type = "button";
        const cancelBtn = el("button", "action-btn", "取消");
        cancelBtn.type = "button";

        saveBtn.addEventListener("click", () => {
          const nextName = nameInput.value.trim();
          if (!nextName) {
            showToast("請輸入品項名稱");
            nameInput.focus();
            return;
          }
          const rawLink = linkInput.value.trim();
          const nextLink = sanitizeUrl(rawLink);
          if (rawLink && !nextLink) {
            showToast("連結格式不正確，請輸入 http(s):// 開頭網址");
            linkInput.focus();
            return;
          }
          const nextPrice = parsePriceInput(priceInput.value);
          const nextNote = noteInput.value.trim();

          if (item.isCustom) {
            const idx = customShopItems[sectionKey].findIndex((c) => c.id === item.id);
            if (idx !== -1) {
              customShopItems[sectionKey][idx] = Object.assign(
                {},
                customShopItems[sectionKey][idx],
                {
                  name: nextName,
                  price: nextPrice,
                  note: nextNote,
                  link: nextLink,
                }
              );
              saveJson(STORAGE_KEYS.shopCustom, customShopItems);
            }
          } else {
            shopOverrides[item.id] = {
              name: nextName,
              price: nextPrice,
              note: nextNote,
              link: nextLink,
            };
            saveJson(STORAGE_KEYS.shopOverrides, shopOverrides);
          }

          renderShoppingSection(sectionKey);
          showToast("已儲存品項變更！");
        });

        cancelBtn.addEventListener("click", closeEditor);
        actions.appendChild(saveBtn);
        actions.appendChild(cancelBtn);

        if (!item.isCustom && item.hasOverride) {
          const resetItemBtn = el("button", "ghost-btn", "還原預設");
          resetItemBtn.type = "button";
          resetItemBtn.addEventListener("click", () => {
            delete shopOverrides[item.id];
            saveJson(STORAGE_KEYS.shopOverrides, shopOverrides);
            renderShoppingSection(sectionKey);
            showToast("已還原預設內容");
          });
          actions.appendChild(resetItemBtn);
        }

        if (item.isCustom) {
          const deleteBtn = el("button", "ghost-btn is-danger", "🗑️ 刪除");
          deleteBtn.type = "button";
          deleteBtn.addEventListener("click", () => {
            customShopItems[sectionKey] = customShopItems[sectionKey].filter(
              (c) => c.id !== item.id
            );
            delete cfg.state[item.id];
            saveJson(STORAGE_KEYS.shopCustom, customShopItems);
            saveJson(cfg.storageKey, cfg.state);
            renderShoppingSection(sectionKey);
            showToast("已刪除自訂品項");
          });
          actions.appendChild(deleteBtn);
        }

        editorEl.appendChild(actions);
        card.appendChild(editorEl);
        nameInput.focus();
      });

      cfg.listEl.appendChild(card);
    });

    updateSectionTotals(sectionKey);
  }

  function toggleAddForm(sectionKey) {
    const cfg = SHOP_SECTIONS[sectionKey];
    const slot = cfg.formSlotEl;
    if (!slot) return;

    if (slot.childElementCount > 0) {
      slot.innerHTML = "";
      return;
    }

    const form = el("form", "shop-add-form");
    form.appendChild(el("p", "shop-form-title", `＋ 新增「${cfg.title}」品項`));

    const nameInput = el("input", "meal-input");
    nameInput.type = "text";
    nameInput.placeholder = "輸入必買物品名稱...";

    const priceInput = el("input", "meal-input");
    priceInput.type = "number";
    priceInput.min = "0";
    priceInput.inputMode = "numeric";
    priceInput.placeholder = "例如 3500，不填則顯示價格待填";

    const noteInput = el("textarea", "note-input");
    noteInput.rows = 2;
    noteInput.placeholder = "例如 購買地點、型號、顏色尺寸...";

    const linkInput = el("input", "meal-input");
    linkInput.type = "url";
    linkInput.placeholder = "https://...（選填）";

    form.appendChild(createShopField("品項名稱（必填）", nameInput));
    form.appendChild(createShopField("預計價格 ¥（選填）", priceInput));
    form.appendChild(createShopField("備註（選填）", noteInput));
    form.appendChild(createShopField("商品連結（選填）", linkInput));

    const actions = el("div", "meal-editor-actions");
    const submitBtn = el("button", "action-btn is-primary", "加入清單");
    submitBtn.type = "submit";
    const cancelBtn = el("button", "action-btn", "取消");
    cancelBtn.type = "button";
    cancelBtn.addEventListener("click", () => {
      slot.innerHTML = "";
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!name) {
        showToast("請輸入品項名稱");
        nameInput.focus();
        return;
      }
      const rawLink = linkInput.value.trim();
      const safeLink = sanitizeUrl(rawLink);
      if (rawLink && !safeLink) {
        showToast("連結格式不正確，請輸入 http(s):// 開頭網址");
        linkInput.focus();
        return;
      }

      const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newItem = {
        id,
        name,
        price: parsePriceInput(priceInput.value),
        note: noteInput.value.trim(),
        link: safeLink,
        defaultWanted: true,
      };

      customShopItems[sectionKey].push(newItem);
      cfg.state[id] = { wanted: true, bought: false, turns: 1 };
      saveJson(STORAGE_KEYS.shopCustom, customShopItems);
      saveJson(cfg.storageKey, cfg.state);

      slot.innerHTML = "";
      renderShoppingSection(sectionKey);
      showToast("已新增必買物品！");
    });

    actions.appendChild(submitBtn);
    actions.appendChild(cancelBtn);
    form.appendChild(actions);

    slot.appendChild(form);
    nameInput.focus();
  }

  Object.keys(SHOP_SECTIONS).forEach((sectionKey) => {
    const cfg = SHOP_SECTIONS[sectionKey];
    if (cfg.addBtnEl) {
      cfg.addBtnEl.addEventListener("click", () => toggleAddForm(sectionKey));
    }
    if (cfg.resetBtnEl) {
      cfg.resetBtnEl.addEventListener("click", () => {
        cfg.state = buildDefaultSectionState(sectionKey);
        saveJson(cfg.storageKey, cfg.state);
        renderShoppingSection(sectionKey);
        showToast(cfg.resetToast);
      });
    }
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
  renderShoppingSection("merch");
  renderShoppingSection("other");
  renderPacking();
  renderQuickInfo();
  setActiveTab(loadJson(STORAGE_KEYS.tab, "itinerary"));

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
