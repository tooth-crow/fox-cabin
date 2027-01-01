(() => {
  const DRINK_IDS = ['cocoa'];
  const FOOD_IDS = ['cookie', 'lemoncake', 'pudding'];
  const EAT_IDS = [...DRINK_IDS, ...FOOD_IDS];
  const PLANT_IDS = ['plant_fern', 'plant_sprout', 'plant_bush', 'plant_tall'];
  const PLACEABLE_IDS = ['gramo', 'book', 'camera', ...EAT_IDS, ...PLANT_IDS];
  const FIND_IDS = ['feather', 'star', 'sparkles', 'bell', 'apple'];
  const DEFAULT_PLACED = {
    gramo: true,
    book: true,
    camera: true,
    cocoa: true,
    cookie: true,
    lemoncake: false,
    pudding: false,
    plant_fern: true,
    plant_sprout: true,
    plant_bush: true,
    plant_tall: true,
  };

  const store = Nest.store('hollow.curio');
  const raw = store.load() || {};
  const placed = {};
  for (const id of PLACEABLE_IDS) {
    placed[id] = raw.placed && typeof raw.placed[id] === 'boolean' ? raw.placed[id] : DEFAULT_PLACED[id];
  }
  if (!EAT_IDS.some((id) => placed[id])) placed.cookie = true;

  const found = {};
  if (raw.found && typeof raw.found === 'object') {
    for (const id of FIND_IDS) {
      if (raw.found[id]) found[id] = true;
    }
  }

  const visualPlaced = { ...placed };
  let panelOpen = false;
  let openSnap = null;
  let animQueue = [];
  let animWait = 0;
  const STEP_GAP = 0.25;

  const save = () => store.save({ placed, found });
  save();

  function isPlaced(id) {
    return id in placed ? !!placed[id] : false;
  }

  function isVisualPlaced(id) {
    return id in visualPlaced ? !!visualPlaced[id] : false;
  }

  function activeFood() {
    return FOOD_IDS.find((id) => placed[id]) || 'cookie';
  }

  function emitVisualStep(id, on, isLast) {
    visualPlaced[id] = on;
    Nest.emit('curioVisual', id, on, { isLast });
  }

  function flushVisualQueue() {
    if (!animQueue.length) return;
    const rest = animQueue.splice(0);
    animWait = 0;
    for (const step of rest) {
      visualPlaced[step.id] = step.on;
      Nest.emit('curioVisual', step.id, step.on, { isLast: false, instant: true });
    }
  }

  function beginPanel() {
    flushVisualQueue();
    openSnap = { ...placed };
    panelOpen = true;
  }

  function endPanel() {
    if (!panelOpen) return;
    panelOpen = false;
    const snap = openSnap || { ...visualPlaced };
    openSnap = null;
    const removed = [];
    const added = [];
    for (const id of PLACEABLE_IDS) {
      if (snap[id] && !placed[id]) removed.push(id);
      else if (!snap[id] && placed[id]) added.push(id);
    }
    if (!removed.length && !added.length) return;
    animQueue = [
      ...removed.map((id) => ({ id, on: false })),
      ...added.map((id) => ({ id, on: true })),
    ];
    animWait = 0;
    stepQueue(0);
  }

  function stepQueue(dt) {
    if (!animQueue.length) return;
    animWait -= dt;
    while (animQueue.length && animWait <= 0) {
      const next = animQueue.shift();
      const isLast = animQueue.length === 0;
      emitVisualStep(next.id, next.on, isLast);
      animWait = isLast ? 0 : STEP_GAP;
    }
  }

  function update(dt) {
    if (animQueue.length) stepQueue(dt);
  }

  function blockedReason(id) {
    if (!placed[id]) return '';
    if (EAT_IDS.includes(id)) {
      const others = EAT_IDS.filter((k) => k !== id && placed[k]);
      if (!others.length) return '要留一样吃的。';
    }
    return '';
  }

  function setPlaced(id, on) {
    if (!(id in placed)) return false;
    const next = !!on;
    if (placed[id] === next) return next;
    if (!next && blockedReason(id)) return true;

    placed[id] = next;
    save();
    Nest.emit('curioChanged', id, next, { deferred: panelOpen });
    if (!panelOpen) {
      flushVisualQueue();
      emitVisualStep(id, next, true);
    }
    return next;
  }

  function isFound(id) {
    return !!found[id];
  }

  function unlockFind(id) {
    if (!FIND_IDS.includes(id) || found[id]) return false;
    found[id] = true;
    save();
    Nest.emit('curioFound', id);
    return true;
  }

  Nest.curio = {
    DRINK_IDS,
    FOOD_IDS,
    EAT_IDS,
    PLANT_IDS,
    PLACEABLE_IDS,
    FIND_IDS,
    isPlaced,
    isVisualPlaced,
    activeFood,
    blockedReason,
    setPlaced,
    isFound,
    unlockFind,
    beginPanel,
    endPanel,
    update,
  };
})();

// 摆收特效
(() => {
  const vanishes = [];

  function startDrop(it) {
    if (!it) return;
    it.dropAnim = { t: 0, dur: 0.60 };
  }

  function updateDrop(it, dt) {
    if (!it || !it.dropAnim) return;
    it.dropAnim.t += dt;
    if (it.dropAnim.t >= it.dropAnim.dur) it.dropAnim = null;
  }

  function dropOffset(it) {
    const a = it && it.dropAnim;
    if (!a) return { dy: 0, alpha: 1 };
    const q = a.t;
    let dy = 0;
    if (q < 0.20) dy = -Math.round(10 * (1 - (q / 0.20) ** 2));
    else if (q < 0.38) dy = -Math.round(2 * Math.sin((Math.PI * (q - 0.20)) / 0.18));
    const alpha = Math.min(1, 0.3 + q / 0.12);
    return { dy, alpha };
  }

  function drawDropFx(ctx, it, drawX, drawY, w, h) {
    const a = it && it.dropAnim;
    if (!a || a.t < 0.20 || a.t >= 0.60) return;
    const u = (a.t - 0.20) / 0.40;
    const dustIm = Nest.img.fx_dust;
    const starIm = Nest.img.fx_star_pale;
    if (dustIm) {
      for (const s of [-1, 1]) {
        const dx = Math.round(drawX + w / 2 - 1 + s * (w / 2 + 1 + 3 * u));
        const dy = Math.round(drawY + h - 2 - Math.round(2 * u));
        Nest.light.draw(ctx, dustIm, dx, dy, 1, 1 - u * 0.6);
      }
    }
    if (starIm) {
      const sx = Math.round(drawX + w - 1);
      const sy = Math.round(drawY - 3 - Math.round(3 * u));
      ctx.save();
      ctx.globalAlpha = 1 - u * 0.5;
      ctx.drawImage(starIm, sx, sy);
      ctx.restore();
    }
  }

  function spawnVanish(spriteKey, x, y, w, h, behindCurtain = false) {
    vanishes.push({ spriteKey, x, y, w, h, behindCurtain, t: 0, dur: 0.72 });
  }

  function update(dt) {
    for (let i = vanishes.length - 1; i >= 0; i--) {
      vanishes[i].t += dt;
      if (vanishes[i].t >= vanishes[i].dur) vanishes.splice(i, 1);
    }
  }

  function drawables() {
    const list = [];
    for (const v of vanishes) {
      list.push({
        y: v.y + v.h + 0.2,
        behindCurtain: v.behindCurtain,
        draw(ctx) {
          const im = Nest.img[v.spriteKey];
          if (im && v.t < 0.25) {
            const rise = Math.round((v.t / 0.20) * 3);
            const alpha = Math.max(0, 1 - v.t / 0.25);
            Nest.light.draw(ctx, im, Math.round(v.x), Math.round(v.y - rise), 1, alpha);
          }
          const offsets = [[-2, 0], [3, -3], [8, -1]];
          for (let k = 0; k < offsets.length; k++) {
            const q = v.t - 0.10 - k * 0.07;
            if (q <= 0 || q >= 0.45) continue;
            const sim = Nest.img[k % 2 ? 'fx_star_gold' : 'fx_star_pale'];
            if (!sim) continue;
            const [dx, dy] = offsets[k];
            ctx.save();
            ctx.globalAlpha = q < 0.30 ? 1 : 0.5;
            ctx.drawImage(sim, Math.round(v.x + dx), Math.round(v.y + dy - Math.round(q * 8)));
            ctx.restore();
          }
        },
      });
    }
    return list;
  }

  Nest.placeFx = { startDrop, updateDrop, dropOffset, drawDropFx, spawnVanish, update, drawables };
})();
