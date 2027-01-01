(() => {
  const { clamp } = Nest;
  const ui = Nest.ui;
  const { TABS, ITEMS, ITEM_BY_ID } = Nest._wardrobeShows;
  const stage = Nest._wardrobeStage;
  const $ = (id) => document.getElementById(id);

  const PER_PAGE = 6;
  const ICON_SCALE = 3;
  const bWardrobe = $('bWardrobe');
  const panel = $('wardrobe');
  const stageBox = $('wStageBox');
  const wGrid = $('wGrid');
  const wPrev = $('wPrev');
  const wNext = $('wNext');
  const wTabs = $('wTabs');

  let curTab = 'food';
  const pageByTab = { food: 0, sound: 0, find: 0, note: 0, plant: 0 };
  let activeTipId = null;
  let blockedMsg = '';
  let blockedItemId = null;

  function isOwned(item) {
    if (!item) return false;
    if (item.giftFind) return Nest.curio.isFound(item.id);
    return true;
  }

  function isPlaced(item) {
    if (!item || !item.placeable) return false;
    return Nest.curio.isPlaced(item.id);
  }

  function tabItems(tabId) {
    return ITEMS.filter((it) => it.cat === tabId);
  }

  function itemTip(item) {
    if (!item) return '空的。';
    if (!isOwned(item)) return '还没拆到。';
    if (blockedMsg && blockedItemId === item.id) return blockedMsg;
    return `${item.name}，${item.desc}`;
  }

  function syncTip() {
    if (blockedMsg) {
      ui.setDefaultTip(blockedMsg);
      return;
    }
    const it = activeTipId ? ITEM_BY_ID[activeTipId] : null;
    ui.setDefaultTip(it && isOwned(it) ? itemTip(it) : '');
  }

  function makeIconCanvas(imgName) {
    const im = Nest.img[imgName];
    if (!im) return null;
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    cv.style.width = `${im.width * ICON_SCALE}px`;
    cv.style.height = `${im.height * ICON_SCALE}px`;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(im, 0, 0);
    return cv;
  }

  function renderTabs() {
    if (!wTabs) return;
    wTabs.innerHTML = '';
    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wTab' + (curTab === tab.id ? ' on' : '');
      const img = document.createElement('img');
      img.src = `assets/tab_${tab.id}.png`;
      img.alt = '';
      img.draggable = false;
      btn.append(img);
      ui.bindTip(btn, tab.tip);
      btn.onclick = () => {
        if (curTab === tab.id) return;
        curTab = tab.id;
        activeTipId = null;
        blockedMsg = '';
        blockedItemId = null;
        stage.clearStageItem();
        syncTip();
        renderAll();
        stage.playSpotlightIfIdle();
        stage.draw();
      };
      wTabs.appendChild(btn);
    }
  }

  function onSlotClick(item) {
    if (!item || !isOwned(item)) return;
    blockedMsg = '';
    blockedItemId = null;

    if (!item.placeable) {
      activeTipId = item.id;
      stage.requestStageItem(item.id);
      syncTip();
      renderGrid();
      ui.refreshTip();
      stage.draw();
      return;
    }

    if (!isPlaced(item)) {
      activeTipId = item.id;
      Nest.curio.setPlaced(item.id, true);
      stage.requestStageItem(item.id);
    } else {
      const reason = Nest.curio.blockedReason(item.id);
      if (reason) {
        blockedMsg = reason;
        blockedItemId = item.id;
        stage.kickBlocked();
      } else {
        Nest.curio.setPlaced(item.id, false);
        const res = stage.handleUnplace(item.id);
        if (res.clearTip || (res.isQueuedOther && activeTipId === item.id)) activeTipId = null;
      }
    }
    syncTip();
    renderGrid();
    ui.refreshTip();
    stage.draw();
  }

  function renderGrid() {
    if (!wGrid) return;
    const all = tabItems(curTab);
    const totalPages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    const page = clamp(pageByTab[curTab] || 0, 0, totalPages - 1);
    pageByTab[curTab] = page;
    if (wPrev) wPrev.disabled = page <= 0;
    if (wNext) wNext.disabled = page >= totalPages - 1;
    const wPage = $('wPage');
    if (wPage) wPage.textContent = `${page + 1} / ${totalPages}`;

    const slice = all.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    wGrid.innerHTML = '';
    for (let i = 0; i < PER_PAGE; i++) {
      const item = slice[i] || null;
      const cell = document.createElement('button');
      cell.type = 'button';
      if (item && isOwned(item)) {
        const placed = isPlaced(item);
        cell.className = 'wSlot' + (placed ? ' placed' : '');
        const cv = makeIconCanvas(item.slotIcon);
        if (cv) cell.appendChild(cv);
        cell.onclick = () => onSlotClick(item);
        ui.bindTip(cell, () => itemTip(item));
      } else {
        cell.className = 'wSlot empty';
        ui.bindTip(cell, () => itemTip(item));
      }
      wGrid.appendChild(cell);
    }
  }

  function renderAll() {
    renderTabs();
    renderGrid();
  }

  if (stageBox) stageBox.addEventListener('click', () => stage.onStageClick());
  if (wPrev) {
    wPrev.onclick = () => {
      if ((pageByTab[curTab] || 0) > 0) {
        pageByTab[curTab]--;
        renderGrid();
      }
    };
  }
  if (wNext) {
    wNext.onclick = () => {
      const totalPages = Math.max(1, Math.ceil(tabItems(curTab).length / PER_PAGE));
      if ((pageByTab[curTab] || 0) + 1 < totalPages) {
        pageByTab[curTab]++;
        renderGrid();
      }
    };
  }

  ui.registerGroup(bWardrobe, [panel], (except) => {
    if (except !== panel) {
      activeTipId = null;
      blockedMsg = '';
      blockedItemId = null;
      stage.resetStage();
      Nest.curio.endPanel();
    }
  });

  ui.registerTips({
    wStageBox: '再演一遍。',
  });

  bWardrobe.onclick = () => {
    if (!ui.toggleHome(panel)) return;
    Nest.curio.beginPanel();
    activeTipId = null;
    blockedMsg = '';
    blockedItemId = null;
    stage.resetStage();
    syncTip();
    renderAll();
    stage.syncClock();
    stage.playAct('greet');
    stage.draw();
  };

  Nest.on('curioChanged', () => {
    blockedMsg = '';
    blockedItemId = null;
    if (!panel.hidden) {
      syncTip();
      renderGrid();
      ui.refreshTip();
    }
  });
  Nest.on('curioFound', () => {
    if (!panel.hidden) {
      renderGrid();
      ui.refreshTip();
    }
  });
  Nest.on('roomTheme', () => {
    if (!panel.hidden) {
      syncTip();
      renderGrid();
      ui.refreshTip();
    }
  });
  Nest.on('scarfSwapped', () => { if (!panel.hidden) stage.draw(); });

  Nest.wardrobe = {
    draw: stage.draw,
    playAct: stage.playAct,
    fadeStageItem: stage.fadeStageItem,
    renderGrid: renderAll,
    selectTab(id) {
      if (TABS.some((t) => t.id === id)) {
        curTab = id;
        activeTipId = null;
        blockedMsg = '';
        blockedItemId = null;
        stage.clearStageItem();
        syncTip();
        renderAll();
        stage.draw();
      }
    },
    selectItem(id) {
      const it = ITEM_BY_ID[id];
      if (!it || !isOwned(it)) return;
      curTab = it.cat;
      renderTabs();
      onSlotClick(it);
    },
    currentShow: stage.currentShow,
    stageState: () => stage.stageState(activeTipId),
  };
})();
