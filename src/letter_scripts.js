(() => {
  const { clamp, lerp, easeIO, rnd, compileSeq } = Nest;

  const NOTE_FLOOR = '有新的信，点开看看。';
  const NOTE_OPEN = '有新版本了，点现在更新。';

  const RUG_ENV = { x: 67, y: 75 };
  const NEWS_RUG_ENV = { x: 68, y: 74 };
  const HOLLOW_ENV = { x: 30, y: 83 };
  const MEET_ENV = { x: 45, y: 79 };
  const DIVERT_CANDIDATES = [
    { x: 63, y: 79 },
    { x: 54, y: 79 },
    { x: 72, y: 79 },
    { x: 46, y: 79 },
    { x: 63, y: 74 },
    { x: 54, y: 74 },
    { x: 72, y: 74 },
    { x: 80, y: 79 },
  ];

  const RUG_STARS = [[65, 71, 0.0], [74, 72, 0.7], [70, 69, 1.4], [76, 76, 2.1]];
  const NEWS_RUG_STARS = [[66, 74, 0.0], [76, 76, 0.9], [71, 72, 1.8]];
  const HOLLOW_STARS = [[28, 81, 0.0], [39, 84, 0.9], [33, 80, 1.8]];
  const MEET_STARS = [[43, 76, 0.0], [52, 79, 0.9]];

  const DEBRIS_KINDS = ['petal_0', 'petal_1', 'crumb_0', 'dust', 'fur_0'];
  const GUARD_LIMIT = 30.0;
  const GHOST_DUR = 10.6;
  const NEWS_DELIVER_DUR = 7.5;
  const NEWS_OPEN_DONE_T = 1.95;
  const NEWS_LINE_SEC = 5.0;
  const NEWS_VANISH_DUR = 0.85;

  const envSprite = (k) => (k === 'news' ? Nest.img.letter_news : Nest.img.letter_pink);

  const mkStep = (n, d, x0, x1, y = 80, h = 0, flip = false, kick = 0, ev = null, extra = null) => ({
    n, d, x0, x1, y, h, flip, kick, ev, ...(extra || {}),
  });

  function addWalk(seq, sx, sy, tx, ty, h = 3, stepDur = 0.30, ev = null, back = false) {
    const dist = Math.hypot(tx - sx, ty - sy);
    const hops = Math.max(1, Math.min(5, Math.round(dist / 10)));
    const flip = tx < sx;
    for (let i = 0; i < hops; i++) {
      const k0 = i / hops, k1 = (i + 1) / hops;
      seq.push(mkStep(
        i % 2 ? 'fox_walk_1' : 'fox_walk_2',
        stepDur,
        Math.round(sx + (tx - sx) * k0),
        Math.round(sx + (tx - sx) * k1),
        Math.round(sy + (ty - sy) * k1),
        h,
        flip,
        i ? 0.10 : 0,
        ev,
        back ? { back: true, backSpan: [sx, tx] } : null,
      ));
    }
  }

  function buildIntroSeq(startX, startY, skipWalk) {
    const seq = [];
    if (!skipWalk) {
      const walkFlip = 40 < startX;
      seq.push(mkStep('fox_sit_0', 0.35, startX, startX, startY, 0, walkFlip));
      addWalk(seq, startX, startY, 40, 80, 3, 0.30, null);
    } else {
      seq.push(
        mkStep('fox_sit_0', 0.50, 58, 58, 80),
        mkStep('fox_walk_2', 0.30, 58, 49, 80, 3, true),
        mkStep('fox_walk_1', 0.30, 49, 40, 80, 3, true, 0.10),
      );
    }
    seq.push(
      mkStep('fox_sit_0', 0.30, 40, 40, 80, 0, true, 0.12),
      mkStep('fox_happy_1', 0.42, 40, 24, 80, 6, true),
      mkStep('fox_sit_0', 0.20, 24, 24, 80, 0, true, 0.22),
      mkStep('DIG', 2.40, 24, 24, 80, 0, true, 0, 'dig'),
      mkStep('fox_shock_1', 0.35, 24, 24, 80, 0, true, 0.20, 'pop'),
      mkStep('fox_happy_1', 0.42, 24, 41, 80, 6, false, 0, 'carry'),
      mkStep('fox_sit_0', 0.50, 41, 41, 80, 0, false, 0.15, 'carry'),
      mkStep('fox_sit_0', 0.30, 41, 41, 80, 0, false, 0, 'carry'),
      mkStep('fox_walk_2', 0.32, 41, 49, 80, 3, false, 0.10, 'carry'),
      mkStep('fox_walk_1', 0.32, 49, 57, 80, 3, false, 0.10, 'carry'),
      mkStep('fox_sit_0', 0.25, 58, 58, 80, 0, false, 0.15, 'carry'),
      mkStep('fox_sniff_2', 0.50, 58, 58, 80, 0, false, 0, 'drop'),
      mkStep('fox_sit_0', 0.60, 58, 58, 80, 0, false, 0.10, 'floor'),
    );
    return compileSeq(seq);
  }

  // 捡信
  function buildPickupHollowSeq(startX, startY) {
    const seq = [];
    if (Math.hypot(startX - 39, startY - 80) > 3) {
      seq.push(mkStep('fox_sit_0', 0.25, startX, startX, startY, 0, 39 < startX, 0, 'hollow'));
      addWalk(seq, startX, startY, 39, 80, 3, 0.30, 'hollow');
    }
    seq.push(
      mkStep('fox_sit_0', 0.25, 39, 39, 80, 0, true, 0.10, 'hollow'),
      mkStep('fox_shock_1', 0.35, 39, 39, 80, 0, true, 0.18, 'hollow_pop'),
      mkStep('fox_sniff_2', 0.45, 39, 39, 80, 0, true, 0, 'hollow'),
      mkStep('fox_sit_0', 0.25, 41, 41, 80, 0, false, 0.12, 'carry'),
      mkStep('fox_walk_2', 0.32, 41, 49, 80, 3, false, 0.10, 'carry'),
      mkStep('fox_walk_1', 0.32, 49, 57, 80, 3, false, 0.10, 'carry'),
      mkStep('fox_sit_0', 0.25, 58, 58, 80, 0, false, 0.15, 'carry'),
      mkStep('fox_sniff_2', 0.50, 58, 58, 80, 0, false, 0, 'drop'),
      mkStep('fox_sit_0', 0.60, 58, 58, 80, 0, false, 0.10, 'floor'),
    );
    return compileSeq(seq);
  }

  function buildGuardSeq(standX) {
    return compileSeq([
      mkStep('fox_sit_0', 0.90, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_sit_1', 0.12, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_sit_0', 0.50, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_push_1', 0.40, standX, standX, 80, 0, false, 0, 'pat'),
      mkStep('fox_sit_0', 0.50, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_ear_0', 0.20, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_sit_0', 0.80, standX, standX, 80, 0, false, 0, 'floor'),
    ]);
  }

  function buildLeaveSeq(standX) {
    return compileSeq([
      mkStep('fox_drowsy_2', 0.35, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('YAWN', 1.50, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_sit_1', 0.15, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_sit_0', 0.40, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_stretch_0', 0.25, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_stretch_1', 0.55, standX, standX, 80, 0, false, 0, 'floor'),
      mkStep('fox_stretch_2', 0.25, standX, standX, 80, 0, false, 0, 'floor'),
    ]);
  }

  function buildRevisitSeq(startX, startY, spot) {
    const fromRight = startX >= spot.x - 1;
    const standX = clamp(fromRight ? spot.x + 16 : spot.x - 9, 16, 102);
    const flip = fromRight;
    const awayX = clamp(fromRight ? spot.x - 19 : spot.x + 23, 18, 96);
    const seq = [];
    if (Math.hypot(startX - standX, startY - 80) > 3) {
      addWalk(seq, startX, startY, standX, 80, 3, 0.30, 'floor');
    }
    seq.push(
      mkStep('fox_sit_0', 0.35, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_sniff_2', 0.45, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_push_1', 0.30, standX, standX, 80, 0, flip, 0, 'pat'),
      mkStep('fox_sit_0', 0.18, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_push_1', 0.30, standX, standX, 80, 0, flip, 0, 'pat'),
      mkStep('fox_sit_0', 0.25, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_sit_2', 0.90, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_ear_1', 0.20, standX, standX, 80, 0, flip, 0, 'floor'),
      mkStep('fox_sit_2', 0.40, standX, standX, 80, 0, flip, 0, 'floor'),
    );
    addWalk(seq, standX, 80, awayX, 80, 5, 0.30, 'floor', true);
    seq.push(mkStep('fox_sit_0', 0.80, awayX, awayX, 80, 0, awayX < standX, 0, 'floor'));
    return compileSeq(seq);
  }

  // 碰面剧本
  const MEET_FIRST_F = [
    [0, 'SL', 23, 23, 0, 1, 0], [4.25, 'sleep_ear', 23, 23, 0, 1, 0], [4.4, 'SL', 23, 23, 0, 1, 0],
    [4.55, 'sleep_ear', 23, 23, 0, 1, 0], [4.7, 'wake_0', 23, 23, 0, 1, 0.1], [5.2, 'drowsy_2', 23, 23, 0, 1, 0.06],
    [5.45, 'sit_1', 23, 23, 0, 1, 0], [5.57, 'sit_0', 23, 23, 0, 1, 0],
    [6.2, 'shock_puff_0', 23, 20, 5, 0.28, 0], [6.48, 'shock_puff_1', 20, 20, 0, 1, 0.2],
    [7.15, 'sit_0', 20, 20, 0, 1, 0.08], [7.5, 'ear_0', 20, 20, 0, 1, 0], [7.7, 'sit_0', 20, 20, 0, 1, 0],
    [8.35, 'sit_1', 20, 20, 0, 1, 0], [8.47, 'sit_0', 20, 20, 0, 1, 0],
    [9.0, 'walk_2', 20, 27, 3, 0.28, 0], [9.28, 'walk_1', 27, 33, 3, 0.28, 0.1],
    [9.56, 'sniff_0', 33, 33, 0, 1, 0.12], [9.85, 'sniff_2', 33, 33, 0, 1, 0],
    [10.15, 'sniff_0', 33, 33, 0, 1, 0], [10.35, 'sniff_2', 33, 33, 0, 1, 0], [10.75, 'sit_0', 33, 33, 0, 1, 0],
    [11.15, 'happy_1', 33, 33, 5, 0.34, 0], [11.49, 'happy_0', 33, 33, 0, 1, 0.16],
    [11.75, 'happy_1', 33, 33, 5, 0.34, 0], [12.09, 'happy_0', 33, 33, 0, 1, 0.16],
    [12.45, 'sniff_0', 33, 33, 0, 1, 0], [12.65, 'sniff_2', 33, 34, 0, 0.2, 0],
    [13.15, 'happy_0', 34, 34, 0, 1, 0.08], [13.7, 'sit_2', 34, 34, 0, 1, 0],
    [15.6, 'sit_0', 34, 34, 0, 1, 0], [15.85, 'sniff_2', 34, 34, 0, 1, 0], [16.4, 'sit_0', 34, 34, 0, 1, 0],
  ];
  const MEET_AGAIN_F = [
    [0, 'SL', 23, 23, 0, 1, 0], [4.25, 'sleep_ear', 23, 23, 0, 1, 0], [4.4, 'SL', 23, 23, 0, 1, 0],
    [4.55, 'sleep_ear', 23, 23, 0, 1, 0], [4.7, 'wake_0', 23, 23, 0, 1, 0.1], [5.2, 'drowsy_2', 23, 23, 0, 1, 0.06],
    [5.45, 'sit_1', 23, 23, 0, 1, 0], [5.57, 'sit_0', 23, 23, 0, 1, 0],
    [5.85, 'ear_0', 23, 23, 0, 1, 0.06], [6.05, 'happy_0', 23, 23, 0, 1, 0.1],
    [6.5, 'walk_2', 23, 28, 3, 0.28, 0], [6.78, 'walk_1', 28, 33, 3, 0.28, 0.1], [7.06, 'sit_0', 33, 33, 0, 1, 0.14],
    [11.15, 'happy_1', 33, 33, 5, 0.34, 0], [11.49, 'happy_0', 33, 33, 0, 1, 0.16],
    [11.75, 'happy_1', 33, 33, 5, 0.34, 0], [12.09, 'happy_0', 33, 33, 0, 1, 0.16],
    [12.45, 'sniff_0', 33, 33, 0, 1, 0], [12.65, 'sniff_2', 33, 34, 0, 0.2, 0],
    [13.15, 'happy_0', 34, 34, 0, 1, 0.08], [13.7, 'sit_2', 34, 34, 0, 1, 0],
    [15.6, 'sit_0', 34, 34, 0, 1, 0], [15.85, 'sniff_2', 34, 34, 0, 1, 0], [16.4, 'sit_0', 34, 34, 0, 1, 0],
  ];

  const tri = (t, a, b, h) => (t > a && t < b ? h * Math.sin((Math.PI * (t - a)) / (b - a)) : 0);

  function meetScriptTime(rawT, meetFirst) {
    if (meetFirst) return rawT;
    return rawT < 7.2 ? rawT : rawT + 3.6;
  }

  function meetDur(meetFirst) {
    return meetFirst ? 16.8 : 13.2;
  }

  function evalMeet(rawT, meetFirst) {
    const mt = meetScriptTime(rawT, meetFirst);
    const bob = Math.floor(mt / 0.5) % 2;
    const list = meetFirst ? MEET_FIRST_F : MEET_AGAIN_F;
    let idx = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i][0] <= mt + 1e-6) idx = i;
      else break;
    }
    const j = list[idx];
    const u = clamp((mt - j[0]) / j[5], 0, 1);
    let foxPose = j[1];
    if (foxPose === 'SL') {
      const ph = (mt % 3.2) / 3.2;
      foxPose = ph > 0.08 && ph < 0.48 ? 'sleep_1' : 'sleep_0';
    }
    const fx = Math.round(lerp(j[2], j[3], u));
    const fh = j[4] ? Math.round(j[4] * Math.sin(Math.PI * u)) : 0;

    let gh = null, env = null, gKey = 'ghost', clipBox = false, envBehind = false;
    if (mt > 0.55 && mt < 1.5) {
      const u0 = Math.min(1, (mt - 0.55) / 0.35);
      const y = 42 + Math.round(12 * (1 - u0)) - (u0 >= 1 ? bob : 0);
      gh = [86, y];
      env = [85, y + 6];
      clipBox = true;
    } else if (mt >= 1.5 && mt < 4.4) {
      const u0 = easeIO((mt - 1.5) / 2.9);
      const sw = (u0 > 0.05 && u0 < 0.95) ? [0, 1, 0, -1][Math.floor(mt / 0.24) % 4] : 0;
      gh = [Math.round(lerp(86, 35, u0)), Math.round(lerp(42, 67, u0) - 5 * Math.sin(Math.PI * u0)) + bob];
      env = [gh[0] - 1 + sw, gh[1] + 6];
      gKey = 'ghost_side';
    } else if (mt >= 4.4 && mt < 6.2) {
      const y = Math.round(lerp(67, 70, easeIO((mt - 4.4) / 0.4)));
      if (!meetFirst && mt > 5.7) {
        const wv = [0, -1, -1, 0, 1, 1][Math.floor((mt - 5.7) / 0.08) % 6];
        gh = [35 + wv, y];
        env = [34 + wv, y + 6];
        gKey = 'ghost_happy';
      } else {
        gh = [35, y];
        env = [34, y + 6];
        gKey = 'ghost_side';
      }
    } else if (meetFirst && mt >= 6.2 && mt < 6.6) {
      const u0 = (mt - 6.2) / 0.4;
      gh = [Math.round(lerp(35, 46, easeIO(u0))), Math.round(lerp(70, 72, u0) - 9 * Math.sin(Math.PI * u0))];
      env = [gh[0] - 1, gh[1] + Math.round(lerp(6, 1, u0))];
      gKey = 'ghost';
    } else if (meetFirst && mt >= 6.6 && mt < 10.8) {
      let r = 0;
      for (const [a, b] of [[7.95, 8.6], [10.2, 10.81]]) {
        if (mt > a && mt < b) {
          r = (mt < b - 0.15 || b > 10) ? Math.min(3, Math.round((mt - a) / 0.05)) : Math.max(0, Math.round((b - mt) / 0.05));
        }
      }
      const s = (mt > 6.65 && mt < 7.35) ? [0, 1, 0, -1][Math.floor(mt / 0.07) % 4] : 0;
      gh = [46 + s, 72 - r];
      env = [45 + s, 73];
      gKey = 'ghost_side';
    } else if (!meetFirst && mt >= 6.2 && mt < 7.3) {
      const u0 = easeIO((mt - 6.2) / 0.5);
      gh = [Math.round(lerp(35, 46, u0)), Math.round(70 - 4 * Math.sin(Math.PI * u0))];
      env = [gh[0] - 1, gh[1] + Math.round(lerp(6, 3, u0))];
      gKey = mt < 6.7 ? 'ghost_happy' : 'ghost_side';
    } else if (mt >= 10.8) {
      envBehind = true;
      const uDrop = Math.min(1, (mt - 10.8) / 0.25);
      env = [45, Math.round(lerp(73, 79, uDrop * uDrop))];
      if (mt < 11.15) {
        gh = [46, Math.round(lerp(69, 70, (mt - 10.8) / 0.35))];
        gKey = 'ghost_side';
      } else if (mt < 12.45) {
        gh = [46, 70 - Math.round(tri(mt, 11.15, 11.49, 4) + tri(mt, 11.75, 12.09, 4))];
        gKey = 'ghost_happy';
      } else if (mt < 13.15) {
        gh = [46 - Math.round(3 * Math.min(1, (mt - 12.45) / 0.2)), 70];
        gKey = 'ghost_side';
      } else if (mt < 13.7) {
        gh = [46 + [0, -1, -1, 0, 1, 1][Math.floor((mt - 13.15) / 0.09) % 6], 69];
        gKey = 'ghost_happy';
      } else if (mt < 15.3) {
        const u0 = easeIO((mt - 13.7) / 1.6);
        gh = [Math.round(lerp(46, 86, u0)), Math.round(lerp(69, 50, u0) - 8 * Math.sin(Math.PI * u0)) + bob];
        gKey = 'ghost';
      } else if (mt < 15.7) {
        gh = [86, 50 + (mt - 15.3) * 24];
        gKey = 'ghost';
        clipBox = true;
      }
    }

    const fxList = [];
    if (meetFirst) {
      if (mt > 6.2 && mt < 6.85) fxList.push(['exclaim', 21, 56]);
      if (mt > 6.4 && mt < 7.05) fxList.push(['exclaim', 48, 61]);
    }
    for (const a of [11.49, 12.09]) {
      if (mt > a && mt < a + 0.45) {
        const z = Math.round((mt - a) * 10);
        fxList.push(['star_gold', 39 - Math.floor(z / 2), 66 - z], ['star_pale', 51 + Math.floor(z / 2), 67 - z]);
      }
    }
    if (mt > 12.7 && mt < 13.15) fxList.push(['star_gold', 41, 65 - Math.round((mt - 12.7) * 5)]);
    if (mt > 14) {
      const st = [[43, 76, 0], [52, 79, 0.9]];
      for (let k = 0; k < st.length; k++) {
        const q = (mt + st[k][2]) % 2.0;
        if (q < 0.5) fxList.push([k ? 'star_pale' : 'star_gold', st[k][0], st[k][1] - Math.round(q * 2)]);
      }
    }

    return { mt, idx, kick: j[6], foxPose, fx, fh, gh, env, gKey, clipBox, envBehind, fxList };
  }


  function newsPaperTop(spot, tapT) {
    const bot = spot.y + 5;
    const u = easeIO((tapT - 0.50) / 0.75);
    let top = Math.round((bot - 4) + ((bot - 15) - (bot - 4)) * u);
    if (tapT > 2.20) top += Math.round(0.7 * Math.sin((tapT - 2.20) * 2.6));
    if (tapT >= 1.90 && tapT < 2.02) top += 1;
    return top;
  }


  function starsForSpot(spot) {
    if (spot.x === HOLLOW_ENV.x && spot.y === HOLLOW_ENV.y) return HOLLOW_STARS;
    if (spot.x === MEET_ENV.x && spot.y === MEET_ENV.y) return MEET_STARS;
    if (spot.x === NEWS_RUG_ENV.x && spot.y === NEWS_RUG_ENV.y) return NEWS_RUG_STARS;
    if (spot.x === RUG_ENV.x && spot.y === RUG_ENV.y) return RUG_STARS;
    return [[spot.x - 2, spot.y - 2, 0.0], [spot.x + 7, spot.y, 0.9]];
  }


  Nest._letterScripts = {
    envSprite,
    NOTE_FLOOR, NOTE_OPEN,
    RUG_ENV, NEWS_RUG_ENV, HOLLOW_ENV, MEET_ENV, DIVERT_CANDIDATES,
    RUG_STARS, NEWS_RUG_STARS, HOLLOW_STARS, MEET_STARS,
    DEBRIS_KINDS, GUARD_LIMIT, GHOST_DUR, NEWS_DELIVER_DUR, NEWS_OPEN_DONE_T, NEWS_LINE_SEC, NEWS_VANISH_DUR,
    buildIntroSeq, buildPickupHollowSeq, buildGuardSeq, buildLeaveSeq, buildRevisitSeq,
    meetScriptTime, meetDur, evalMeet, newsPaperTop, starsForSpot,
  };
})();
