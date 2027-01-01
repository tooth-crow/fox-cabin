// 笔记本
(() => {
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const HOME = { x: 86, y: 72 };

  const store = Nest.store('hollow.book');
  const item = P.create('book', 8, 6, HOME.x, HOME.y, { open: false, heart: false, heartStage: 0, tearShake: false });

  const save = () => store.save({
    x: Math.round(item.x),
    y: Math.round(item.y),
    open: item.open,
    stumpSaved: item.stumpSaved || null,
  });

  const saved = store.load();
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.y)) {
    item.x = +saved.x;
    item.y = +saved.y;
    item.open = !!saved.open;
    if (saved.stumpSaved && Number.isFinite(+saved.stumpSaved.x)) item.stumpSaved = saved.stumpSaved;
    P.clampSaved(item);
  }

  const isPlaced = () => Nest.curio.isVisualPlaced('book');
  const onFloor = () => isPlaced() && item.state === 'rest' && item.bottom() >= B.floorMin - 2;
  const ready = () => onFloor();

  function openBook(showHeart = false) {
    if (!isPlaced()) return;
    if (item.open && item.heart === !!showHeart) return;
    item.open = true;
    item.heart = !!showHeart;
    item.hop = 0.12;
    save();
  }

  function closeBook() {
    if (!isPlaced() || !item.open) return;
    item.open = false;
    item.heart = false;
    item.hop = 0.11;
    save();
  }

  const handle = P.handle(item, {
    canHit: () => isPlaced(),
    onPickUp() { Nest.emit('bookTaken', item); },
    onThrow(vx, vy) { item.floorY = P.drop(item, vx, vy); },
    onPoke() {
      item.open = !item.open;
      item.heart = false;
      item.hop = 0.12;
      save();
      Nest.emit('bookToggled', item);
    },
  });

  Nest.on('curioVisual', (id, on, opts) => {
    if (id !== 'book') return;
    if (!on) {
      if (Nest.hand.holding === handle) Nest.hand.holding = null;
      const key = item.open ? (item.heart ? 'book_heart_6' : 'book_open') : 'book_closed';
      if (!(opts && opts.instant) && P.cabAlpha(item) > 0.01) Nest.placeFx.spawnVanish(key, item.x, item.y, item.w, item.h, P.onWinSill(item));
      item.state = 'rest';
      item.dropAnim = null;
      P.still(item);
      Nest.emit('bookTaken', item);
      return;
    }
    item.state = 'rest';
    item.open = false;
    item.heart = false;
    P.still(item);
    if (P.inCabinet(item) && (!Nest.room.cabinet || P.cabinetOccupant(item))) {
      item.x = HOME.x;
      item.y = HOME.y;
    }
    P.clampSaved(item);
    if (!(opts && opts.instant)) Nest.placeFx.startDrop(item);
    save();
  });

  function update(dt) {
    if (!isPlaced()) return;
    Nest.placeFx.updateDrop(item, dt);
    P.stepBody(item, dt, {
      grav: 185,
      airDrag: 0.90,
      wallBounce: 0.15,
      floorBounce: 0,
      rugBounce: 0,
      maxBounces: 0,
      hop: 0.09,
      sink: 0.35,
      rugSink: 0.70,
      dust: 2,
      onSettle() {
        if (onFloor()) Nest.emit('bookPlaced', item);
        save();
      },
    });
  }

  function drawables() {
    if (!isPlaced()) return [];
    const alpha = P.cabAlpha(item);
    if (alpha <= 0.01) return [];
    const insideCab = P.inCabinet(item);
    const dr = Nest.placeFx.dropOffset(item);
    return [
      P.shadowDrawable(item, item.open ? 8 : 7, onFloor(), alpha * dr.alpha),
      {
        y: P.layerY(item),
        behindCurtain: P.onWinSill(item),
        draw(ctx) {
          const hs = item.heartStage | 0;
          const key = item.open
            ? (hs >= 1 && hs <= 6 ? `book_heart_${hs}` : (item.heart ? 'book_heart_6' : 'book_open'))
            : 'book_closed';
          const im = Nest.img[key];
          const dx = item.open ? -0.5 : 0;
          const dy = (item.hop > 0.04 ? -1 : 0) + (item.tearShake ? -1 : 0) + Nest.cabinetShow.itemDy(item);
          let rx = Math.round(item.x + item.ox + dx);
          if (insideCab && item.open) rx = Math.min(B.cabSlot.xMin, rx);
          const ry = Math.round(item.y + item.oy + dy + dr.dy);
          Nest.light.draw(ctx, im, rx, ry, 1, alpha * dr.alpha);
          Nest.placeFx.drawDropFx(ctx, item, Math.round(item.x), Math.round(item.y), im ? im.width : item.w, im ? im.height : item.h);
        },
      },
    ];
  }

  Nest.book = { item, handle, isPlaced, onFloor, ready, openBook, closeBook, save, update, drawables };
})();

// 相机
(() => {
  const { clamp, easeOut } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const HOME = { x: 82, y: 78 };

  const store = Nest.store('hollow.camera');
  const item = P.create('camera', 8, 6, HOME.x, HOME.y);
  let flashT = 0;
  let photo = null;

  const save = () => store.save({
    x: Math.round(item.x),
    y: Math.round(item.y),
    stumpSaved: item.stumpSaved || null,
  });
  const saved = store.load();
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.y)) {
    item.x = +saved.x;
    item.y = +saved.y;
    if (saved.stumpSaved && Number.isFinite(+saved.stumpSaved.x)) item.stumpSaved = saved.stumpSaved;
    P.clampSaved(item);
  }

  const isPlaced = () => Nest.curio.isVisualPlaced('camera');
  const onFloor = () => isPlaced() && item.state === 'rest' && item.bottom() >= B.floorMin - 2;
  const ready = () => onFloor() && flashT <= 0;

  function snap(by = 'user') {
    if (!isPlaced() || item.state !== 'rest' || flashT > 0.08) return false;
    item.hop = 0.12;
    flashT = 0.24;
    photo = { t: 0, dur: 2.00 };
    Nest.emit('cameraSnap', item, by);
    return true;
  }

  const handle = P.handle(item, {
    canHit: () => isPlaced(),
    onPickUp() {
      photo = null;
      flashT = 0;
      Nest.emit('cameraTaken', item);
    },
    onThrow(vx, vy) { item.floorY = P.drop(item, vx, vy); },
    onPoke() { snap('user'); },
  });

  Nest.on('curioVisual', (id, on, opts) => {
    if (id !== 'camera') return;
    if (!on) {
      if (Nest.hand.holding === handle) Nest.hand.holding = null;
      if (!(opts && opts.instant) && P.cabAlpha(item) > 0.01) Nest.placeFx.spawnVanish('camera', item.x, item.y, item.w, item.h, P.onWinSill(item));
      flashT = 0;
      photo = null;
      item.state = 'rest';
      item.dropAnim = null;
      P.still(item);
      Nest.emit('cameraTaken', item);
      return;
    }
    item.state = 'rest';
    P.still(item);
    if (P.inCabinet(item) && (!Nest.room.cabinet || P.cabinetOccupant(item))) {
      item.x = HOME.x;
      item.y = HOME.y;
    }
    P.clampSaved(item);
    if (!(opts && opts.instant)) Nest.placeFx.startDrop(item);
    save();
  });

  function update(dt) {
    if (!isPlaced()) return;
    Nest.placeFx.updateDrop(item, dt);
    if (flashT > 0) flashT = Math.max(0, flashT - dt);
    if (photo) {
      photo.t += dt;
      if (photo.t >= photo.dur) photo = null;
    }
    P.stepBody(item, dt, {
      grav: 405,
      airDrag: 0.12,
      wallBounce: 0.18,
      floorBounce: 0.20,
      rugBounce: 0,
      hitMin: 90,
      vxKeep: 0.18,
      maxBounces: 1,
      hop: 0,
      sink: 1.15,
      rugSink: 1.35,
      dust: 3,
      onSettle() {
        if (onFloor()) Nest.emit('cameraPlaced', item);
        save();
      },
    });
  }

  function drawOverlay(ctx, alphaMul = 1) {
    const x = Math.round(item.x + item.ox);
    const y = Math.round(item.y + item.oy - (item.hop > 0.04 ? 1 : 0));

    if (flashT > 0) {
      const p = flashT / 0.24;
      const flashIm = Nest.img[p > 0.45 ? 'cam_flash_0' : 'cam_flash_1'];
      ctx.globalAlpha = Math.min(1, p * 1.35) * alphaMul;
      ctx.drawImage(flashIm, x, y - 2);
      ctx.globalAlpha = 1;
    }

    if (photo && photo.t >= 0.10) {
      const pt = photo.t - 0.10;
      const pdur = photo.dur - 0.10;
      const slide = easeOut(Math.min(1, pt / 0.36));
      const alpha = easeOut(Math.min(1, (pdur - pt) / 0.42)) * alphaMul;
      const slotY = y + 1;
      const py = clamp(Math.round(slotY - slide * 7.5), 3, 82);
      const px = clamp(x + 2, 4, 112);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 120, slotY);
      ctx.clip();
      Nest.light.draw(ctx, Nest.img.polaroid, px, py, 0.90, alpha);
      ctx.restore();
    }
  }

  function drawables() {
    if (!isPlaced()) return [];
    const alpha = P.cabAlpha(item);
    if (alpha <= 0.01) return [];
    const behind = P.onWinSill(item);
    const dr = Nest.placeFx.dropOffset(item);
    const list = [
      P.shadowDrawable(item, 7, onFloor(), alpha * dr.alpha),
      {
        y: P.layerY(item),
        behindCurtain: behind,
        draw(ctx) {
          const im = Nest.img.camera;
          const rx = Math.round(item.x + item.ox);
          const ry = Math.round(item.y + item.oy - (item.hop > 0.04 ? 1 : 0) + dr.dy + Nest.cabinetShow.itemDy(item));
          Nest.light.draw(ctx, im, rx, ry, 1, alpha * dr.alpha);
          Nest.placeFx.drawDropFx(ctx, item, Math.round(item.x), Math.round(item.y), im ? im.width : item.w, im ? im.height : item.h);
        },
      },
    ];
    if (flashT > 0 || photo) {
      list.push({
        y: P.layerY(item) + 0.1,
        behindCurtain: behind,
        draw(ctx) { drawOverlay(ctx, alpha); },
      });
    }
    return list;
  }

  Nest.camera = { item, handle, isPlaced, onFloor, ready, snap, save, update, drawables };
})();

// 留声机
(() => {
  const { clamp } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const HOME = { x: 95, y: 60 };
  const STUMP_POS = { x: 13, y: 37 };
  const SPOTS = [4, 5, 6, 7, 10, 12, 13, 14];

  const store = Nest.store('hollow.gramo');
  const item = P.create('gramo', 22, 24, HOME.x, HOME.y);
  let playing = false;
  let playT = 0;
  let noteT = 0;
  let lean = 0;
  let shoveY = 0;
  let frames = null;

  function isOnStumpPos(x = item.x, y = item.y) {
    return Math.abs((y + item.h) - B.stumpTop.top) <= 1.5 && x >= 6 && x <= 26;
  }

  function isOnStump() {
    return !Nest.room.isHome() && isPlaced() && item.state === 'rest' && isOnStumpPos();
  }

  function clampFloor() {
    if (!Nest.room.isHome() && item.stumpSaved && Number.isFinite(+item.stumpSaved.x)) {
      item.x = STUMP_POS.x;
      item.y = STUMP_POS.y;
      item.stumpSaved = null;
      return;
    }
    if (!Nest.room.isHome() && isOnStumpPos()) {
      item.x = STUMP_POS.x;
      item.y = STUMP_POS.y;
      return;
    }
    if (Nest.room.isHome() && isOnStumpPos()) {
      if (!item.stumpSaved) item.stumpSaved = { ...STUMP_POS };
      item.x = 38;
      item.y = B.floorMax - item.h;
      return;
    }
    const minY = B.floorMin - item.h;
    const maxY = B.floorMax - item.h;
    item.x = clamp(item.x, B.wallL, B.wallR - 19);
    item.y = clamp(item.y, minY, maxY);
    if (item.x < 38) item.y = B.floorMax - item.h;
  }

  const save = () => store.save({
    x: Math.round(item.x),
    y: Math.round(item.y),
    stumpSaved: item.stumpSaved || null,
  });
  const saved = store.load();
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.y)) {
    item.x = +saved.x;
    item.y = +saved.y;
    if (saved.stumpSaved && Number.isFinite(+saved.stumpSaved.x)) item.stumpSaved = saved.stumpSaved;
  }
  clampFloor();

  function ensureFrames() {
    if (frames) return frames;
    const base = Nest.img.gramophone;
    if (!base) return null;
    frames = [];
    for (let s = 0; s < SPOTS.length; s++) {
      const cv = document.createElement('canvas');
      cv.width = base.width;
      cv.height = base.height;
      const g = cv.getContext('2d');
      g.drawImage(base, 0, 0);
      for (const x of SPOTS) {
        g.fillStyle = '#2a2430';
        g.fillRect(x, 14, 1, 1);
      }
      g.fillStyle = '#4a4250';
      g.fillRect(SPOTS[s], 14, 1, 1);
      frames.push(cv);
    }
    return frames;
  }

  let beatFrames = null;
  function ensureBeatFrames() {
    if (beatFrames) return beatFrames;
    const base = ensureFrames();
    if (!base) return null;
    beatFrames = base.map((im) => {
      const cv = document.createElement('canvas');
      cv.width = im.width;
      cv.height = im.height;
      const g = cv.getContext('2d');
      g.drawImage(im, 0, 0, 22, 10, 0, 1, 22, 10);
      g.drawImage(im, 0, 11, 22, 13, 0, 11, 22, 13);
      return cv;
    });
    return beatFrames;
  }

  function frame(step = 0, beat = false) {
    const list = beat ? ensureBeatFrames() : ensureFrames();
    if (!list) return Nest.img.gramophone;
    const idx = ((Math.floor(step) % list.length) + list.length) % list.length;
    return list[idx];
  }

  const isPlaced = () => Nest.curio.isVisualPlaced('gramo');

  function setPlaying(on) {
    playing = !!on && isPlaced();
    if (playing) noteT = 0.2;
  }

  const handle = P.handle(item, {
    canHit: () => isPlaced(),
    onPickUp() {
      item.slide = null;
      item.stumpSaved = null;
      lean = 0;
      shoveY = 0;
      Nest.emit('gramoTaken', item);
    },
    onThrow(vx, vy) {
      item.x += item.ox;
      item.y += item.oy;
      P.still(item);
      item.state = 'fall';
      item.vx = clamp(vx * 0.45, -75, 75);
      item.vy = clamp(vy * 0.40, -85, 85);
      item.dropStartBottom = item.bottom();
      item.floorY = clamp(Math.round(item.bottom()), B.floorMin, B.floorMax);
    },
    onPoke() {
      setPlaying(!playing);
      item.hop = 0.10;
    },
  });

  Nest.on('curioVisual', (id, on, opts) => {
    if (id !== 'gramo') return;
    if (!on) {
      if (Nest.hand.holding === handle) Nest.hand.holding = null;
      if (!(opts && opts.instant)) Nest.placeFx.spawnVanish('gramophone', item.x, item.y, item.w, item.h, false);
      playing = false;
      lean = 0;
      shoveY = 0;
      item.slide = null;
      item.state = 'rest';
      item.dropAnim = null;
      P.still(item);
      Nest.emit('gramoTaken', item);
      return;
    }
    item.state = 'rest';
    item.slide = null;
    P.still(item);
    clampFloor();
    if (!(opts && opts.instant)) Nest.placeFx.startDrop(item);
    save();
  });

  function update(dt) {
    if (!isPlaced()) return;
    Nest.placeFx.updateDrop(item, dt);
    if (item.hop > 0) item.hop = Math.max(0, item.hop - dt);
    if (item.state === 'slide') {
      P.stepTentSlide(item, dt);
      return;
    }
    if (item.state === 'held') {
      const H = Nest.hand;
      if (!H.holding || H.holding.item !== item) {
        item.state = 'fall';
        item.vx = 0;
        item.vy = 6;
        item.dropStartBottom = item.bottom();
        item.floorY = clamp(Math.round(item.bottom()), B.floorMin, B.floorMax);
      } else {
        P.follow(item, H.x, H.y, dt);
      }
    } else if (item.state === 'fall') {
      const before = item.bottom();
      item.vy += 420 * dt;
      item.vx *= Math.max(0, 1 - 0.15 * dt);
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      if (item.x < B.wallL || item.x > B.wallR - 19) {
        item.x = Math.round(clamp(item.x, B.wallL, B.wallR - 19));
        item.vx = -item.vx * 0.15;
      }
      if (item.y < B.ceil && item.vy < 0) {
        item.y = B.ceil;
        item.vy = -item.vy * 0.15;
      }
      const cx = item.x + item.w / 2;
      const inLeftZone = cx >= 10 && cx <= 38;
      if (!Nest.room.isHome() && item.vy > 0 && inLeftZone && before <= B.stumpTop.top + 3.5 && item.bottom() >= B.stumpTop.top) {
        item.x = STUMP_POS.x;
        item.y = STUMP_POS.y;
        item.vx = item.vy = 0;
        item.state = 'rest';
        item.oy = 0.8;
        item.ovy = 0;
        Nest.fx.dust(22, B.stumpTop.top, 3);
        save();
        return;
      }
      if (Nest.room.isHome() && item.vy > 0 && inLeftZone && (item.dropStartBottom ?? before) <= 56 && before <= 54 && item.bottom() >= 50) {
        item.x = 13;
        item.y = 26;
        item.vx = item.vy = 0;
        Nest.fx.dust(23, 50, 2);
        P.startTentSlide(item, 38, B.floorMax, () => {
          save();
          if (Nest.fox.sleeping() && Nest.fox.inHollow() && Nest.shove.isDoorBlocked()) Nest.shove.startAsleep();
        });
        return;
      }
      const overDoor = item.x < 38;
      const targetFloor = overDoor
        ? B.floorMax
        : clamp(item.floorY || B.floorDef, B.floorMin, B.floorMax);
      if (item.vy > 0 && item.bottom() >= targetFloor) {
        item.y = targetFloor - item.h;
        item.vx = item.vy = 0;
        item.state = 'rest';
        item.oy = 0.8;
        item.ovy = 0;
        item.x = Math.round(clamp(item.x, B.wallL, B.wallR - 19));
        Nest.fx.dust(item.x + 10, item.bottom(), 3);
        save();
        if (Nest.fox.sleeping() && Nest.fox.inHollow() && Nest.shove.isDoorBlocked()) Nest.shove.startAsleep();
      }
    } else {
      P.relax(item, dt);
    }

    if (playing && item.state === 'rest') {
      playT += dt;
      noteT -= dt;
      if (noteT <= 0) {
        noteT = 1.25;
        Nest.fx.add({
          x: item.x - 1,
          y: item.y + 3,
          vx: -3.2,
          vy: -5.8,
          sway: 0.10,
          life: 1.9,
          glyph: 'note',
        });
      }
    }
  }

  function drawGramoBody(ctx, im, rx, ry, alpha) {
    if (Math.abs(lean) < 0.5) {
      Nest.light.draw(ctx, im, rx, ry, 1, alpha);
      return;
    }
    const litIm = Nest.light.lit(im, rx + 11, ry + 12, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let row = 0; row < im.height; row++) {
      const dx = row < 15 ? Math.round((lean * (16 - row)) / 12) : 0;
      ctx.drawImage(litIm, 0, row, im.width, 1, rx + dx, ry + row, im.width, 1);
    }
    ctx.restore();
  }

  function drawables() {
    if (!isPlaced()) return [];
    const onStump = isOnStump();
    const gy = onStump
      ? B.stumpTop.top
      : item.state === 'rest'
        ? item.bottom()
        : clamp(Math.max(item.bottom(), item.floorY || B.floorDef), B.floorMin, B.floorMax);
    const lift = Math.max(0, gy - item.bottom());
    const dr = Nest.placeFx.dropOffset(item);
    return [
      {
        y: gy - 0.5,
        behindCurtain: false,
        draw(ctx) {
          P.drawShadow(ctx, item.x + 10, 14, gy, lift, (onStump ? 0.20 : 0.28) * dr.alpha);
        },
      },
      {
        y: P.layerY(item),
        behindCurtain: false,
        draw(ctx) {
          const beat = playing && Math.floor(playT / 0.5) % 2 === 1;
          const im = frame(playing ? Math.floor(playT * 4) : 0, beat);
          const rx = Math.round(item.x + item.ox);
          const ry = Math.round(item.y + item.oy - (item.hop > 0.04 ? 1 : 0) + dr.dy + shoveY);
          drawGramoBody(ctx, im, rx, ry, dr.alpha);
          Nest.placeFx.drawDropFx(ctx, item, Math.round(item.x), Math.round(item.y), 22, 24);
        },
      },
    ];
  }

  Nest.gramo = {
    item,
    handle,
    isPlaced,
    isOnStump,
    frame,
    isPlaying: () => playing,
    setPlaying,
    setLean: (v) => { lean = v || 0; },
    setShoveY: (dy) => { shoveY = dy || 0; },
    save,
    update,
    drawables,
  };
})();

// 换屋树桩物件
(() => {
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;

  function stumpTargets() {
    const list = [
      { it: Nest.gramo.item, placed: () => Nest.gramo.isPlaced(), save: () => Nest.gramo.save() },
      { it: Nest.book.item, placed: () => Nest.book.isPlaced(), save: () => Nest.book.save() },
      { it: Nest.camera.item, placed: () => Nest.camera.isPlaced(), save: () => Nest.camera.save() },
      { it: Nest.food.mug, placed: () => Nest.food.isMugPlaced(), save: () => Nest.food.save() },
    ];
    for (const pl of Nest.food.plates) {
      list.push({ it: pl, placed: () => Nest.food.isPlatePlaced(pl), save: () => Nest.food.save() });
    }
    return list;
  }

  Nest.on('roomTheme', (theme, _auto, meta) => {
    const instant = !!(meta && (meta.instant || meta.auto));
    const list = stumpTargets();
    if (theme === 'home') {
      const onTop = list.filter((e) => e.placed() && P.onStumpTop(e.it));
      if (!onTop.length) return;
      let cursorX = 38;
      for (const e of onTop) {
        const it = e.it;
        it.stumpSaved = { x: Math.round(it.x), y: Math.round(it.y) };
        const tx = Nest.clamp(cursorX, B.wallL, B.wallR - it.w);
        cursorX += it.w + 4;
        if (instant) {
          it.x = tx;
          it.y = B.floorMax - it.h;
          it.state = 'rest';
          it.slide = null;
          e.save();
        } else {
          P.startTentSlide(it, tx, B.floorMax, () => e.save());
        }
      }
      return;
    }

    for (const e of list) {
      const it = e.it;
      if (!e.placed() || !it.stumpSaved || it.state === 'held') continue;
      it.slide = null;
      it.state = 'rest';
      it.x = it.stumpSaved.x;
      it.y = it.stumpSaved.y;
      it.stumpSaved = null;
      P.still(it);
      e.save();
    }
  });
})();
