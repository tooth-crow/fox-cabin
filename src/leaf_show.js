// 盆栽掉叶子和扑叶子
(() => {
  const { clamp, lerp } = Nest;
  const PI = Math.PI;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const {
    squishSprite, drawDustSpread, drawFoxFrame,
    evalSeq, canFoxReact, placeFoxOnFloor, syncFoxToAct,
  } = Nest._mealFx;

  // 扑叶子时间线
  const POUNCE_SEQ = [
    [0.00, 'sit_0', 0, 0], [0.50, 'ear_0', 0, 0], [0.64, 'sit_0', 0, 0],
    [0.90, 'sit_0', 1, 1], [1.00, 'look', 1, 0], [2.10, 'sit_1', 1, 0], [2.20, 'look', 1, 0],
    [2.70, 'sit_0', 1, 0], [3.00, 'sit_0', 1, 1], [3.10, 'stretch_0', 1, 0],
    [4.50, 'walk_1', 1, 0], [4.82, 'bow', 1, 2], [4.94, 'bow', 1, 0],
    [5.40, 'sit_0', 1, 0], [5.75, 'sit_0', -1, 1], [5.85, 'sit_0', -1, 0],
    [6.35, 'sit_0', 1, 1], [6.45, 'sit_0', 1, 0],
    [7.00, 'sit_0', 1, 1], [7.12, 'ear_0', 1, 0], [7.25, 'sit_0', 1, 0],
    [7.50, 'look', 1, 0], [8.00, 'sit_1', 1, 0], [8.10, 'look', 1, 0],
    [8.50, 'happy_0', 1, 0], [8.75, 'happy_1', 1, 0], [9.00, 'happy_0', 1, 0],
    [9.25, 'happy_1', 1, 0], [9.50, 'happy_0', 1, 0],
  ];
  const LEAF_DETACH = 0.35;
  const POUNCE_T = 4.50;
  const BLOW_END = 5.15;
  const LAND_T = 7.00;
  const POUNCE_DUR = 10.00;

  const topRowCache = new Map();
  function spriteTopRow(im) {
    if (!im) return 2;
    const key = im.src || `${im.width}x${im.height}`;
    if (topRowCache.has(key)) return topRowCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    let top = 2;
    outer: for (let y = 0; y < im.height; y++) {
      for (let x = 0; x < im.width; x++) {
        if (d[(y * im.width + x) * 4 + 3] > 0) { top = y; break outer; }
      }
    }
    topRowCache.set(key, top);
    return top;
  }

  let act = null;
  let solo = null;
  let headLeaf = null;
  let hoverT = 0;

  function clearAll(releaseFox = false) {
    solo = null;
    headLeaf = null;
    hoverT = 0;
    if (!act) return;
    const a = act;
    act = null;
    if (releaseFox && Nest.fox && Nest.fox.state !== 'held') {
      const f = Nest.fox;
      f.x = clamp(a.x, X_MIN, X_MAX);
      f.y = f.floor = clamp(a.groundY, Y_BACK, Y_FRONT);
      f.face = a.face;
      f.lift = 0;
      f.idle(0.45);
    }
  }

  function leafPosForPounce(a, t) {
    if (t < POUNCE_T) {
      const q = clamp((t - LEAF_DETACH) / (POUNCE_T - LEAF_DETACH), 0, 1);
      const sway = 5.5 * Math.sin(q * 13) * Math.min(1, q * 4);
      const liftArch = a.lowPlant ? -10 * Math.sin(q * PI) : 0;
      return [
        lerp(a.lx0, a.leafTargetX, q) + sway,
        a.ly0 + (a.groundY - 3 - a.ly0) * Math.pow(q, 0.9) + liftArch,
      ];
    }
    if (t < BLOW_END) {
      const u = clamp((t - POUNCE_T) / (BLOW_END - POUNCE_T), 0, 1);
      const q = 1 - (1 - u) * (1 - u);
      const [bx, by] = leafPosForPounce(a, POUNCE_T - 0.001);
      return [bx + (a.blowX - bx) * q, by - 26 * q];
    }
    const q = clamp((t - BLOW_END) / (LAND_T - BLOW_END), 0, 1);
    const [bx, by] = leafPosForPounce(a, BLOW_END - 0.001);
    const headX = a.x1 + (a.faceToLeaf > 0 ? 0 : -4);
    return [
      bx + (headX - bx) * q + 3 * Math.sin(q * 9.42) * (1 - q),
      by + (a.groundY - 14 - by) * q,
    ];
  }

  function startSoloLeaf(it) {
    const startX = it.x + it.w / 2;
    const startY = it.y + 1;
    const floorY = clamp(Math.max(it.bottom() + 2, 78), Y_BACK + 4, Y_FRONT);
    const fallDur = clamp((floorY - startY) / 14, 1.4, 4.2);
    solo = {
      t: 0,
      fallDur,
      restDur: 3.0,
      fadeDur: 1.0,
      x0: startX,
      y0: startY,
      floorY,
      lowPlant: floorY - startY < 18,
      behindCurtain: Nest.prop.onWinSill(it),
    };
  }

  function startPounce(it, forced = false) {
    const fox = Nest.fox;
    if (!fox || !Nest.room.isHome()) return false;
    if (forced) {
      if (Nest.mealShow && Nest.mealShow.isActive()) Nest.mealShow.cancel(true);
      if (act) clearAll(true);
      solo = null;
      headLeaf = null;
      placeFoxOnFloor(fox, 48, 86);
    } else {
      fox.interrupt();
    }
    headLeaf = null;
    solo = null;

    const x0 = clamp(fox.x, X_MIN + 2, X_MAX - 2);
    const y0 = clamp(fox.y, Y_BACK, Y_FRONT);
    const lx0 = it.x + it.w / 2;
    const ly0 = it.y + 1;
    const minLeft = y0 < 81 ? Nest.room.BOUNDS.stumpX + 2 : X_MIN + 4;
    let faceToLeaf = lx0 >= x0 ? 1 : -1;
    if (faceToLeaf > 0 && x0 + 14 > X_MAX - 4) faceToLeaf = -1;
    if (faceToLeaf < 0 && x0 - 14 < minLeft) faceToLeaf = 1;
    const dist = clamp(Math.abs(lx0 - x0), 12, 20);
    const x1 = clamp(x0 + faceToLeaf * dist, minLeft, X_MAX - 4);
    const leafTargetX = clamp(x1 + 3 * faceToLeaf, X_MIN + 2, X_MAX - 4);
    const blowX = clamp(x1 + 2 * faceToLeaf, X_MIN + 2, X_MAX - 4);

    act = {
      t: 0,
      plant: it,
      lx0, ly0,
      leafTargetX,
      blowX,
      lowPlant: y0 - ly0 < 20,
      x0, y0, x1,
      x: x0, y: y0, groundY: y0,
      face0: fox.face || 1,
      faceToLeaf,
      face: fox.face || 1,
      pose: 'sit_0',
      squish: 0,
    };
    return true;
  }

  function onPlantPoke(entry) {
    if (!Nest.room.isHome() || !entry || !entry.item) return false;
    if (solo || (act && act.t < LAND_T)) return false;
    if (canFoxReact(Nest.fox, 'leafShow')) return startPounce(entry.item, false);
    startSoloLeaf(entry.item);
    return true;
  }

  function onFoxPickedUp() {
    if (act) clearAll(false);
    else headLeaf = null;
  }

  function update(dt) {
    if (!Nest.room.isHome()) {
      if (act || solo || headLeaf) clearAll(!!act);
      return;
    }

    if (solo) {
      solo.t += dt;
      if (solo.t >= solo.fallDur + solo.restDur + solo.fadeDur) solo = null;
    }

    if (act) {
      const fox = Nest.fox;
      if (!fox || fox.state === 'held') { clearAll(false); return; }
      const carry = Nest.food.carry;
      if (carry && Math.hypot(carry.x - fox.x, carry.y - (fox.y - 6)) <= 10) {
        hoverT += dt;
        if (hoverT >= 0.35 && fox.wantsCookie()) {
          hoverT = 0;
          const picked = Nest.food.takeCarry();
          if (fox.takeCookie(picked ? picked.x : fox.x, picked ? picked.y : fox.y - 6, true, picked ? picked.kind : 'cookie')) return;
        }
      } else {
        hoverT = 0;
      }
      act.t += dt;
      const t = act.t;
      if (t >= 0 && t < 0.70 && act.plant && act.plant.state === 'rest') {
        act.plant.lean = [1, 0, -1, 0][Math.floor(t / 0.07) % 4];
      }
      const [, pose, flMode, k] = evalSeq(POUNCE_SEQ, t);
      act.pose = pose;
      act.squish = k;
      act.face = flMode === 0 ? act.face0 : flMode > 0 ? act.faceToLeaf : -act.faceToLeaf;

      const hop = clamp((t - POUNCE_T) / 0.32, 0, 1);
      let x = act.x0 + (act.x1 - act.x0) * hop;
      if (t >= 3.45 && t < 4.45) x += (Math.floor((t - 3.45) / 0.10) % 2) * act.faceToLeaf;
      const up = hop > 0 && hop < 1 ? Math.round(8 * Math.sin(PI * hop)) : 0;
      act.x = x;
      act.y = act.groundY - up;
      syncFoxToAct(fox, act);

      if (t >= POUNCE_DUR) {
        const fx = clamp(act.x1, X_MIN, X_MAX);
        const fy = act.groundY;
        const ff = act.face;
        act = null;
        fox.x = fx;
        fox.y = fox.floor = fy;
        fox.face = ff;
        fox.lift = 0;
        fox.idle(1.2);
        headLeaf = { active: true, x: fx, y: fy, drop: null };
      }
      return;
    }

    if (headLeaf) {
      const fox = Nest.fox;
      if (!fox || fox.state === 'held' || Nest.eggs.isPlaying()) {
        headLeaf = null;
        return;
      }
      if (headLeaf.active) {
        const busyOther = Nest.foxShowBusy('leafShow') || ['hop', 'jump', 'fall', 'sleep'].includes(fox.state);
        const moved = Math.hypot(fox.x - headLeaf.x, fox.y - headLeaf.y) > 1.2;
        if (busyOther || moved) {
          headLeaf.active = false;
          headLeaf.drop = { x: fox.x + (fox.face > 0 ? 0 : -4), y: fox.y - 14, vx: -fox.face * 4, vy: -2, t: 0, dur: 0.55 };
        }
      } else if (headLeaf.drop) {
        const d = headLeaf.drop;
        d.t += dt;
        d.vy += 26 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.t >= d.dur) headLeaf = null;
      }
    }
  }

  function leafSpriteForVel(vx) {
    if (Math.abs(vx) < 0.12) return Nest.img.fx_leaf_1;
    return vx > 0 ? Nest.img.fx_leaf_0 : Nest.img.fx_leaf_2;
  }

  function drawables() {
    if (!Nest.room.isHome()) return [];
    const out = [];

    if (solo) {
      const s = solo;
      let lx, ly, im, alpha = 1;
      if (s.t < s.fallDur) {
        const q = s.t / s.fallDur;
        const nextQ = Math.min(1, (s.t + 0.05) / s.fallDur);
        const sway = (u) => 5.5 * Math.sin(u * 13) * Math.min(1, u * 4);
        lx = s.x0 + sway(q) - 2;
        const vx = sway(nextQ) - sway(q);
        const arch = s.lowPlant ? -8 * Math.sin(q * PI) : 0;
        ly = s.y0 + (s.floorY - 2 - s.y0) * Math.pow(q, 0.9) + arch;
        im = leafSpriteForVel(vx);
      } else {
        lx = s.x0 + 5.5 * Math.sin(13) - 2;
        ly = s.floorY - 2;
        im = Nest.img.fx_leaf_1;
        if (s.t >= s.fallDur + s.restDur) {
          alpha = Math.max(0, 1 - (s.t - s.fallDur - s.restDur) / s.fadeDur);
        }
      }
      out.push({
        y: s.t < s.fallDur ? 86.2 : s.floorY - 0.1,
        behindCurtain: s.behindCurtain && s.t < 0.35,
        draw(ctx) {
          if (im) Nest.light.draw(ctx, im, Math.round(lx), Math.round(ly), 1, alpha);
        },
      });
    }

    if (act) {
      const a = act;
      const raw = Nest.img[`fox_${a.pose}`] || Nest.img.fox_sit_0;
      const topRow = spriteTopRow(a.squish > 0 ? squishSprite(raw, a.squish, 12) : raw);
      const sx = Math.round(a.x);
      const lift = Math.max(0, a.groundY - a.y);

      out.push({
        y: a.groundY,
        behindCurtain: false,
        draw(ctx) {
          drawFoxFrame(ctx, `fox_${a.pose}`, a.x, a.y, a.groundY, a.face, {
            squish: a.squish,
            shadowW: Math.max(6, 14 - Math.floor(lift / 2)),
          });
          if (a.t >= 4.82 && a.t < 5.10) {
            drawDustSpread(ctx, sx, a.groundY, (a.t - 4.82) / 0.28, 7, 4);
          }
        },
      });

      if (a.t >= LEAF_DETACH) {
        out.push({
          y: a.t < LAND_T ? 86.4 : a.groundY + 0.3,
          behindCurtain: false,
          draw(ctx) {
            if (a.t < LAND_T) {
              const [lx, ly] = leafPosForPounce(a, a.t);
              const [lx2] = leafPosForPounce(a, Math.min(a.t + 0.05, LAND_T - 0.001));
              const lim = leafSpriteForVel(lx2 - lx);
              if (lim) Nest.light.draw(ctx, lim, Math.round(lx), Math.round(ly), 1, 1);
            } else if (Nest.img.fx_leaf_1) {
              const hx = sx + (a.face > 0 ? 0 : -4);
              Nest.light.draw(ctx, Nest.img.fx_leaf_1, Math.round(hx), Math.round(a.y - 16 + topRow), 1, 1);
            }
          },
        });
      }

      if (a.t >= 5.90 && a.t < 6.70 && Nest.img.fx_question) {
        const q = (a.t - 5.90) / 0.80;
        const bob = Math.floor(a.t / 0.20) % 2 ? 1 : 0;
        out.push({
          y: 86.5,
          behindCurtain: false,
          draw(ctx) {
            ctx.save();
            ctx.globalAlpha = q < 0.8 ? 1 : (1 - q) / 0.2;
            ctx.drawImage(Nest.img.fx_question, Math.round(sx - 6 * a.faceToLeaf), Math.round(a.groundY - 22 - bob));
            ctx.restore();
          },
        });
      }

      if (a.t >= 8.60 && a.t < 9.90 && Nest.img.fx_heart) {
        const q = (a.t - 8.60) / 1.30;
        out.push({
          y: 86.5,
          behindCurtain: false,
          draw(ctx) {
            ctx.save();
            ctx.globalAlpha = q < 0.65 ? 1 : (1 - q) / 0.35;
            ctx.drawImage(Nest.img.fx_heart, Math.round(sx + 6 * a.faceToLeaf + Math.sin(q * 5)), Math.round(a.groundY - 17 - q * 6));
            ctx.restore();
          },
        });
      }
    }

    if (headLeaf && Nest.img.fx_leaf_1) {
      const fox = Nest.fox;
      if (headLeaf.active && fox) {
        const raw = Nest.img[`fox_${fox.spriteKey()}`] || Nest.img.fox_sit_0;
        const topRow = spriteTopRow(raw);
        const dy = fox.liftNow ? -fox.liftNow() : 0;
        out.push({
          y: fox.layerY() + 0.3,
          behindCurtain: fox.onWinSill(),
          draw(ctx) {
            const hx = fox.x + (fox.wig || 0) + (fox.face > 0 ? 0 : -4);
            Nest.light.draw(ctx, Nest.img.fx_leaf_1, Math.round(hx), Math.round(fox.y + dy - 16 + topRow), 1, 1);
          },
        });
      } else if (headLeaf.drop) {
        const d = headLeaf.drop;
        const al = Math.max(0, 1 - d.t / d.dur);
        out.push({
          y: 86.3,
          behindCurtain: false,
          draw(ctx) {
            Nest.light.draw(ctx, Nest.img.fx_leaf_0 || Nest.img.fx_leaf_1, Math.round(d.x), Math.round(d.y), 1, al);
          },
        });
      }
    }

    return out;
  }

  function forcePounce(plantId = 'plant_sprout') {
    if (!Nest.room.isHome()) Nest.room.setTheme('home', { instant: true });
    if (!Nest.curio.isVisualPlaced(plantId)) Nest.curio.setPlaced(plantId, true);
    const it = Nest.plants.getItem(plantId) || Nest.plants.items()[0].item;
    return it ? startPounce(it, true) : false;
  }

  Nest.on('roomTheme', (theme) => {
    if (theme !== 'home') clearAll(true);
  });

  Nest.leafShow = {
    onPlantPoke,
    onFoxPickedUp,
    forcePounce,
    cancel: clearAll,
    update,
    drawables,
    isActive: () => !!act || !!solo,
    ownsFox: () => !!act,
    hasHeadLeaf: () => !!(headLeaf && headLeaf.active),
    state: () => ({ act, solo, headLeaf }),
  };
})();
