(() => {
  const { clamp, lerp, easeIO, compileSeq } = Nest;

  const TABS = [
    { id: 'food',  label: '食物', tip: '食物。' },
    { id: 'sound', label: '乐器', tip: '乐器。' },
    { id: 'find',  label: '玩具', tip: '玩具。' },
    { id: 'note',  label: '杂物', tip: '杂物。' },
    { id: 'plant', label: '植物', tip: '植物。' },
  ];

  const ITEMS = [
    {
      id: 'cocoa',
      cat: 'food',
      name: '红茶',
      placeable: true,
      slotIcon: 'cocoa_2_o',
      desc: '刚泡好，凑太近会糊一脸热气。',
    },
    {
      id: 'cookie',
      cat: 'food',
      name: '饼干',
      placeable: true,
      slotIcon: 'plate_3_o',
      desc: '巧克力豆总是先被挑走。',
    },
    {
      id: 'lemoncake',
      cat: 'food',
      name: '柠檬蛋糕',
      placeable: true,
      slotIcon: 'lemoncake_2_o',
      desc: '酸得眯眼，还是会吃完。',
    },
    {
      id: 'pudding',
      cat: 'food',
      name: '布丁',
      placeable: true,
      slotIcon: 'pudding_2_o',
      desc: '走路要轻，它会跟着晃。',
    },
    {
      id: 'apple',
      cat: 'food',
      name: '苹果',
      placeable: false,
      giftFind: true,
      slotIcon: 'apple',
      desc: '很脆。',
    },
    {
      id: 'gramo',
      cat: 'sound',
      name: '留声机',
      placeable: true,
      slotIcon: 'curio_gramo',
      desc: '旧是旧了点，唱歌很卖力。',
    },
    {
      id: 'bell',
      cat: 'sound',
      name: '铃铛',
      placeable: false,
      giftFind: true,
      slotIcon: 'bell_o',
      desc: '一碰就响。',
    },
    {
      id: 'feather',
      cat: 'find',
      name: '羽毛',
      placeable: false,
      giftFind: true,
      slotIcon: 'feather',
      desc: '不知道谁掉的，闻了会打喷嚏。',
    },
    {
      id: 'star',
      cat: 'find',
      name: '星星',
      placeable: false,
      giftFind: true,
      slotIcon: 'star',
      desc: '捡到的时候还是热的。',
    },
    {
      id: 'sparkles',
      cat: 'find',
      name: '亮片',
      placeable: false,
      giftFind: true,
      slotIcon: 'sparkles',
      desc: '沾上要好几天才掉干净。',
    },
    {
      id: 'book',
      cat: 'note',
      name: '笔记本',
      placeable: true,
      slotIcon: 'book_closed',
      desc: '偷看会被发现的。',
    },
    {
      id: 'camera',
      cat: 'note',
      name: '相机',
      placeable: true,
      slotIcon: 'camera',
      desc: '拍十张有八张是尾巴。',
    },
    {
      id: 'plant_fern',
      cat: 'plant',
      name: '红陶盆',
      placeable: true,
      slotIcon: 'plant_fern',
      desc: '最早搬进来的一盆。',
    },
    {
      id: 'plant_sprout',
      cat: 'plant',
      name: '小绿芽',
      placeable: true,
      slotIcon: 'plant_sprout',
      desc: '刚发芽。',
    },
    {
      id: 'plant_bush',
      cat: 'plant',
      name: '奶白盆',
      placeable: true,
      slotIcon: 'plant_bush',
      desc: '水浇多了会歪。',
    },
    {
      id: 'plant_tall',
      cat: 'plant',
      name: '高脚盆',
      placeable: true,
      slotIcon: 'plant_tall',
      desc: '晒太阳最积极。',
    },
  ];
  const ITEM_BY_ID = Object.fromEntries(ITEMS.map((it) => [it.id, it]));


  const mkStep = (n, d, k = 0, x0 = 22, x1 = x0, flip = false, fx = [], hop = 0) => ({ n, d, k, x0, x1, flip, fx, hop });
  const sumDur = (steps) => steps.reduce((s, q) => s + q.d, 0);
  const bump = (t, t0, d, h) => (t >= t0 && t < t0 + d ? Math.round(h * Math.sin((Math.PI * (t - t0)) / d)) : 0);

  function hopSteps(a, b, n, h = 4, d = 0.30) {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(mkStep(
        i % 2 === 0 ? 'fox_walk_2' : 'fox_walk_1',
        d,
        i ? 0.08 : 0,
        a + ((b - a) * i) / n,
        a + ((b - a) * (i + 1)) / n,
        b < a,
        [],
        h,
      ));
    }
    return out;
  }


  // 空台动作
  function buildGreet() {
    const seq = [];
    for (let i = 0; i < 3; i++) {
      seq.push(mkStep('fox_walk_2', 0.34, i ? 0.14 : 0, 1 + i * 7, 8 + i * 7, false, [], 4));
      seq.push(mkStep('fox_walk_1', 0.08, 0.16, 8 + i * 7, 8 + i * 7, false, [['dust', 4 + i * 7, 25]], 0));
    }
    seq.push(
      mkStep('fox_walk_2', 0.30, 0, 22, 22, false, [], 2),
      mkStep('fox_sit_0', 0.60, 0.20),
      mkStep('fox_bow', 0.70, 0.12),
      mkStep('fox_sit_1', 0.25),
      mkStep('fox_sit_0', 1.00, 0.10, 22, 22, false, [['heart', 27, 9]]),
      mkStep('fox_sit_0', 0.80),
    );
    return seq;
  }

  function buildChaseTail() {
    const seq = [mkStep('fox_snub', 0.70, 0.08, 22, 22, false, [['exclaim', 14, 8]])];
    for (let i = 0; i < 3; i++) {
      seq.push(
        mkStep('fox_walk_1', 0.22, 0.12, 23, 23, true, [['dust', 16, 25]], 2),
        mkStep('fox_walk_2', 0.22, 0.12, 21, 21, false, [['dust', 28, 25]], 2),
      );
    }
    seq.push(
      mkStep('fox_sit_1', 0.90, 0.18, 22, 22, false, [['dots', 26, 8]]),
      mkStep('fox_sit_0', 0.80),
    );
    return seq;
  }

  function buildSpotlight() {
    return [
      mkStep('fox_sit_2', 0.60, 0.06),
      mkStep('fox_sit_2', 0.80, 0, 22, 22, false, [['star_pale', 26, 6]]),
      mkStep('fox_ear_1', 0.25, 0, 22, 22, false, [['star_pale', 27, 9]]),
      mkStep('fox_sit_2', 0.90, 0, 22, 22, false, [['star_pale', 28, 12]]),
      mkStep('fox_sit_1', 0.14),
      mkStep('fox_sit_0', 0.80, 0.06),
    ];
  }

  function buildStretch() {
    return [
      mkStep('fox_stretch_0', 0.50, 0.10),
      mkStep('fox_stretch_1', 0.50),
      mkStep('fox_stretch_2', 0.90),
      mkStep('fox_sit_0', 0.60, 0.20, 22, 22, false, [['fur_0', 18, 17], ['fur_1', 27, 16]]),
      mkStep('fox_sit_0', 0.80),
    ];
  }

  // 物件演出
  function buildItemShow(id, g) {
    const { sctx, SW, SH, put, emo, steam, getFeatherRot90, drawStarCircle } = g;
    if (id === 'gramo') {
      const st = [
        mkStep('fox_sit_0', 0.7, 0, 11),
        mkStep('fox_ear_0', 0.2, 0, 11),
        mkStep('fox_sit_0', 0.3, 0, 11),
        mkStep('fox_shock_0', 0.22, 0, 11, 10, false, [], 3),
        mkStep('fox_shock_1', 0.4, 0.16, 10),
        mkStep('fox_sit_2', 0.5, 0.06, 10),
      ];
      for (let i = 0; i < 3; i++) {
        st.push(mkStep('fox_hum_0', 0.50, 0, 10), mkStep('fox_hum_1', 0.50, 0, 10));
      }
      st.push(
        mkStep('fox_happy_1', 0.34, 0.08, 10, 10, false, [], 4),
        mkStep('fox_happy_0', 0.16, 0.14, 10),
        mkStep('fox_happy_1', 0.34, 0, 10, 10, false, [], 4),
        mkStep('fox_happy_0', 0.3, 0.14, 10),
        mkStep('fox_sit_0', 0.7, 0.05, 10),
      );
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 10,
        drawItem(t, top) {
          if (top) {
            for (let k = 0; k < 7; k++) {
              const q = t - 1.25 - k * 0.62;
              if (q > 0 && q < 1.1) {
                put(Nest.img.fx_note, 21 - q * 9 - (k % 2) * 2, 6 - q * 3 + (Math.floor(q * 5) % 2), q < 0.85 ? 1 : 0.5);
              }
            }
            emo('heart', 13, 8, t, T - 0.75, 0.7, 3);
            return;
          }
          const b = t > 1.2 && t < T - 0.6 ? Math.floor((t - 1.2) / 0.5) % 2 : 0;
          const g = Nest.gramo ? Nest.gramo.frame(b ? Math.floor(t * 6) : 0, !!b) : Nest.img.gramophone;
          put(g, 21, 3);
        },
      };
    }

    if (id === 'book') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 16),
        mkStep('fox_sniff_0', 0.3, 0, 16),
        mkStep('fox_sniff_2', 0.5, 0, 16, 18),
        mkStep('fox_push_1', 0.3, 0, 18),
        mkStep('fox_sit_0', 0.35, 0.1, 18),
        mkStep('fox_ear_0', 0.18, 0, 18),
        mkStep('fox_sit_0', 0.3, 0, 18),
      ];
      const O = sumDur(st.slice(0, 4));
      const W0 = sumDur(st);
      for (let i = 0; i < 6; i++) {
        st.push(mkStep('fox_write_0', 0.22, 0, 18), mkStep('fox_write_1', 0.22, 0, 18));
      }
      const W1 = sumDur(st);
      st.push(
        mkStep('fox_sit_2', 0.5, 0.06, 18),
        mkStep('fox_happy_0', 0.9, 0.1, 18),
        mkStep('fox_sit_0', 0.5, 0.04, 18),
      );
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 18,
        drawItem(t, top) {
          if (top) {
            emo('heart', 30, 15, t, W1 + 0.15, 1.0, 6);
            return;
          }
          if (t < O) {
            put(Nest.img.book_closed, 27, 21);
          } else {
            const y = 21 - bump(t, O, 0.24, 3);
            const n = t > W0 ? clamp(Math.floor((t - W0) / 0.44), 0, 6) : 0;
            put(Nest.img[n ? `book_heart_${n}` : 'book_open'], 27, y);
          }
        },
      };
    }

    if (id === 'camera') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 14),
        mkStep('fox_sniff_0', 0.3, 0, 14),
        mkStep('fox_sniff_2', 0.3, 0, 14, 18),
        mkStep('fox_ear_0', 0.2, 0, 18),
        mkStep('fox_sniff_2', 0.5, 0, 18),
      ];
      const F = 1.9;
      const P = F + 0.95;
      st.push(
        mkStep('fox_shock_0', 0.24, 0, 18, 14, false, [], 4),
        mkStep('fox_shock_1', 0.5, 0.18, 14),
        mkStep('fox_sit_1', 0.14, 0, 14),
        mkStep('fox_sit_0', 0.14, 0, 14),
        mkStep('fox_sit_1', 0.14, 0, 14),
        mkStep('fox_sit_2', 1.0, 0, 14),
        mkStep('fox_sniff_0', 0.3, 0, 14, 16),
        mkStep('fox_sniff_2', 0.8, 0, 16),
        mkStep('fox_happy_0', 0.9, 0.1, 16),
        mkStep('fox_sit_0', 0.5, 0.04, 16),
      );
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 16,
        drawItem(t, top) {
          if (top) {
            if (t >= F && t < F + 0.2) {
              const fl = Nest.img[t < F + 0.1 ? 'cam_flash_0' : 'cam_flash_1'];
              if (fl) put(fl, 33 - Math.floor(fl.width / 2), 23 - Math.floor(fl.height / 2));
              sctx.fillStyle = `rgba(255,246,220,${t < F + 0.08 ? 0.45 : 0.18})`;
              sctx.fillRect(0, 0, SW, SH);
            }
            emo('heart', 22, 8, t, T - 1.35, 0.8, 3);
            return;
          }
          if (t > P) {
            const q = t - P;
            const ph = Nest.img.polaroid;
            if (q < 0.5) put(ph, 31, 21 - Math.round(5 * easeIO(q / 0.5)));
            else if (q < 0.85) put(ph, 31, 16);
            else if (q < 1.2) {
              const u = (q - 0.85) / 0.35;
              put(ph, lerp(31, 24, u), lerp(16, 22, u * u) - 3 * Math.sin(Math.PI * u));
            } else {
              put(ph, 24, 22 - bump(q, 1.2, 0.16, 1));
            }
          }
          put(Nest.img.camera, 30, 21 - bump(t, F, 0.16, 1) - bump(t, P, 0.16, 1));
        },
      };
    }

    if (id === 'feather') {
      const F = 2.0;
      const st = [
        mkStep('fox_sit_0', 0.5, 0, 16),
        mkStep('fox_sniff_0', 0.3, 0, 16),
        mkStep('fox_sniff_2', 0.5, 0, 17),
        mkStep('fox_sit_1', 0.2, 0, 17),
        mkStep('fox_sneeze_0', 0.5, 0, 17),
        mkStep('fox_sneeze_1', 0.35, 0.14, 18),
        mkStep('fox_sit_1', 0.25, 0, 17),
        mkStep('fox_sit_2', 1.9, 0, 17),
        mkStep('fox_sit_0', 0.4, 0, 17),
        mkStep('fox_sniff_2', 0.7, 0, 17),
      ];
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top) {
          if (top) return;
          const fe = Nest.img.feather;
          if (!fe) return;
          if (t < F) {
            const dy = t >= 1.0 && t < 1.3 ? Math.floor(t * 6) % 2 : 0;
            put(fe, 28, 17 + dy);
            return;
          }
          const q = t - F;
          if (q < 0.45) {
            const u = 1 - (1 - q / 0.45) ** 2;
            const g = q > 0.1 ? (getFeatherRot90() || fe) : fe;
            put(g, lerp(28, 33, u), lerp(17, 4, u));
            return;
          }
          const u = Math.min(1, (q - 0.45) / 1.85);
          const flip = u <= 0.85 && Math.floor(u * 6) % 2 === 1;
          put(fe, lerp(34, 28, easeIO(u)) + 4 * Math.sin(u * Math.PI * 3) * (1 - u), lerp(4, 17, u), 1, flip);
        },
      };
    }

    if (id === 'star') {
      const st = [
        mkStep('fox_sit_2', 0.9, 0, 19),
        mkStep('fox_happy_1', 0.36, 0.1, 19, 21, false, [], 5),
        mkStep('fox_sit_2', 0.5, 0.14, 21),
        mkStep('fox_happy_1', 0.4, 0.1, 21, 23, false, [], 7),
        mkStep('fox_happy_0', 0.2, 0.16, 23),
        mkStep('fox_sit_1', 0.5, 0, 23),
        mkStep('fox_sit_0', 0.5, 0, 23),
        mkStep('fox_sit_1', 1.3, 0.03, 23),
        mkStep('fox_happy_0', 0.8, 0.06, 23),
        mkStep('fox_sit_0', 0.5, 0, 23),
      ];
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 23,
        drawItem(t, top) {
          if (!top) return;
          const b = Math.floor(t / 0.5) % 2;
          let x, y;
          if (t < 0.9) { x = 26; y = 7 + b; }
          else if (t < 1.76) { const u = easeIO((t - 0.9) / 0.3); x = lerp(26, 28, u); y = lerp(7, 4, u) + b; }
          else if (t < 2.3) { const u = easeIO((t - 1.76) / 0.25); x = 28; y = lerp(4, 1, u); }
          else if (t < 3.3) { const u = (t - 2.3) / 1.0; x = lerp(28, 30, u) + 2 * Math.sin(u * 6.28) * (1 - u); y = lerp(1, 13, easeIO(u)); }
          else if (t < 4.62) { x = 30; y = 13; }
          else { const u = easeIO((t - 4.62) / 0.7); x = lerp(30, 31, u); y = lerp(13, 7, u); }
          const k = t > 3.3 && t < 4.62 ? 1.35 : 1;
          drawStarCircle(x + 2, y + 2, 5 * k, 0.14);
          drawStarCircle(x + 2, y + 2, 3.5 * k, 0.20);
          put(Nest.img.star, x, y);
          emo('heart', 20, 8, t, 3.7, 0.8, 3);
        },
      };
    }

    if (id === 'sparkles') {
      const st = [
        mkStep('fox_sit_2', 1.3, 0, 22),
        mkStep('fox_sit_1', 0.14, 0, 22),
        mkStep('fox_sit_0', 0.4, 0, 22),
        mkStep('fox_snub', 0.5, 0, 22),
      ];
      const K = sumDur(st);
      for (let i = 0; i < 4; i++) {
        st.push(mkStep(i % 2 ? 'fox_happy_0' : 'fox_happy_1', 0.1, i % 2 === 0 ? 0.12 : 0, 21 + (i % 2) * 2));
      }
      st.push(
        mkStep('fox_sit_0', 0.5, 0.1, 22),
        mkStep('fox_groom_1', 0.3, 0, 22),
        mkStep('fox_sit_1', 0.3, 0, 22),
        mkStep('fox_groom_1', 0.5, 0, 22),
        mkStep('fox_happy_0', 0.8, 0.08, 22),
        mkStep('fox_sit_0', 0.5, 0.04, 22),
      );
      const { seq, dur: T } = compileSeq(st);
      const COLS = ['255,226,122', '255,250,232', '190,222,255'];
      const PTS = [[8, 20, 27], [13, 15, 24], [17, 19, 19], [21, 23, 11], [24, 25, 13], [27, 29, 27], [33, 30, 27], [19, 16, 25], [36, 37, 27], [29, 27, 19]];
      return {
        seq,
        dur: T,
        restX: 22,
        drawItem(t, top) {
          if (!top) return;
          if (t < 0.9) put(Nest.img.sparkles, 21, 1 - Math.round(t) + (Math.floor(t / 0.3) % 2));
          for (let k = 0; k < PTS.length; k++) {
            const [x0, x1, y1] = PTS[k];
            const q = t - (0.25 + k * 0.11);
            if (q < 0) continue;
            const u = Math.min(1, q / 0.95);
            let x = lerp(x0, x1, u) + (u < 1 ? Math.round(1.5 * Math.sin(q * 7 + k)) : 0);
            let y = lerp(1, y1, u);
            let a = 1;
            if (y1 < 26 && t > K) {
              const e = t - K - 0.05 * (k % 4);
              if (e > 0) {
                const dx = (x1 - 22) * 1.1 + ((k % 2) - 0.5) * 4;
                x = x1 + dx * Math.min(e, 0.5) * 2;
                y = Math.min(27, y1 - 16 * e + 44 * e * e);
                a = e < 0.9 ? 1 : e < 1.2 ? 0.4 : 0;
              }
            } else if (t > K + 1) {
              a = t < K + 1.6 ? 0.5 : 0;
            }
            if (a > 0 && Math.floor(t * 8 + k * 3) % 5 !== 0) {
              sctx.fillStyle = `rgba(${COLS[k % 3]},${a})`;
              sctx.fillRect(Math.round(x), Math.round(y), 1, 1);
            }
          }
          if (t > K + 0.6 && t < T - 0.7) {
            put(Nest.img.fx_star_pale, 28, t < T - 1.3 ? 12 : 12 - Math.round((t - T + 1.3) * 8));
          }
        },
      };
    }

    if (id === 'cocoa') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 17),
        mkStep('fox_sniff_0', 0.3, 0, 17),
        mkStep('fox_sniff_2', 0.45, 0, 18),
        mkStep('fox_shock_0', 0.2, 0, 18, 16, false, [], 2),
        mkStep('fox_shock_1', 0.35, 0.14, 16),
        mkStep('fox_sit_0', 0.4, 0.05, 16),
      ];
      const B = sumDur(st);
      for (let i = 0; i < 2; i++) {
        st.push(mkStep('fox_sniff_1', 0.28, 0, 17), mkStep('fox_sniff_2', 0.45, 0.03, 17));
      }
      st.push(mkStep('fox_sit_0', 0.3, 0, 17));
      const H = sumDur(st);
      st.push(
        mkStep('fox_sip_0', 0.6, 0.06, 17),
        mkStep('fox_sip_1', 0.55, 0, 17),
        mkStep('fox_sip_0', 0.6, 0.06, 17),
        mkStep('fox_sip_1', 0.7, 0, 17),
      );
      const E = sumDur(st);
      st.push(
        mkStep('fox_happy_0', 0.9, 0.1, 17),
        mkStep('fox_sit_1', 0.14, 0, 17),
        mkStep('fox_sit_0', 0.6, 0, 17),
      );
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top, foxBox) {
          const lv = t < H + 0.45 ? 2 : t < H + 1.6 ? 1 : 0;
          const m = Nest.img[`cocoa_${lv}_o`];
          if (t >= H && t < E) {
            if (top) {
              put(m, 19, 20);
              const px = foxBox ? foxBox.dx + 9 : 18;
              const py = foxBox ? foxBox.topY + 12 : 23;
              put(Nest.img.paw_hold, px, py);
            }
            return;
          }
          if (top) {
            emo('heart', 23, 8, t, E + 0.1, 0.8, 3);
            return;
          }
          put(m, 27, 22);
          if (t < H) steam(29, 22, t, t < B + 0.8 ? 0.75 : 0.35);
          for (let k = 0; k < 2; k++) {
            const q = t - B - 0.28 - k * 0.73;
            if (q > 0 && q < 0.4) put(Nest.img.fx_breath, 26 + q * 12, 19 + q * 3, 1 - q * 1.5);
          }
        },
      };
    }

    if (id === 'cookie') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 16),
        mkStep('fox_sniff_0', 0.3, 0, 16),
        mkStep('fox_sniff_2', 0.5, 0, 17),
        mkStep('fox_sit_0', 0.35, 0.06, 17),
      ];
      const G = sumDur(st);
      st.push(
        mkStep('fox_eat_0', 0.45, 0.06, 17),
        mkStep('fox_eat_1', 0.34, 0.12, 17),
        mkStep('fox_eat_2', 0.34, 0.05, 17),
        mkStep('fox_eat_1', 0.34, 0.12, 17),
        mkStep('fox_eat_2', 0.32, 0.05, 17),
        mkStep('fox_chew_0', 0.3, 0.1, 17),
        mkStep('fox_chew_1', 0.4, 0.05, 17),
        mkStep('fox_chew_0', 0.3, 0.08, 17),
        mkStep('fox_chew_1', 0.5, 0.05, 17),
      );
      const E = sumDur(st);
      st.push(
        mkStep('fox_sit_0', 0.5, 0, 17),
        mkStep('fox_sniff_2', 0.4, 0, 17),
        mkStep('fox_push_1', 0.32, 0, 17),
        mkStep('fox_sit_0', 0.2, 0, 17),
        mkStep('fox_push_1', 0.32, 0, 17),
        mkStep('fox_sit_2', 0.5, 0.04, 17),
        mkStep('fox_happy_0', 0.9, 0.1, 17),
        mkStep('fox_sit_0', 0.5, 0.04, 17),
      );
      const { seq, dur: T } = compileSeq(st);
      const CRUMBS = [[0.55, 2], [0.7, -2], [1.25, 3], [1.35, -1]];
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top) {
          if (!top) {
            const n = t < G - 0.2 ? 3 : 2;
            const dx = (t > E + 1.0 ? 1 : 0) + (t > E + 1.52 ? 1 : 0);
            put(Nest.img[`plate_${n}_o`], 27 + dx, 23);
            return;
          }
          const q = (t - G + 0.2) / 0.2;
          if (q >= 0 && q < 1) {
            put(Nest.img.cookie_one, lerp(30, 25, q), lerp(23, 19, q) - 2 * Math.sin(Math.PI * q));
          }
          for (let k = 0; k < CRUMBS.length; k++) {
            const [t0, dx] = CRUMBS[k];
            const r = t - G - t0;
            if (r > 0 && r < 0.5) {
              put(Nest.img[`fx_crumb_${k % 3}`], 26 + dx * (1 + r * 2), 19 - 5 * r + 36 * r * r);
            }
          }
          emo('heart', 23, 8, t, E + 2.3, 0.8, 3);
        },
      };
    }

    if (id === 'lemoncake') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 17),
        mkStep('fox_sniff_0', 0.3, 0, 17),
        mkStep('fox_sniff_2', 0.5, 0, 18),
      ];
      const G = sumDur(st);
      st.push(
        mkStep('fox_bow', 0.4, 0.1, 19),
        mkStep('fox_chew_0', 0.3, 0.1, 17),
        mkStep('fox_chew_1', 0.35, 0.04, 17),
        mkStep('fox_chew_0', 0.3, 0.08, 17),
      );
      const K = sumDur(st);
      for (let i = 0; i < 7; i++) {
        st.push(mkStep('fox_shock_1', 0.1, i === 0 ? 0.1 : 0, 16 + (i % 2)));
      }
      st.push(
        mkStep('fox_sit_1', 0.5, 0.06, 17),
        mkStep('fox_sit_0', 0.5, 0, 17),
        mkStep('fox_sniff_2', 0.4, 0, 18),
      );
      const R = sumDur(st);
      st.push(
        mkStep('fox_bow', 0.4, 0.1, 19),
        mkStep('fox_chew_0', 0.3, 0.1, 17),
        mkStep('fox_chew_1', 0.35, 0.04, 17),
        mkStep('fox_happy_0', 0.9, 0.1, 17),
        mkStep('fox_sit_0', 0.6, 0, 17),
      );
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top) {
          if (!top) {
            const key = t < G + 0.25 ? 'lemoncake_2_o' : t < R + 0.25 ? 'lemoncake_1_o' : 'plate_0_o';
            const g = Nest.img[key];
            if (g) put(g, 28, 28 - g.height);
            return;
          }
          emo('exclaim', 22, 5, t, K, 0.6, 0);
          emo('heart', 23, 8, t, R + 1.1, 0.8, 3);
        },
      };
    }

    if (id === 'pudding') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 17),
        mkStep('fox_sniff_2', 0.5, 0, 18),
        mkStep('fox_push_1', 0.25, 0, 18),
        mkStep('fox_sit_0', 0.9, 0, 18),
        mkStep('fox_ear_0', 0.2, 0, 18),
        mkStep('fox_push_1', 0.25, 0, 18),
        mkStep('fox_sit_2', 0.3, 0, 18),
        mkStep('fox_sit_1', 0.14, 0, 18),
        mkStep('fox_sit_0', 0.6, 0, 18),
      ];
      const G = sumDur(st);
      st.push(
        mkStep('fox_bow', 0.4, 0.1, 19),
        mkStep('fox_chew_0', 0.3, 0.1, 17),
        mkStep('fox_chew_1', 0.4, 0.04, 17),
        mkStep('fox_bow', 0.4, 0.1, 19),
        mkStep('fox_chew_0', 0.3, 0.1, 17),
        mkStep('fox_chew_1', 0.35, 0.04, 17),
        mkStep('fox_happy_0', 0.9, 0.1, 17),
        mkStep('fox_sit_0', 0.6, 0, 17),
      );
      const { seq, dur: T } = compileSeq(st);
      const JIG = ['pudding_j1_o', 'pudding_2_o', 'pudding_j0_o', 'pudding_2_o'];
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top) {
          if (!top) {
            let key = t < G + 0.25 ? 'pudding_2_o' : t < G + 1.35 ? 'pudding_1_o' : 'plate_0_o';
            for (const p of [1.3, 2.65]) {
              const q = t - p;
              if (q > 0 && q < 0.8) key = JIG[Math.floor(q / 0.1) % 4];
            }
            const g = Nest.img[key];
            if (g) put(g, 28, 28 - g.height);
            return;
          }
          emo('heart', 23, 8, t, G + 2.2, 0.8, 3);
        },
      };
    }

    if (id === 'bell') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 17),
        mkStep('fox_sniff_0', 0.3, 0, 17),
        mkStep('fox_sniff_2', 0.45, 0, 17),
      ];
      const R = [];
      const ring = (...after) => {
        R.push(sumDur(st) + 0.08);
        st.push(mkStep('fox_push_1', 0.3, 0, 17), mkStep('fox_sit_0', 0.15, 0.04, 17));
        st.push(...after);
      };
      ring(
        mkStep('fox_shock_1', 0.25, 0.1, 16),
        mkStep('fox_ear_0', 0.16, 0, 17),
        mkStep('fox_sit_0', 0.16, 0, 17),
        mkStep('fox_ear_0', 0.16, 0, 17),
        mkStep('fox_sit_0', 0.5, 0, 17),
      );
      ring(
        mkStep('fox_ear_1', 0.16, 0, 17),
        mkStep('fox_sit_2', 0.16, 0, 17),
        mkStep('fox_ear_1', 0.16, 0, 17),
        mkStep('fox_sit_2', 0.55, 0, 17),
      );
      ring(
        mkStep('fox_sit_1', 0.3, 0.06, 17),
        mkStep('fox_sit_0', 0.25, 0, 17),
        mkStep('fox_sit_1', 0.3, 0.06, 17),
        mkStep('fox_happy_0', 0.9, 0.1, 17),
        mkStep('fox_sit_0', 0.5, 0.04, 17),
      );
      const { seq, dur: T } = compileSeq(st);
      const NOTE_DX = [1, 3, 0];
      return {
        seq,
        dur: T,
        restX: 17,
        drawItem(t, top) {
          let k = 0;
          for (const r of R) {
            const q = t - r;
            if (q >= 0 && q < 0.64) k = [1, 0, -1, 0][Math.floor(q / 0.08) % 4];
          }
          if (!top) {
            put(Nest.img.bell_o, 27 + k, 20);
            return;
          }
          for (let i = 0; i < R.length; i++) {
            const q = t - R[i] - 0.06;
            if (q > 0 && q < 1.1) {
              put(Nest.img.fx_note, 30 + NOTE_DX[i] + Math.round(q * 2), 16 - q * 9, q < 0.85 ? 1 : 0.5);
            }
          }
          emo('heart', 23, 8, t, R[2] + 1.35, 0.8, 3);
        },
      };
    }

    if (id === 'apple') {
      const st = [
        mkStep('fox_sit_0', 0.6, 0, 9),
        mkStep('fox_sniff_0', 0.3, 0, 9),
        mkStep('fox_sniff_2', 0.35, 0, 9),
        mkStep('fox_sniff_0', 0.15, 0, 9),
        mkStep('fox_sniff_2', 0.25, 0, 10),
      ];
      const P = sumDur(st) - 0.15;
      st.push(
        mkStep('fox_ear_0', 0.2, 0, 9),
        mkStep('fox_sit_0', 0.35, 0, 9),
        ...hopSteps(9, 26, 2, 4, 0.3),
      );
      const H = sumDur(st);
      st.push(
        mkStep('fox_apple_hug', 0.5, 0.1, 26),
        mkStep('fox_apple_bite_0', 0.28, 0.08, 26),
        mkStep('fox_apple_bite_1', 0.28, 0.03, 26),
        mkStep('fox_apple_bite_0', 0.28, 0.08, 26),
        mkStep('fox_apple_bite_1', 0.28, 0.03, 26),
        mkStep('fox_apple_look', 0.35, 0, 26),
        mkStep('fox_apple_puff_0', 0.22, 0.06, 26),
        mkStep('fox_apple_puff_1', 0.22, 0, 26),
        mkStep('fox_apple_puff_0', 0.22, 0.06, 26),
        mkStep('fox_apple_puff_1', 0.22, 0, 26),
        mkStep('fox_apple_puff_2', 0.24, 0.06, 26),
        mkStep('fox_apple_puff_3', 0.24, 0, 26),
        mkStep('fox_apple_puff_2', 0.24, 0.06, 26),
        mkStep('fox_apple_puff_3', 0.24, 0, 26),
      );
      const C = sumDur(st);
      st.push(
        mkStep('fox_apple_core', 0.8, 0.08, 26),
        mkStep('fox_happy_0', 0.9, 0.1, 26),
        mkStep('fox_sit_0', 0.5, 0.04, 26),
      );
      const { seq, dur: T } = compileSeq(st);
      const BITS = [[0.55, 2], [1.1, -2], [2.1, 2]];
      return {
        seq,
        dur: T,
        restX: 26,
        drawItem(t, top) {
          if (!top) {
            if (t < H) {
              const rawU = clamp((t - P) / 0.95, 0, 1);
              const u = 1 - (1 - rawU) ** 2;
              const d = 13 * u;
              put(Nest.img[`apple_roll_${Math.floor(d / 1.9) % 8}`], 17 + d, 20);
            } else if (t >= C + 0.8) {
              put(Nest.img.apple_core, 34, 22);
            }
            return;
          }
          for (let k = 0; k < BITS.length; k++) {
            const [t0, dx] = BITS[k];
            const r = t - H - t0;
            if (r > 0 && r < 0.5) {
              put(Nest.img[`fx_apple_${k % 3}`], 33 + dx * (1 + r * 2), 19 - 5 * r + 36 * r * r);
            }
          }
          emo('heart', 32, 8, t, C + 0.9, 0.8, 3);
        },
      };
    }

    if (id.startsWith('plant_')) {
      const potRow = (id === 'plant_fern' || id === 'plant_bush') ? 5 : 4;
      const st = [
        mkStep('fox_sit_0', 0.5, 0, 16),
        mkStep('fox_ear_0', 0.2, 0, 16),
        mkStep('fox_sniff_0', 0.3, 0, 16, 17),
        mkStep('fox_sniff_2', 0.55, 0, 17, 18),
        mkStep('fox_push_1', 0.25, 0, 18),
        mkStep('fox_sit_2', 0.55, 0.04, 18),
        mkStep('fox_happy_0', 0.85, 0.10, 18),
        mkStep('fox_sit_0', 0.55, 0.04, 18),
      ];
      const P = 1.55;
      const { seq, dur: T } = compileSeq(st);
      return {
        seq,
        dur: T,
        restX: 18,
        drawItem(t, top) {
          if (top) {
            emo('heart', 23, 8, t, 2.45, 0.8, 3);
            return;
          }
          const im = Nest.img && Nest.img[id];
          if (!im) return;
          const rx = 28;
          const ry = 27 - im.height;
          let lean = 0;
          const q = t - P;
          if (q > 0 && q < 1.1) {
            lean = Math.sin(q * 13) * Math.exp(-q * 3.5) * 1.8;
          }
          if (Math.abs(lean) < 0.05) {
            put(im, rx, ry);
          } else {
            for (let row = 0; row < im.height; row++) {
              const dx = row < potRow ? Math.round((lean * (potRow - row)) / potRow) : 0;
              sctx.drawImage(im, 0, row, im.width, 1, rx + dx, ry + row, im.width, 1);
            }
          }
        },
      };
    }

    return null;
  }

  const ACTS = {
    greet: buildGreet,
    chaseTail: buildChaseTail,
    spotlight: buildSpotlight,
    stretch: buildStretch,
  };
  const IDLE_POOL = ['chaseTail', 'spotlight', 'stretch'];


  Nest._wardrobeShows = {
    TABS, ITEMS, ITEM_BY_ID,
    mkStep, sumDur, ACTS, IDLE_POOL, buildItemShow,
  };
})();
