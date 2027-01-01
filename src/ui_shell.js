(() => {
  const desk = window.desk;
  const bar = document.getElementById('bar');
  const barTop = document.getElementById('barTop');
  const bFold = document.getElementById('bFold');
  const shellEl = document.getElementById('shell');
  const tip = document.getElementById('tip');
  const note = document.getElementById('note');
  note.onclick = () => {
    if (Nest.updateLetter.onNoteClick()) return;
    note.hidden = true;
  };

  // 工具栏排序
  const orderStore = Nest.store('hollow.barOrder');

  function applySavedBarOrder() {
    if (!barTop) return;
    const saved = orderStore.load();
    if (!Array.isArray(saved) || !saved.length) return;
    const byId = new Map([...barTop.children].map((el) => [el.id, el]));
    for (const id of saved) {
      const el = byId.get(id);
      if (el) { barTop.appendChild(el); byId.delete(id); }
    }
    for (const [id, el] of byId.entries()) {
      if (id === 'bWardrobe') {
        const anchor = document.getElementById('bHealth');
        if (anchor && anchor.parentNode === barTop) { anchor.after(el); continue; }
      }
      if (id === 'bScene') {
        const anchor = document.getElementById('bWardrobe');
        if (anchor && anchor.parentNode === barTop) { anchor.after(el); continue; }
      }
      if (id === 'bEgg') {
        const anchor = document.getElementById('bLog');
        if (anchor && anchor.parentNode === barTop) { barTop.insertBefore(el, anchor); continue; }
      }
      barTop.appendChild(el);
    }
  }

  function saveBarOrder() {
    if (!barTop) return;
    orderStore.save([...barTop.children].map((el) => el.id));
  }

  applySavedBarOrder();

  let barDrag = null;
  let cancelBarDrag = () => {};
  let skipClickUntil = 0;

  // 提示条
  const tipMap = new WeakMap();
  let hoverEl = null;
  let defaultTip = '';

  function refreshTip() {
    if (hoverEl && (hoverEl.disabled || !hoverEl.isConnected || hoverEl.closest('[hidden]'))) {
      hoverEl = null;
    }
    if (hoverEl) {
      const val = tipMap.get(hoverEl);
      const txt = typeof val === 'function' ? val() : val;
      if (txt) {
        tip.textContent = txt;
        tip.hidden = false;
        return;
      }
    }
    if (defaultTip) {
      tip.textContent = defaultTip;
      tip.hidden = false;
      return;
    }
    tip.hidden = true;
  }

  function setDefaultTip(txt) {
    defaultTip = txt || '';
    refreshTip();
  }

  function bindTip(el, val) {
    if (!el) return;
    const first = !tipMap.has(el);
    tipMap.set(el, val);
    if (!first) return;
    el.addEventListener('mouseenter', () => { hoverEl = el; refreshTip(); });
    el.addEventListener('mouseleave', () => { if (hoverEl === el) { hoverEl = null; refreshTip(); } });
    el.addEventListener('focus', () => { hoverEl = el; refreshTip(); });
    el.addEventListener('blur', () => { if (hoverEl === el) { hoverEl = null; refreshTip(); } });
  }

  function registerTips(map) {
    for (const [id, val] of Object.entries(map)) {
      bindTip(document.getElementById(id), val);
    }
  }

  if (barTop && shellEl) {
    const HOLD_MS = 220;
    const DRAG_START_MOVE = 4;
    const HYST = 2;

    const cleanupBarDrag = (save = false) => {
      if (!barDrag) return;
      clearTimeout(barDrag.timer);
      const { btn, ghost, active, pid } = barDrag;
      barDrag = null;
      try { if (barTop.hasPointerCapture(pid)) barTop.releasePointerCapture(pid); } catch {}
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (btn) btn.classList.remove('dragSlot');
      if (!active) return;
      if (save) saveBarOrder();
      skipClickUntil = performance.now() + 80;
    };
    cancelBarDrag = () => cleanupBarDrag(false);

    const activateBarDrag = (st) => {
      if (barDrag !== st || st.active) return;
      clearTimeout(st.timer);
      const items = [...barTop.children];
      if (items.length < 2) return;
      const sr = shellEl.getBoundingClientRect();
      const scale = sr.height / 224 || 1;
      const rects = items.map((el) => el.getBoundingClientRect());
      const curIdx = items.indexOf(st.btn);
      if (curIdx < 0) return;

      st.active = true;
      st.scale = scale;
      st.shellTop = sr.top;
      st.slotTops = rects.map((r) => (r.top - sr.top) / scale);
      st.slotLeft = (rects[0].left - sr.left) / scale;
      st.minTop = st.slotTops[0] - 2;
      st.maxTop = st.slotTops[st.slotTops.length - 1] + 2;
      st.grabOffY = (st.sy - rects[curIdx].top) / scale;
      st.idx = curIdx;

      const ghost = document.createElement('div');
      ghost.className = 'barGhost';
      const srcImg = st.btn.querySelector('img');
      if (srcImg) ghost.appendChild(srcImg.cloneNode(true));
      const gy = Nest.clamp((st.cy - st.shellTop) / scale - st.grabOffY, st.minTop, st.maxTop);
      ghost.style.left = `${Math.round(st.slotLeft)}px`;
      ghost.style.top = `${Math.round(gy)}px`;
      shellEl.appendChild(ghost);
      st.ghost = ghost;
      st.btn.classList.add('dragSlot');
      try { barTop.setPointerCapture(st.pid); } catch {}
    };

    const updateBarDragPos = (st, clientY) => {
      const gy = Nest.clamp((clientY - st.shellTop) / st.scale - st.grabOffY, st.minTop, st.maxTop);
      st.ghost.style.top = `${Math.round(gy)}px`;

      const centerY = gy + 12;
      let target = st.idx;
      while (target > 0 && centerY < st.slotTops[target - 1] + 12 + (st.slotTops[target] - st.slotTops[target - 1]) / 2 - HYST) {
        target--;
      }
      while (target < st.slotTops.length - 1 && centerY > st.slotTops[target] + 12 + (st.slotTops[target + 1] - st.slotTops[target]) / 2 + HYST) {
        target++;
      }
      if (target !== st.idx) {
        const ref = target > st.idx ? barTop.children[target + 1] || null : barTop.children[target];
        barTop.insertBefore(st.btn, ref);
        st.idx = target;
      }
    };

    barTop.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || barDrag) return;
      const btn = ev.target.closest('.barBtn');
      if (!btn || !barTop.contains(btn)) return;
      const st = {
        btn,
        pid: ev.pointerId,
        sx: ev.clientX,
        sy: ev.clientY,
        cx: ev.clientX,
        cy: ev.clientY,
        active: false,
        ghost: null,
        timer: null,
      };
      st.timer = setTimeout(() => activateBarDrag(st), HOLD_MS);
      barDrag = st;
    });

    window.addEventListener('pointermove', (ev) => {
      if (!barDrag || ev.pointerId !== barDrag.pid) return;
      barDrag.cx = ev.clientX;
      barDrag.cy = ev.clientY;
      if (!barDrag.active) {
        if (Math.hypot(ev.clientX - barDrag.sx, ev.clientY - barDrag.sy) >= DRAG_START_MOVE) {
          activateBarDrag(barDrag);
        } else {
          return;
        }
      }
      updateBarDragPos(barDrag, ev.clientY);
    });

    window.addEventListener('pointerup', (ev) => {
      if (!barDrag || ev.pointerId !== barDrag.pid) return;
      cleanupBarDrag(true);
    });
    window.addEventListener('pointercancel', (ev) => {
      if (!barDrag || ev.pointerId !== barDrag.pid) return;
      cleanupBarDrag(false);
    });
    window.addEventListener('blur', () => cleanupBarDrag(false));

    barTop.addEventListener('click', (ev) => {
      if (performance.now() < skipClickUntil) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    }, true);
  }

  window.addEventListener('contextmenu', (ev) => { ev.preventDefault(); });

  // 面板切换
  const groups = [];
  const panels = [];
  const closeHooks = [];

  function syncBarActive() {
    for (const g of groups) {
      if (g.btn) g.btn.classList.toggle('on', g.panels.some((p) => !p.hidden));
    }
  }

  function closePanels(except = null) {
    for (const p of panels) {
      if (p !== except) p.hidden = true;
    }
    for (const hook of closeHooks) hook(except);
    hoverEl = null;
    defaultTip = '';
    tip.hidden = true;
    syncBarActive();
  }

  function showPanel(el) {
    closePanels(el);
    el.hidden = false;
    syncBarActive();
  }

  function toggleHome(homeEl, subEls = []) {
    if (!homeEl.hidden && subEls.every((p) => p.hidden)) {
      closePanels();
      return false;
    }
    showPanel(homeEl);
    return true;
  }

  function registerGroup(btn, panelList, onClose) {
    groups.push({ btn, panels: panelList });
    if (typeof onClose === 'function') closeHooks.push(onClose);
    for (const p of panelList) {
      panels.push(p);
      p.addEventListener('mouseleave', () => {
        if (hoverEl && p.contains(hoverEl)) hoverEl = null;
        refreshTip();
      });
    }
  }

  window.addEventListener('pointerdown', (ev) => {
    const openPanel = panels.find((p) => !p.hidden);
    if (!openPanel || openPanel.contains(ev.target) || bar.contains(ev.target)) return;
    ev.stopPropagation();
    closePanels();
  }, true);

  let noteTimer = null;
  function hideNote() {
    if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
    note.hidden = true;
  }

  const KAOMOJI_RE = /(\([^()\n\u4e00-\u9fff]{2,16}\)[^\s\u4e00-\u9fff，。！？,.!?]*)/g;
  const KAOMOJI_TEST = /^\([^()\n\u4e00-\u9fff]{2,16}\)[^\s\u4e00-\u9fff，。！？,.!?]*$/;

  function showNote(msg, autoHideMs = 4500) {
    if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
    const text = String(msg ?? '');
    const parts = text.split(KAOMOJI_RE);
    note.textContent = '';
    for (const part of parts) {
      if (!part) continue;
      if (KAOMOJI_TEST.test(part)) {
        const span = document.createElement('span');
        span.className = 'nowrap';
        span.textContent = part;
        note.appendChild(span);
      } else {
        note.appendChild(document.createTextNode(part));
      }
    }
    note.hidden = false;
    if (autoHideMs > 0) {
      noteTimer = setTimeout(() => { note.hidden = true; noteTimer = null; }, autoHideMs);
    }
  }

  function setTile(titleEl, subEl, sub, gold = false) {
    titleEl.className = gold ? 'btTitle gold' : 'btTitle';
    subEl.textContent = sub;
    subEl.className = 'btSub';
  }

  function setTag(el, text, cls = '') {
    el.textContent = text;
    el.className = 'bpTag' + (cls ? ` ${cls}` : '');
  }

  function paginate(all, page, perPage, prevBtn, nextBtn) {
    const pages = Math.max(1, Math.ceil(all.length / perPage));
    const cur = Nest.clamp(page, 0, pages - 1);
    const single = pages <= 1;
    prevBtn.hidden = single;
    nextBtn.hidden = single;
    prevBtn.disabled = cur === 0;
    nextBtn.disabled = cur >= pages - 1;
    return { page: cur, pages, slice: all.slice(cur * perPage, (cur + 1) * perPage) };
  }

  // 侧边栏
  const BAR_W = 31;
  let sidebarOpen = false;
  let lastIgnore = false;
  let lastPtrX = BAR_W + 10;

  function updateIgnoreMouse(clientX = lastPtrX) {
    if (!desk || !desk.setIgnoreMouse) return;
    const inVoid = !sidebarOpen && clientX < BAR_W;
    if (inVoid !== lastIgnore) {
      lastIgnore = inVoid;
      desk.setIgnoreMouse(inVoid);
    }
  }

  function applySidebar(open, notifyMain = true, instant = false) {
    sidebarOpen = !!open;
    if (instant) bar.classList.add('instant');
    bar.classList.toggle('open', sidebarOpen);
    if (instant) {
      void bar.offsetWidth;
      bar.classList.remove('instant');
    }
    if (!sidebarOpen) {
      cancelBarDrag();
      closePanels();
    }
    if (notifyMain && desk && desk.setSidebar) desk.setSidebar(sidebarOpen);
    updateIgnoreMouse();
  }

  Nest.onCabinetToggle = (open) => applySidebar(open, true, false);
  bFold.onclick = () => {
    Nest.room.setCabinet(false);
    applySidebar(false, true, false);
    Nest.cabinetShow.onToggle(false);
  };

  // 拖窗口
  function initWindowDrag(cvs, isHandBusy) {
    if (!desk) return;
    let edgePointer = null;
    window.addEventListener('mousemove', (ev) => {
      lastPtrX = ev.clientX;
      if (edgePointer === null && !isHandBusy()) updateIgnoreMouse(ev.clientX);
    });
    window.addEventListener('blur', () => {
      if (!sidebarOpen && desk.setIgnoreMouse) {
        lastIgnore = true;
        desk.setIgnoreMouse(true);
      }
    });
    const startDrag = (el, ev) => {
      edgePointer = ev.pointerId;
      if (desk.setIgnoreMouse) { lastIgnore = false; desk.setIgnoreMouse(false); }
      try { el.setPointerCapture(ev.pointerId); } catch {}
      desk.grab(ev.screenX, ev.screenY);
    };
    const moveDrag = (el, ev) => {
      if (edgePointer === ev.pointerId && el.hasPointerCapture(ev.pointerId)) desk.drag(ev.screenX, ev.screenY);
    };
    const endDrag = (ev) => {
      if (ev.pointerId !== edgePointer) return;
      edgePointer = null;
      desk.release();
    };

    cvs.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || !Nest.onEdge(ev) || edgePointer !== null) return;
      startDrag(cvs, ev);
    });
    cvs.addEventListener('pointermove', (ev) => moveDrag(cvs, ev));
    cvs.addEventListener('lostpointercapture', endDrag);

    bar.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.target.closest('button') || edgePointer !== null) return;
      startDrag(bar, ev);
    });
    bar.addEventListener('pointermove', (ev) => moveDrag(bar, ev));
    bar.addEventListener('lostpointercapture', endDrag);
  }

  registerTips({
    bHealth: '狐狸的状态。',
    bWardrobe: '物品图鉴。',
    bScene: '屋子图鉴。',
    bEgg: '节日彩蛋图鉴。',
    bManage: '设置与更新。',
    bLog: '运行日志。',
    bFold: '收起工具栏，上面的图标长按可以调整顺序。',
  });

  if (desk && desk.getSidebar) {
    desk.getSidebar().then((open) => {
      Nest.room.setCabinet(open, true);
      applySidebar(open, false, true);
    }).catch(() => {});
  }

  Nest.ui = {
    registerGroup,
    showPanel,
    toggleHome,
    closePanels,
    registerTips,
    bindTip,
    refreshTip,
    setDefaultTip,
    showNote,
    hideNote,
    setTile,
    setTag,
    paginate,
    hasOpenPanel: () => panels.some((p) => !p.hidden),
    applySidebar,
    initWindowDrag,
  };
})();
