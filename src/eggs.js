(() => {
  const { clamp } = Nest;
  const ui = Nest.ui;
  const $ = (id) => document.getElementById(id);

  const bEgg = $('bEgg');
  const panel = $('egg');
  const eCount = $('eCount');
  const ePreview = $('ePreview');
  const eTitle = $('eTitle');
  const eIcon = $('eIcon');
  const eDate = $('eDate');
  const eDesc = $('eDesc');
  const ePlay = $('ePlay');
  const ePrev = $('ePrev');
  const ePage = $('ePage');
  const eNext = $('eNext');

  const storeApi = Nest.store('hollow.eggs');
  const LOCKED_ICON_SRC = 'assets/ui_egg_locked.png';
  const { T1, sceneCv, makeRunner, stepRunner, renderNewYearScene } = Nest._eggNewYear;

  const EGGS = [
    {
      id: 'newyear',
      title: '跨年',
      date: '12 月 31 日 零点',
      desc: '小猫带了一根二踢脚来。',
      icon: 'assets/ui_egg_newyear.png',
      matchAuto: (d) => (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 0)
        || (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0),
    },
  ];

  const rawSaved = storeApi.load();
  const store = {
    unlocked: (rawSaved && typeof rawSaved.unlocked === 'object' && rawSaved.unlocked) || {},
    autoPlayed: (rawSaved && typeof rawSaved.autoPlayed === 'object' && rawSaved.autoPlayed) || {},
  };
  const saveStore = () => storeApi.save(store);
  const isUnlocked = (id) => !!store.unlocked[id];

  let page = 0;
  let roomShow = null;
  let fadeOut = 0;
  let fadeSnap = null;
  let albumRunner = null;
  let lastAlbumClock = -1;
  let autoCheckAcc = 0;
  const FADE_SEC = 0.25;
  const isPreview = new URLSearchParams(location.search).has('preview');

  function drawLockedPreview(g) {
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#19120d';
    g.fillRect(0, 0, ePreview.width, ePreview.height);
    g.drawImage(Nest.img.ui_egg_q, 19, 24, 15, 21);
  }

  function ensureAlbumRunner(eggId) {
    const curTheme = Nest.room.isHome() ? 'home' : 'xmas';
    if (!albumRunner || albumRunner.id !== eggId || albumRunner.plan.theme !== curTheme) {
      albumRunner = makeRunner(eggId, true, false);
    }
    return albumRunner;
  }

  function renderAlbumDom() {
    const egg = EGGS[page];
    if (!egg) return;
    const got = EGGS.filter((e) => isUnlocked(e.id)).length;
    ui.setTag(eCount, `收藏 ${got}/${EGGS.length}`, 'dim');

    const unlocked = isUnlocked(egg.id);
    eTitle.textContent = unlocked ? egg.title : '还没解锁';
    eTitle.className = 'eTitle' + (unlocked ? '' : ' locked');
    eDate.textContent = egg.date;
    eDesc.textContent = unlocked ? egg.desc : '到日子会自动播放，也可以提前看。';
    eDesc.className = 'eDesc' + (unlocked ? '' : ' locked');
    ePlay.textContent = unlocked ? '再看一遍' : '现在看';
    ePlay.disabled = false;
    ePage.textContent = `第 ${page + 1} 页`;
    ePrev.disabled = page === 0;
    eNext.disabled = page >= EGGS.length - 1;

    if (eIcon) eIcon.src = unlocked ? egg.icon : LOCKED_ICON_SRC;
    if (unlocked) {
      ensureAlbumRunner(egg.id);
    } else {
      albumRunner = null;
      if (ePreview) drawLockedPreview(ePreview.getContext('2d'));
    }
    lastAlbumClock = Nest.clock || 0;
    ui.refreshTip();
  }

  function unlock(id) {
    if (!id || store.unlocked[id]) return;
    store.unlocked[id] = true;
    saveStore();
    if (!panel.hidden) renderAlbumDom();
  }

  function play(id = 'newyear') {
    const egg = EGGS.find((e) => e.id === id);
    if (!egg) return false;
    unlock(egg.id);
    fadeOut = 0;
    fadeSnap = null;
    Nest.hand.cancel();
    Nest.giftShows.cancelAll();
    Nest.gifts.close();
    Nest.updateLetter.yieldForShow();
    if (Nest.stickShow.isActive()) Nest.stickShow.cancel(false);
    if (Nest.shove.isActive()) Nest.shove.cancel(false);
    if (Nest.cabinetShow.isActive()) Nest.cabinetShow.cancel(false);
    if (Nest.catFind.isActive()) Nest.catFind.cancelAll();
    if (Nest.foxPointer.isActive()) Nest.foxPointer.clear();
    Nest.fox.interrupt();
    roomShow = makeRunner(egg.id, false, true);
    return true;
  }

  function finishRoomShow(r) {
    Nest.spendEnergy(1);
    if (r.plan.hasGramo && Nest.gramo.isPlaced()) {
      Nest.gramo.setPlaying(true);
    }
    if (Nest.room.curt !== 'open') Nest.room.setCurtain('open');
    if (Nest.fox.state !== 'held') {
      Nest.fox.interrupt();
      Nest.fox.x = r.plan.endX;
      Nest.fox.y = Nest.fox.floor = r.plan.endY;
      Nest.fox.face = r.plan.endFace;
      Nest.fox.idle(2.0);
    }
  }

  function checkAutoPlay(nowDate = new Date()) {
    if (roomShow || fadeOut > 0 || Nest.hand.holding || Nest.updateLetter.isActive() || Nest.shove.isActive() || Nest.cabinetShow.isActive()) return false;
    for (const egg of EGGS) {
      if (!egg.matchAuto(nowDate)) continue;
      const season = nowDate.getMonth() === 11 ? nowDate.getFullYear() + 1 : nowDate.getFullYear();
      if (store.autoPlayed[egg.id] === season) continue;
      store.autoPlayed[egg.id] = season;
      store.unlocked[egg.id] = true;
      saveStore();
      ui.closePanels();
      play(egg.id);
      return true;
    }
    return false;
  }

  function update(dt) {
    if (roomShow) {
      const done = stepRunner(roomShow, dt);
      if (done) {
        roomShow.t = roomShow.plan.dur - 0.001;
        fadeSnap = roomShow;
        fadeOut = FADE_SEC;
        finishRoomShow(roomShow);
        roomShow = null;
      }
    } else if (fadeOut > 0) {
      fadeOut = Math.max(0, fadeOut - Math.max(0, dt));
      if (fadeOut <= 0) fadeSnap = null;
    }
    if (!isPreview && !roomShow && fadeOut <= 0) {
      autoCheckAcc += dt;
      if (autoCheckAcc >= 5) {
        autoCheckAcc = 0;
        checkAutoPlay();
      }
    }
  }

  function drawRoom(ctx) {
    if (roomShow) {
      if (!renderNewYearScene(roomShow)) return false;
      const alpha = clamp(roomShow.t / FADE_SEC, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(sceneCv, 0, 0);
      ctx.restore();
      return alpha >= 1;
    }
    if (fadeOut > 0 && fadeSnap && renderNewYearScene(fadeSnap)) {
      ctx.save();
      ctx.globalAlpha = clamp(fadeOut / FADE_SEC, 0, 1);
      ctx.drawImage(sceneCv, 0, 0);
      ctx.restore();
    }
    return false;
  }

  // 预览镜头
  function albumCrop(r, dt) {
    let tx, ty;
    if (r.t < T1) {
      tx = 2;
      ty = 4;
    } else if (r.lastKx != null && r.t < r.plan.K_LEAVE) {
      const mx = (r.lastFx + r.lastKx) / 2;
      const my = (r.lastFy + r.lastKy) / 2;
      tx = clamp(mx - 27, 0, 120 - 54);
      ty = clamp(my - 48, 0, 90 - 70);
    } else if (r.lastKx != null) {
      tx = clamp(r.lastKx - 27, 0, 120 - 54);
      ty = clamp(r.lastKy - 48, 0, 90 - 70);
    } else {
      tx = clamp((r.lastFx || 17) - 24, 0, 120 - 54);
      ty = clamp((r.lastFy || 42) - 48, 0, 90 - 70);
    }
    if (!r.camInit) {
      r.camX = tx;
      r.camY = ty;
      r.camInit = true;
    } else if (dt > 0) {
      const a = 1 - Math.exp(-8 * dt);
      r.camX += (tx - r.camX) * a;
      r.camY += (ty - r.camY) * a;
    }
    return { x: Math.round(r.camX), y: Math.round(r.camY), w: 54, h: 70 };
  }

  function drawAlbum() {
    if (panel.hidden || !ePreview) return;
    const egg = EGGS[page];
    if (!egg) return;
    const pg = ePreview.getContext('2d');
    pg.imageSmoothingEnabled = false;
    if (!isUnlocked(egg.id)) {
      drawLockedPreview(pg);
      return;
    }
    ensureAlbumRunner(egg.id);
    const now = Nest.clock || 0;
    const dt = lastAlbumClock < 0 ? 0 : Math.min(0.1, Math.max(0, now - lastAlbumClock));
    lastAlbumClock = now;
    if (dt > 0) stepRunner(albumRunner, dt);
    if (renderNewYearScene(albumRunner)) {
      const c = albumCrop(albumRunner, dt);
      pg.drawImage(sceneCv, c.x, c.y, c.w, c.h, 0, 0, ePreview.width, ePreview.height);
    }
  }

  ui.registerGroup(bEgg, [panel], (except) => {
    if (except !== panel) lastAlbumClock = -1;
  });

  bEgg.onclick = () => {
    if (!ui.toggleHome(panel)) return;
    const noteEl = $('note');
    if (noteEl) noteEl.hidden = true;
    renderAlbumDom();
    drawAlbum();
  };
  ePrev.onclick = () => { if (page > 0) { page--; renderAlbumDom(); drawAlbum(); } };
  eNext.onclick = () => { if (page + 1 < EGGS.length) { page++; renderAlbumDom(); drawAlbum(); } };
  ePlay.onclick = () => {
    const egg = EGGS[page];
    if (!egg) return;
    unlock(egg.id);
    ui.closePanels();
    play(egg.id);
  };

  Nest.on('roomTheme', () => {
    if (albumRunner) albumRunner = null;
    if (!panel.hidden) {
      renderAlbumDom();
      drawAlbum();
    }
  });

  Nest.eggs = {
    list: () => EGGS,
    isUnlocked,
    unlock,
    play,
    stop: () => { roomShow = null; fadeOut = 0; fadeSnap = null; },
    isPlaying: () => !!roomShow,
    isOpaque: () => !!roomShow && roomShow.t >= FADE_SEC,
    isFading: () => fadeOut > 0,
    checkAutoPlay,
    update,
    drawRoom,
    drawAlbum,
    renderAlbumDom,
  };
})();
