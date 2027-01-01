(() => {
  const { clamp, lerp, rnd } = Nest;
  const {
    NOTE_FLOOR, NOTE_OPEN,
    RUG_ENV, NEWS_RUG_ENV, HOLLOW_ENV, MEET_ENV, DIVERT_CANDIDATES,
    DEBRIS_KINDS, GUARD_LIMIT, GHOST_DUR, NEWS_DELIVER_DUR, NEWS_OPEN_DONE_T, NEWS_LINE_SEC, NEWS_VANISH_DUR,
    buildIntroSeq, buildPickupHollowSeq, buildGuardSeq, buildLeaveSeq, buildRevisitSeq,
    meetDur, evalMeet, newsPaperTop,
  } = Nest._letterScripts;

  const newsStore = Nest.store('hollow.news');
  const meetStore = Nest.store('hollow.ghostMeet');
  const meetSaved = meetStore.load();
  let metGhost = !!(meetSaved && meetSaved.met);

  const saveMetGhost = () => {
    metGhost = true;
    meetStore.save({ met: true });
  };


  // 状态
  let phase = 'idle';
  let kind = 'update';
  let version = '';
  let queuedVer = '';
  let queuedNewsVer = '';
  let newsLines = [];
  let newsSpot = { ...NEWS_RUG_ENV };
  let newsReading = false;
  let newsNoteShown = false;
  let newsLineIdx = 0;
  let newsLineTimer = 0;
  let newsTapT = 0;
  let vanishPaperTop = 64;
  let newsFoxReacted = false;
  let newsLanded = false;

  let updateSpot = { ...RUG_ENV };
  let activePlan = null;
  let t = 0;
  let globT = 0;
  let guardElapsed = 0;
  let nextRevisitAt = 0;
  let lastIdx = -1;
  let digEmitAcc = 0;
  let noteShown = false;

  // 碰面状态
  let willMeet = false;
  let selfWoke = false;
  let meetFirst = true;
  let meetRawT = 0;
  let meetFIdx = -1;
  let flee = null;
  let deliverDivert = false;
  let deliverTarget = { ...HOLLOW_ENV };

  function floorObstacles() {
    const out = [];
    const add = (it) => {
      if (!it || it.state !== 'rest') return;
      out.push({ x0: it.x, y0: it.y, x1: it.x + it.w, y1: it.bottom() });
    };
    if (Nest.gramo.isPlaced()) add(Nest.gramo.item);
    if (Nest.book.isPlaced()) add(Nest.book.item);
    if (Nest.camera.isPlaced()) add(Nest.camera.item);
    if (Nest.food.isMugPlaced()) add(Nest.food.mug);
    for (const pl of Nest.food.plates) {
      if (Nest.food.isPlatePlaced(pl)) add(pl);
    }
    if (Nest.room.isHome()) {
      for (const p of Nest.plants.items()) {
        if (p.placed()) add(p.item);
      }
    }
    return out;
  }

  function isSpotBlocked(x, y, w = 7, h = 5) {
    const obs = floorObstacles();
    for (const o of obs) {
      if (x + w + 2 > o.x0 && x - 2 < o.x1 && y + h + 2 > o.y0 && y - 2 < o.y1) return true;
    }
    return false;
  }

  function pickDivertSpot() {
    for (const c of DIVERT_CANDIDATES) {
      if (!isSpotBlocked(c.x, c.y)) return { ...c };
    }
    return { ...DIVERT_CANDIDATES[0] };
  }

  const deliveredVersions = new Set();
  const debris = [];
  const sp = { sq: 0, v: 0 };

  const FOX_OWNED = new Set(['intro', 'pickup_hollow', 'guard', 'leave', 'revisit', 'meet']);
  const GHOST_BUSY = new Set(['ghost_deliver', 'news_deliver', 'ghost_flee', 'meet']);
  const ownsFox = () => FOX_OWNED.has(phase);
  const ghostBusy = () => GHOST_BUSY.has(phase);
  const isMeeting = () => phase === 'meet';
  const canGrabFox = () => phase === 'meet';
  const hasLetter = () => phase !== 'idle';
  const hasHollowLetter = () => phase === 'hollow_wait';

  function getAppVersion() {
    const el = document.getElementById('mVer');
    const txt = el ? el.textContent : '';
    const m = txt.match(/(\d+\.\d+\.\d+)/);
    return m ? m[1] : '0.1.14';
  }

  function getReleaseNotes(ver) {
    const map = Nest.RELEASE_NOTES;
    if (!map || !ver) return null;
    const raw = map[ver];
    if (!Array.isArray(raw) || !raw.length) return null;
    return raw.slice(0, 5);
  }

  function saveNewsPending(ver, spotName, customSpot = null) {
    const prev = newsStore.load() || {};
    const pending = customSpot
      ? { version: ver, spot: spotName, x: Math.round(customSpot.x), y: Math.round(customSpot.y) }
      : { version: ver, spot: spotName };
    newsStore.save({ seenVersion: prev.seenVersion || '', pending });
  }

  function markNewsSeen(ver) {
    newsStore.save({ seenVersion: ver, pending: null });
  }

  function resolvePendingSpot(pending) {
    if (!pending) return { ...NEWS_RUG_ENV };
    if (pending.spot === 'hollow') return { ...HOLLOW_ENV };
    if (pending.spot === 'meet') return { ...MEET_ENV };
    if (pending.spot === 'custom' && Number.isFinite(+pending.x) && Number.isFinite(+pending.y)) {
      return { x: clamp(+pending.x, 24, 88), y: clamp(+pending.y, 70, 84) };
    }
    return { ...NEWS_RUG_ENV };
  }

  function canStartAwake() {
    const f = Nest.fox;
    if (!f || Nest.hand.holding || Nest.eggs.isFading() || Nest.foxShowBusy('updateLetter')) return false;
    return !f.sleepBusy() && !f.onHighSpot() && f.lift <= 0 && ['idle', 'hop'].includes(f.state);
  }

  function canStartAsleep() {
    const f = Nest.fox;
    if (!f || Nest.hand.holding || Nest.eggs.isPlaying() || Nest.eggs.isFading() || Nest.shove.isActive() || Nest.cabinetShow.ghostBusy()) return false;
    if (Nest.mealShow && Nest.mealShow.isActive()) return false;
    if (Nest.gifts.isOpen(0)) return false;
    return f.sleeping();
  }

  function canSendNews() {
    const f = Nest.fox;
    if (!f || Nest.hand.holding || Nest.eggs.isPlaying() || Nest.eggs.isFading() || Nest.shove.isActive() || Nest.cabinetShow.ghostBusy()) return false;
    if (Nest.mealShow && Nest.mealShow.isActive()) return false;
    if (Nest.gifts.isOpen(0)) return false;
    return true;
  }

  function canStartPickup() {
    const f = Nest.fox;
    if (!f || Nest.hand.holding || Nest.eggs.isFading() || Nest.foxShowBusy(['updateLetter', 'stickShow'])) return false;
    return !f.sleeping() && !f.goingToBed && !f.inHollow() && !f.onHighSpot() && f.lift <= 0 && ['idle', 'hop'].includes(f.state);
  }

  function canStartRevisit() {
    const f = Nest.fox;
    if (!f || Nest.hand.holding || Nest.eggs.isFading() || Nest.foxShowBusy('updateLetter')) return false;
    return !f.sleepBusy() && !f.eating && !f.curioReacting && !f.onHighSpot()
      && f.openedGiftBox < 0 && f.watchingGiftBox < 0
      && f.lift <= 0 && ['idle', 'hop'].includes(f.state);
  }

  function rollDayMeet() {
    const hour = ((Nest.minutes() / 60) % 24 + 24) % 24;
    if (hour < 6 || hour >= 18) return false;
    return Nest.roll(0.30, 'ghostMeet');
  }

  function beginAwake(clean, immediate) {
    const f = Nest.fox;
    const sx = f ? Math.round(f.x) : 58;
    const sy = f ? Math.round(f.y) : 80;
    if (f) f.interrupt();
    queuedVer = '';
    kind = 'update';
    version = clean;
    updateSpot = { ...RUG_ENV };
    deliveredVersions.add(clean);
    activePlan = buildIntroSeq(sx, sy, immediate);
    phase = 'intro';
    t = 0;
    globT = 0;
    guardElapsed = 0;
    lastIdx = -1;
    digEmitAcc = 0;
    noteShown = false;
    debris.length = 0;
    sp.sq = sp.v = 0;
  }

  function beginGhostDeliver(clean, letterKind = 'update', opts = null) {
    if (letterKind === 'update') {
      queuedVer = '';
      deliveredVersions.add(clean);
      updateSpot = { ...RUG_ENV };
    } else {
      queuedNewsVer = '';
      newsLines = getReleaseNotes(clean) || [];
      newsSpot = { ...HOLLOW_ENV };
      newsReading = false;
      newsLanded = false;
    }
    kind = letterKind;
    version = clean;
    activePlan = null;
    phase = 'ghost_deliver';
    t = 0;
    globT = 0;
    guardElapsed = 0;
    lastIdx = -1;
    noteShown = false;
    debris.length = 0;
    sp.sq = sp.v = 0;
    willMeet = opts && typeof opts.meet === 'boolean' ? opts.meet : rollDayMeet();
    selfWoke = false;
    deliverDivert = isSpotBlocked(HOLLOW_ENV.x, HOLLOW_ENV.y);
    deliverTarget = deliverDivert ? pickDivertSpot() : { ...HOLLOW_ENV };
    if (deliverDivert && Nest.shove.isDoorBlocked()) willMeet = false;
  }

  function beginNewsDeliver(clean) {
    const lines = getReleaseNotes(clean);
    if (!lines) {
      markNewsSeen(clean);
      queuedNewsVer = '';
      return;
    }
    if (Nest.fox && Nest.fox.sleeping()) {
      beginGhostDeliver(clean, 'news');
      return;
    }
    queuedNewsVer = '';
    kind = 'news';
    version = clean;
    newsLines = lines;
    newsSpot = { ...NEWS_RUG_ENV };
    newsReading = false;
    newsLineIdx = 0;
    newsLineTimer = 0;
    newsTapT = 0;
    newsFoxReacted = false;
    newsLanded = false;
    activePlan = null;
    phase = 'news_deliver';
    t = 0;
    globT = 0;
    noteShown = false;
    debris.length = 0;
    sp.sq = sp.v = 0;
  }

  function beginMeet(startTime, forcedFirst = null) {
    meetFirst = forcedFirst != null ? !!forcedFirst : !metGhost;
    meetRawT = startTime;
    meetFIdx = -1;
    phase = 'meet';
    activePlan = null;
    sp.sq = sp.v = 0;
    if (Nest.fox && Nest.fox.state !== 'held') {
      Nest.fox.interrupt();
    }
  }

  function beginPickupHollow() {
    const f = Nest.fox;
    const sx = f ? Math.round(f.x) : 39;
    const sy = f ? Math.round(f.y) : 80;
    if (f) f.interrupt();
    updateSpot = { ...RUG_ENV };
    activePlan = buildPickupHollowSeq(sx, sy);
    phase = 'pickup_hollow';
    t = 0;
    guardElapsed = 0;
    lastIdx = -1;
    sp.sq = sp.v = 0;
  }

  function beginRevisit() {
    const f = Nest.fox;
    const sx = f ? Math.round(f.x) : 83;
    const sy = f ? Math.round(f.y) : 80;
    if (f) f.interrupt();
    activePlan = buildRevisitSeq(sx, sy, updateSpot);
    phase = 'revisit';
    t = 0;
    lastIdx = -1;
    sp.sq = sp.v = 0;
  }

  function scheduleRevisit() {
    const wait = Nest.force.letterRevisitSec != null ? Nest.force.letterRevisitSec : rnd(180, 300);
    nextRevisitAt = (Nest.clock || 0) + wait;
  }

  // 启动检信
  function checkNewsOnStart(forcedVer = null) {
    const ver = String(forcedVer || getAppVersion()).replace(/^v/i, '').trim();
    if (!ver) return false;
    const saved = newsStore.load();
    const lines = getReleaseNotes(ver);

    if (saved && saved.pending && saved.pending.version === ver && saved.seenVersion !== ver && lines) {
      kind = 'news';
      version = ver;
      newsLines = lines;
      newsSpot = resolvePendingSpot(saved.pending);
      newsReading = false;
      newsLanded = true;
      phase = 'news_wait';
      t = 0;
      globT = 0;
      return true;
    }

    if (!saved && !Nest.hadPriorSave) {
      markNewsSeen(ver);
      return false;
    }

    if (saved && saved.seenVersion === ver) return false;

    if (!lines) {
      markNewsSeen(ver);
      return false;
    }

    queuedNewsVer = ver;
    if (phase === 'idle' && canSendNews()) {
      beginNewsDeliver(ver);
    }
    return true;
  }

  function startNews(ver = null, opts = null) {
    const clean = String(ver || getAppVersion()).replace(/^v/i, '').trim();
    const lines = getReleaseNotes(clean);
    if (!lines) return false;
    if (opts && opts.asleep) {
      beginGhostDeliver(clean, 'news', opts);
      return true;
    }
    beginNewsDeliver(clean);
    return true;
  }

  function start(ver, opts = null) {
    const clean = String(ver || '').replace(/^v/i, '').trim();
    if (!clean) return;
    Nest.manageUi.setPendingUpdate(clean);
    if (!(opts && opts.force) && deliveredVersions.has(clean)) return;
    if (phase !== 'idle') {
      if (kind === 'news' || version !== clean) queuedVer = clean;
      return;
    }
    if (opts && opts.asleep) {
      beginGhostDeliver(clean, 'update', opts);
      return;
    }
    if (opts && opts.immediate) {
      beginAwake(clean, true);
      return;
    }
    if (canStartAsleep()) {
      beginGhostDeliver(clean, 'update', opts);
      return;
    }
    if (canStartAwake()) {
      beginAwake(clean, false);
      return;
    }
    queuedVer = clean;
  }

  function currentStep() {
    if (!activePlan) return null;
    return activePlan.seq.find((s) => t >= s.t0 && t < s.t1) || activePlan.seq[activePlan.seq.length - 1];
  }

  function currentFoxPos() {
    const st = currentStep();
    if (!st) return { x: 58, y: 80, face: 1 };
    const u = clamp((t - st.t0) / st.d, 0, 1);
    return {
      x: Math.round(lerp(st.x0, st.x1, u)),
      y: st.y,
      face: st.flip ? -1 : 1,
    };
  }


  function letterSpot() {
    if (phase === 'idle' || phase === 'news_vanish') return null;
    if (kind === 'news') {
      if (phase === 'news_wait' || phase === 'news_read') return newsSpot;
      if (phase === 'news_deliver') return t >= 4.2 ? newsSpot : null;
      if (phase === 'ghost_deliver') return t >= (deliverDivert ? 6.9 : 5.0) ? deliverTarget : null;
      if (phase === 'ghost_flee' && flee) return flee.t >= 0.25 ? flee.envTo : null;
      return null;
    }
    if (phase === 'hollow_wait') return HOLLOW_ENV;
    if (phase === 'ghost_deliver') return t >= (deliverDivert ? 6.9 : 5.0) ? deliverTarget : null;
    if (phase === 'ghost_flee' && flee) return flee.t >= 0.25 ? flee.envTo : null;
    if (phase === 'floor_wait' || phase === 'guard' || phase === 'leave' || phase === 'revisit') return updateSpot;
    if (phase === 'pickup_hollow') {
      const st = currentStep();
      if (!st) return null;
      if (st.ev === 'hollow' || st.ev === 'hollow_pop') return HOLLOW_ENV;
      if (st.ev === 'floor' || (st.ev === 'drop' && (t - st.t0) / st.d > 0.3)) return updateSpot;
      return null;
    }
    if (phase === 'intro') {
      const st = currentStep();
      if (st && (st.ev === 'floor' || (st.ev === 'drop' && (t - st.t0) / st.d > 0.3))) return updateSpot;
      return null;
    }
    return null;
  }

  function hitLetter(rx, ry) {
    const spot = letterSpot();
    if (!spot) return false;
    const topPad = (kind === 'news' && newsReading) ? 13 : 6;
    return rx >= spot.x - 5 && rx <= spot.x + 11 && ry >= spot.y - topPad && ry <= spot.y + 8;
  }

  function releaseFoxAt(x, y, face, wakeUp = false) {
    if (Nest.fox && Nest.fox.state !== 'held') {
      Nest.fox.interrupt();
      if (wakeUp) {
        Nest.fox.resetSleepFlags();
        Nest.fox.alert = Math.max(Nest.fox.alert || 80, 75);
      }
      Nest.fox.x = clamp(x, 12, 108);
      Nest.fox.y = Nest.fox.floor = clamp(y, 70, 84);
      Nest.fox.face = face;
      Nest.fox.idle(0.8);
    }
  }


  function showNewsLine() {
    newsNoteShown = true;
    newsLineTimer = 0;
    if (newsLineIdx < newsLines.length) {
      Nest.ui.showNote(newsLines[newsLineIdx], 0);
    } else {
      finishNewsReading();
    }
  }

  function finishNewsReading() {
    const spot = letterSpot() || newsSpot;
    vanishPaperTop = newsPaperTop(spot, Math.max(newsTapT, NEWS_OPEN_DONE_T));
    newsReading = false;
    newsNoteShown = false;
    Nest.ui.hideNote();
    markNewsSeen(version);
    phase = 'news_vanish';
    t = 0;
  }

  function advanceNews() {
    if (kind !== 'news' || !newsReading) return false;
    if (!newsNoteShown) {
      newsTapT = Math.max(newsTapT, NEWS_OPEN_DONE_T);
      showNewsLine();
      return true;
    }
    newsLineIdx++;
    newsLineTimer = 0;
    if (newsLineIdx < newsLines.length) {
      Nest.ui.showNote(newsLines[newsLineIdx], 0);
    } else {
      finishNewsReading();
    }
    return true;
  }

  function onNoteClick() {
    if (kind === 'news' && newsReading) {
      return advanceNews();
    }
    return false;
  }

  function clearLetter() {
    const wasOwned = ownsFox();
    const pos = wasOwned ? (phase === 'meet' ? { x: Nest.fox ? Nest.fox.x : 34, y: 80, face: 1 } : currentFoxPos()) : null;
    phase = 'idle';
    queuedVer = '';
    activePlan = null;
    newsReading = false;
    newsNoteShown = false;
    flee = null;
    debris.length = 0;
    if (wasOwned && pos) releaseFoxAt(pos.x, pos.y, pos.face);
  }

  function foxReactOpen(spot) {
    const f = Nest.fox;
    if (!f || !spot || Nest.foxShowBusy('updateLetter')) return;
    if (f.sleepBusy() || f.eating || f.writingBook || f.usingCamera || f.onHighSpot()) return;
    if (!['idle', 'hop'].includes(f.state)) return;
    if (Math.hypot(f.x - (spot.x + 3.5), f.y - (spot.y + 5)) > 36) return;
    f.interrupt();
    f.face = spot.x + 3.5 >= f.x ? 1 : -1;
    f.play([
      { img: 'sit_0', d: 0.15 },
      { img: 'ear_0', d: 0.20, sq: 0.8 },
      { img: 'sit_2', d: 1.75 },
      { img: 'happy_0', d: 1.30, sq: 1.4 },
      { img: 'sit_0', d: 0.45, sq: 0.5 },
    ]);
  }

  function openLetter() {
    const spot = letterSpot();
    if (!spot) return false;
    if (kind === 'news') {
      if (!newsReading) {
        newsReading = true;
        newsNoteShown = false;
        newsLineIdx = 0;
        newsLineTimer = 0;
        newsTapT = 0;
        if (phase === 'news_wait') phase = 'news_read';
        foxReactOpen(spot);
        return true;
      }
      if (newsTapT < NEWS_OPEN_DONE_T || !newsNoteShown) {
        newsTapT = NEWS_OPEN_DONE_T;
        showNewsLine();
        return true;
      }
      advanceNews();
      return true;
    }
    Nest.room.setCabinet(true);
    Nest.ui.applySidebar(true, true, false);
    Nest.manageUi.openForUpdate(version);
    Nest.ui.showNote(NOTE_OPEN, 0);
    clearLetter();
    return true;
  }

  // 打断和让出
  function onFoxPickedUp() {
    if (phase !== 'meet') return;
    const ev = evalMeet(meetRawT, meetFirst);
    const ex = ev.env ? ev.env[0] : MEET_ENV.x;
    const ey = ev.env ? ev.env[1] : MEET_ENV.y;
    const gx = ev.gh ? ev.gh[0] : 46;
    const gy = ev.gh ? ev.gh[1] : 70;
    const dropSpot = ev.mt >= 10.8 ? { ...MEET_ENV } : { x: clamp(ex, 30, 80), y: 79 };
    if (kind === 'news') {
      newsSpot = dropSpot;
      newsLanded = true;
      saveNewsPending(version, dropSpot.x === MEET_ENV.x && dropSpot.y === MEET_ENV.y ? 'meet' : 'custom', dropSpot);
    } else {
      updateSpot = dropSpot;
      if (!noteShown) {
        noteShown = true;
        Nest.ui.showNote(NOTE_FLOOR, 0);
      }
    }
    flee = {
      t: 0,
      dur: 1.70,
      gx0: gx,
      gy0: gy,
      envFrom: { x: ex, y: ey },
      envTo: dropSpot,
    };
    phase = 'ghost_flee';
    t = 0;
  }

  function yieldForShow() {
    if (phase === 'meet') {
      onFoxPickedUp();
      return;
    }
    if (!ownsFox()) return;
    activePlan = null;
    debris.length = 0;
    sp.sq = sp.v = 0;
    if (phase === 'pickup_hollow' && !letterSpot()) {
      phase = 'hollow_wait';
    } else if (phase === 'intro' && !letterSpot()) {
      phase = 'floor_wait';
      if (!noteShown) {
        noteShown = true;
        Nest.ui.showNote(NOTE_FLOOR, 0);
      }
      scheduleRevisit();
    } else {
      phase = 'floor_wait';
      scheduleRevisit();
    }
    t = 0;
    lastIdx = -1;
  }

  function foxReactNews() {
    const f = Nest.fox;
    if (!f || f.state === 'held' || f.sleepBusy() || f.onHighSpot() || f.eating) return;
    if (!['idle', 'hop'].includes(f.state)) return;
    f.interrupt();
    f.face = NEWS_RUG_ENV.x >= f.x ? 1 : -1;
    f.play([
      { img: 'shock_0', d: 0.25, dy: (u) => Math.sin((Math.PI * u) / 0.25) * 4, fn: () => f.emote('exclaim', 0, -2) },
      { img: 'shock_1', d: 0.45, sq: 1.4 },
      { img: 'sit_2', d: 1.25 },
      { img: 'sniff_0', d: 0.30 },
      { img: 'sniff_2', d: 0.50 },
      { img: 'sit_0', d: 0.40 },
    ]);
  }

  // 帧更新
  function update(dt) {
    if (phase === 'idle') {
      if (queuedNewsVer && canSendNews()) {
        beginNewsDeliver(queuedNewsVer);
        return;
      }
      if (queuedVer && !deliveredVersions.has(queuedVer)) {
        if (canStartAsleep()) beginGhostDeliver(queuedVer, 'update');
        else if (canStartAwake()) beginAwake(queuedVer, false);
      }
      return;
    }

    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.05, rem);
      rem -= s;
      globT += s;

      if (kind === 'news' && newsReading) {
        newsTapT += s;
        if (!newsNoteShown && newsTapT >= NEWS_OPEN_DONE_T) {
          showNewsLine();
        }
        if (newsNoteShown) {
          newsLineTimer += s;
          if (newsLines.length > 1 && newsLineTimer >= NEWS_LINE_SEC) {
            advanceNews();
            if (phase === 'news_vanish') continue;
          }
        }
      }

      if (phase === 'news_deliver') {
        t += s;
        if (!newsFoxReacted && t >= 2.25) {
          newsFoxReacted = true;
          foxReactNews();
        }
        if (!newsLanded && t >= 4.2) {
          newsLanded = true;
          saveNewsPending(version, 'rug');
        }
        if (t >= NEWS_DELIVER_DUR) {
          phase = newsReading ? 'news_read' : 'news_wait';
          t = 0;
        }
        continue;
      }

      if (phase === 'news_wait' || phase === 'news_read') {
        t += s;
        continue;
      }

      if (phase === 'news_vanish') {
        t += s;
        if (t >= NEWS_VANISH_DUR) {
          phase = 'idle';
          kind = 'update';
          t = 0;
        }
        continue;
      }

      if (phase === 'ghost_deliver') {
        t += s;
        const putT = deliverDivert ? 6.9 : 5.0;
        const durT = deliverDivert ? 10.4 : GHOST_DUR;
        if (!deliverDivert && t < 4.8 && !Nest.fox.sleeping() && Nest.fox.state !== 'held' && !Nest.shove.isActive()) {
          selfWoke = true;
        }
        if (!deliverDivert && selfWoke && t >= 4.4 && Nest.fox.state !== 'held' && !Nest.shove.isActive()) {
          beginMeet(5.57);
          continue;
        }
        if (!deliverDivert && willMeet && t >= 4.25 && Nest.fox.sleeping() && !Nest.shove.isActive()) {
          beginMeet(4.25);
          continue;
        }
        if (t >= putT) {
          if (kind === 'news' && !newsLanded) {
            newsLanded = true;
            newsSpot = { ...deliverTarget };
            if (deliverDivert) saveNewsPending(version, 'custom', deliverTarget);
            else saveNewsPending(version, 'hollow');
          } else if (kind === 'update' && !noteShown) {
            noteShown = true;
            if (deliverDivert) updateSpot = { ...deliverTarget };
            Nest.ui.showNote(NOTE_FLOOR, 0);
          }
        }
        if (t >= durT) {
          if (kind === 'news') {
            phase = newsReading ? 'news_read' : 'news_wait';
          } else if (deliverDivert) {
            updateSpot = { ...deliverTarget };
            phase = 'floor_wait';
            scheduleRevisit();
          } else {
            phase = 'hollow_wait';
          }
          t = 0;
        }
        continue;
      }

      if (phase === 'meet') {
        meetRawT += s;
        const ev = evalMeet(meetRawT, meetFirst);
        if (ev.idx !== meetFIdx) {
          meetFIdx = ev.idx;
          if (ev.kick) { sp.sq = ev.kick; sp.v = 0; }
        }
        Nest.stepSpring(sp, s, 16);
        if (Nest.fox.state !== 'held') {
          Nest.fox.x = ev.fx;
          Nest.fox.y = 80 - ev.fh;
          Nest.fox.floor = 80;
          Nest.fox.face = 1;
        }
        if (meetRawT >= meetDur(meetFirst)) {
          saveMetGhost();
          if (kind === 'news') {
            newsSpot = { ...MEET_ENV };
            newsLanded = true;
            saveNewsPending(version, 'meet');
            releaseFoxAt(34, 80, 1, true);
            phase = newsReading ? 'news_read' : 'news_wait';
            t = 0;
          } else {
            updateSpot = { ...MEET_ENV };
            if (!noteShown) {
              noteShown = true;
              Nest.ui.showNote(NOTE_FLOOR, 0);
            }
            Nest.fox.resetSleepFlags();
            Nest.fox.alert = Math.max(Nest.fox.alert || 80, 75);
            phase = 'guard';
            activePlan = buildGuardSeq(36);
            t = 0;
            guardElapsed = 0;
            lastIdx = -1;
            sp.sq = sp.v = 0;
          }
        }
        continue;
      }

      if (phase === 'ghost_flee' && flee) {
        flee.t += s;
        if (flee.t >= flee.dur) {
          flee = null;
          if (kind === 'news') {
            phase = newsReading ? 'news_read' : 'news_wait';
          } else {
            phase = 'floor_wait';
            scheduleRevisit();
          }
          t = 0;
        }
        continue;
      }

      if (phase === 'hollow_wait') {
        if (canStartPickup()) beginPickupHollow();
        continue;
      }

      if (phase === 'floor_wait') {
        if ((Nest.clock || 0) >= nextRevisitAt && canStartRevisit()) {
          beginRevisit();
        }
        continue;
      }

      // 狐狸守信
      t += s;
      if (phase === 'guard') guardElapsed += s;
      const curPlan = activePlan;
      if (!curPlan) continue;
      const idx = curPlan.seq.findIndex((st) => t >= st.t0 && t < st.t1);
      if (idx >= 0 && idx !== lastIdx) {
        lastIdx = idx;
        const st = curPlan.seq[idx];
        if (st.kick) { sp.sq = Math.max(sp.sq, st.kick); sp.v = 0; }
      }
      const activeSt = idx >= 0 ? curPlan.seq[idx] : curPlan.seq[curPlan.seq.length - 1];

      if (phase === 'intro' && activeSt && activeSt.ev === 'dig') {
        const u = clamp((t - activeSt.t0) / activeSt.d, 0, 1);
        digEmitAcc += s;
        if (u < 0.9 && digEmitAcc >= 0.20) {
          digEmitAcc -= 0.20;
          const dk = DEBRIS_KINDS[Math.floor(Math.random() * DEBRIS_KINDS.length)];
          debris.push({
            x: 22,
            y: 72,
            vx: 4 + Math.random() * 12,
            vy: -34 + Math.random() * 14,
            kind: dk,
            age: 0,
          });
        }
      }

      if (kind === 'update' && !noteShown && letterSpot()) {
        noteShown = true;
        Nest.ui.showNote(NOTE_FLOOR, 0);
      }

      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.x += d.vx * s;
        d.y += d.vy * s;
        d.vy += 60 * s;
        d.age += s;
        if (d.age >= 0.9 || d.y >= 84) debris.splice(i, 1);
      }

      Nest.stepSpring(sp, s, 4);

      if (t >= curPlan.dur) {
        if (phase === 'intro' || phase === 'pickup_hollow') {
          phase = 'guard';
          activePlan = buildGuardSeq(updateSpot.x - 9);
          t = 0;
          guardElapsed = 0;
          lastIdx = -1;
        } else if (phase === 'guard') {
          const limit = Nest.force.letterGuardSec != null ? Nest.force.letterGuardSec : GUARD_LIMIT;
          if (guardElapsed >= limit) {
            phase = 'leave';
            activePlan = buildLeaveSeq(updateSpot.x - 9);
            t = 0;
            lastIdx = -1;
          } else {
            t -= curPlan.dur;
            lastIdx = -1;
          }
        } else if (phase === 'leave') {
          const standX = updateSpot.x - 9;
          phase = 'floor_wait';
          activePlan = null;
          t = 0;
          lastIdx = -1;
          releaseFoxAt(standX, 80, 1);
          scheduleRevisit();
        } else if (phase === 'revisit') {
          const endSt = curPlan.seq[curPlan.seq.length - 1];
          phase = 'floor_wait';
          activePlan = null;
          t = 0;
          lastIdx = -1;
          releaseFoxAt(endSt.x1, endSt.y, endSt.flip ? -1 : 1);
          scheduleRevisit();
        }
      }
    }
  }


  const drawables = Nest._letterRender.createRenderer(() => ({
    phase, kind, t, globT,
    newsSpot, updateSpot, newsReading, newsTapT, vanishPaperTop,
    deliverDivert, deliverTarget, flee, meetRawT, meetFirst,
    activePlan, step: currentStep(), debris, sp, ownsFox: ownsFox(),
  }));

  // 更新通知
  const desk = window.desk;
  if (desk) {
    if (desk.onUpdateAvailable) {
      desk.onUpdateAvailable((info) => {
        if (info && info.version) start(info.version);
      });
    }
    if (desk.getPendingUpdate) {
      desk.getPendingUpdate().then((info) => {
        if (info && info.version) start(info.version);
      }).catch(() => {});
    }
  }

  Nest.updateLetter = {
    start,
    startNews,
    checkNewsOnStart,
    openLetter,
    advanceNews,
    onNoteClick,
    onFoxPickedUp,
    yieldForShow,
    hitLetter,
    letterSpot,
    cancel: clearLetter,
    isActive: hasLetter,
    hasLetter,
    ownsFox,
    ghostBusy,
    isMeeting,
    canGrabFox,
    hasHollowLetter,
    kind: () => kind,
    phase: () => phase,
    isReadingNews: () => newsReading,
    isNewsNoteShown: () => newsNoteShown,
    newsTapTime: () => newsTapT,
    newsLineIndex: () => newsLineIdx,
    hasMetGhost: () => metGhost,
    resetMetGhost: () => { metGhost = false; meetStore.save({ met: false }); },
    update,
    drawables,
  };
})();
