(() => {
  const { clamp, lerp, easeIO } = Nest;
  const {
    envSprite,
    NEWS_RUG_ENV, HOLLOW_ENV,
    NEWS_RUG_STARS, HOLLOW_STARS,
    evalMeet, newsPaperTop, starsForSpot,
  } = Nest._letterScripts;

  function createRenderer(getState) {
    let S = null;
    const sync = () => { S = getState(); return S; };

    function drawStars(ctx, stars, baseT, period = 2.8) {
      for (let kk = 0; kk < stars.length; kk++) {
        const [sx, sy, ph] = stars[kk];
        const pp = (baseT + ph) % period;
        if (pp < 0.5) {
          const im = Nest.img[kk % 2 ? 'fx_star_pale' : 'fx_star_gold'];
          if (im) ctx.drawImage(im, sx - 1, sy - 1 - Math.round(pp * 2));
        }
      }
    }

    function drawBoxLid(ctx, curT, openAt, closeAt, closeDur = 0.20) {
      if (curT <= openAt) return;
      const p = curT < closeAt ? Math.min(1, (curT - openAt) / 0.24) : Math.max(0, 1 - (curT - closeAt) / closeDur);
      Nest.gifts.drawLid(ctx, 0, p);
    }

    function drawNewsEnvelopeAt(ctx, spot, alpha = 1) {
      const sx = Math.round(spot.x);
      const bot = Math.round(spot.y) + 5;
      if (!S.newsReading) {
        Nest.light.draw(ctx, envSprite('news'), sx, bot - 5, 0.88, alpha);
        return;
      }
      const lt = S.newsTapT;
      if (lt < 0.12) {
        Nest.light.draw(ctx, envSprite('news'), sx, bot - 4, 0.88, alpha);
      } else if (lt < 0.28) {
        Nest.light.draw(ctx, Nest.img.letter_news_o0 || envSprite('news'), sx, bot - 5, 0.88, alpha);
      } else if (lt < 0.50) {
        Nest.light.draw(ctx, Nest.img.letter_news_o1 || envSprite('news'), sx, bot - 7, 0.88, alpha);
      } else {
        Nest.light.draw(ctx, Nest.img.letter_news_empty || envSprite('news'), sx, bot - 7, 0.88, alpha);
      }
    }

    function drawNewsPaperAt(ctx, spot, alpha = 1) {
      if (!S.newsReading || S.newsTapT < 0.50) return;
      const sx = Math.round(spot.x);
      const bot = Math.round(spot.y) + 5;
      const lt = S.newsTapT;
      const k = lt < 1.40 ? 0 : Math.min(5, 1 + Math.floor((lt - 1.40) / 0.10));
      const rollIm = Nest.img[`letter_roll_${k}`];
      if (rollIm) {
        const top = newsPaperTop(spot, lt);
        ctx.save();
        if (lt < 1.20) {
          ctx.beginPath();
          ctx.rect(0, 0, 120, bot - 4);
          ctx.clip();
        }
        Nest.light.draw(ctx, rollIm, sx, top, 0.90, alpha);
        ctx.restore();
      }
      const openStars = [[1.95, 9, -14, 'fx_star_gold'], [2.15, -4, -11, 'fx_star_pale']];
      for (const [a, dx, dy, name] of openStars) {
        const z = (lt - a) / 0.60;
        if (z > 0 && z < 1 && Nest.img[name]) {
          ctx.save();
          ctx.globalAlpha = (z < 0.7 ? 1 : 0.5) * alpha;
          ctx.drawImage(Nest.img[name], sx + dx, bot + dy - Math.round(5 * z));
          ctx.restore();
        }
      }
    }

    function drawNewsLetterAt(ctx, spot, alpha = 1) {
      drawNewsEnvelopeAt(ctx, spot, alpha);
      drawNewsPaperAt(ctx, spot, alpha);
    }

    function ghostLayerY(gh, clipBox) {
      if (clipBox) return 62.2;
      return Math.max(63, Math.round(gh[1]) + 13);
    }

    function drawGhostAndEnv(ctx, gh, gKey, env, eIm, clipBox, envStrength = 0.85) {
      const gim = Nest.img[gKey] || Nest.img.ghost;
      ctx.save();
      if (clipBox) {
        ctx.beginPath();
        ctx.rect(0, 0, 120, 57);
        ctx.clip();
      }
      if (gim) Nest.light.draw(ctx, gim, Math.round(gh[0]), Math.round(gh[1]), 0.80, 0.95);
      if (env && eIm) Nest.light.draw(ctx, eIm, Math.round(env[0]), Math.round(env[1]), envStrength, 1);
      ctx.restore();
    }

    function newsDeliverDrawables() {
      const t = S.t, newsSpot = S.newsSpot, newsReading = S.newsReading;
      const OPEN = 1.0, OUT = 1.25, FLY = 2.0, ARR = 3.7, DOWN = 4.2, WAVE = 5.7, BACK = 7.1;
      const LX = NEWS_RUG_ENV.x, LY = NEWS_RUG_ENV.y;
      const bob = Math.floor(t / 0.5) % 2;
      const out = [];

      if (t > OPEN && t < BACK + 0.30) {
        out.push({ y: 62, behindCurtain: false, draw: (ctx) => drawBoxLid(ctx, t, OPEN, BACK, 0.30) });
      }
      if (t >= DOWN) {
        out.push({
          y: newsSpot.y + 4.5,
          behindCurtain: false,
          draw(ctx) {
            drawNewsLetterAt(ctx, newsSpot, 1);
            if (!newsReading && t > DOWN + 0.9) drawStars(ctx, NEWS_RUG_STARS, t, 2.4);
          },
        });
      }

      let gh = null, env = null, gKey = 'ghost', clipBox = false;
      if (t >= OUT && t < FLY) {
        const u = easeIO((t - OUT) / 0.45);
        gh = [86, lerp(58, 42, u) - (u >= 1 ? bob : 0)];
        env = [85, gh[1] + 6];
        clipBox = true;
      } else if (t >= FLY && t < ARR) {
        const u = easeIO((t - FLY) / (ARR - FLY));
        const sw = (u > 0.05 && u < 0.95) ? [0, 1, 0, -1][Math.floor(t / 0.24) % 4] : 0;
        gh = [Math.round(lerp(86, LX + 1, u)), Math.round(lerp(42, 62, u) - 5 * Math.sin(Math.PI * u) + bob)];
        env = [gh[0] - 1 + sw, gh[1] + 6];
        gKey = 'ghost_side';
      } else if (t >= ARR && t < DOWN) {
        const u = easeIO((t - ARR) / (DOWN - ARR));
        gh = [LX + 1, Math.round(lerp(62, LY - 6, u))];
        env = [LX, gh[1] + 6];
      } else if (t >= DOWN && t < WAVE) {
        const u = easeIO((t - DOWN) / 0.5);
        const gx = lerp(LX + 1, 77, u);
        const wv = (t > DOWN + 0.6 && t < WAVE - 0.1) ? [0, -1, -1, 0, 1, 1][Math.floor((t - DOWN - 0.6) / 0.1) % 6] : 0;
        gh = [Math.round(gx) + wv, Math.round(lerp(LY - 6, 66, u)) - (wv ? 1 : 0)];
        if (t > DOWN + 0.7 && t < DOWN + 1.3 && Nest.img.fx_star_gold) {
          const sy = 61 - Math.round((t - DOWN - 0.7) * 5);
          out.push({ y: 86.5, behindCurtain: false, draw: (ctx) => ctx.drawImage(Nest.img.fx_star_gold, 82, sy) });
        }
      } else if (t >= WAVE && t < BACK) {
        const u = easeIO((t - WAVE) / (BACK - WAVE));
        gh = [lerp(77, 86, u), lerp(66, 50, u) - 8 * Math.sin(Math.PI * u) + bob];
      } else if (t >= BACK && t < BACK + 0.4) {
        gh = [86, 50 + (t - BACK) * 24];
        clipBox = true;
      }

      if (gh) {
        out.push({
          y: ghostLayerY(gh, clipBox),
          behindCurtain: false,
          draw: (ctx) => drawGhostAndEnv(ctx, gh, gKey, env, envSprite('news'), clipBox, 0.88),
        });
      }
      return out;
    }

    function ghostDeliverDrawables() {
      const t = S.t, kind = S.kind, newsReading = S.newsReading;
      const deliverDivert = S.deliverDivert, deliverTarget = S.deliverTarget;
      const out = [];
      const eIm = envSprite(kind);
      const bob = Math.floor(t / 0.5) % 2;

      if (deliverDivert) {
        out.push({
          y: 62,
          behindCurtain: false,
          draw(ctx) {
            drawBoxLid(ctx, t, 0.3, 1.7, 0.20);
            drawBoxLid(ctx, t, 8.7, 9.5, 0.20);
          },
        });
        const EX = deliverTarget.x, EY = deliverTarget.y;
        let gh = null, env = null, gKey = 'ghost', clipBox = false;
        if (t > 0.45 && t < 1.3) {
          const u = Math.min(1, (t - 0.45) / 0.35);
          gh = [86, 42 + Math.round(12 * (1 - u)) - (u >= 1 ? bob : 0)];
          env = [85, gh[1] + 6];
          clipBox = true;
        } else if (t >= 1.3 && t < 3.9) {
          const u = easeIO((t - 1.3) / 2.6);
          const sw = [0, 1, 0, -1][Math.floor(t / 0.24) % 4];
          gh = [Math.round(lerp(86, 31, u)), Math.round(lerp(42, 68, u) - 5 * Math.sin(Math.PI * u)) + bob];
          env = [gh[0] - 1 + sw, gh[1] + 6];
          gKey = 'ghost_side';
        } else if (t >= 3.9 && t < 5.1) {
          const offs = [0, 0, -3, -3, 0, 3, 3, 0];
          gh = [31 + offs[Math.min(7, Math.floor((t - 3.9) / 0.15))], 68];
          env = [gh[0] - 1, 74];
          gKey = t < 4.5 ? 'ghost_side' : 'ghost';
        } else if (t >= 5.1 && t < 6.4) {
          const u = easeIO((t - 5.1) / 1.3);
          gh = [Math.round(lerp(31, EX + 1, u)), Math.round(lerp(68, 67, u) - 6 * Math.sin(Math.PI * u)) + bob];
          env = [gh[0] - 1, gh[1] + 6];
        } else if (t >= 6.4 && t < 6.9) {
          const u = easeIO((t - 6.4) / 0.5);
          gh = [EX + 1, Math.round(lerp(67, EY - 6, u))];
          env = [EX, gh[1] + 6];
        } else if (t >= 6.9) {
          env = [EX, EY];
          if (t < 7.5) {
            const u = easeIO((t - 6.9) / 0.4);
            gh = [Math.round(lerp(EX + 1, EX + 9, u)), Math.round(lerp(EY - 6, 69, u))];
            gKey = 'ghost_side';
          } else if (t < 9.1) {
            const u = easeIO((t - 7.5) / 1.6);
            gh = [Math.round(lerp(EX + 9, 86, u)), Math.round(lerp(69, 50, u) - 7 * Math.sin(Math.PI * u)) + bob];
          } else if (t < 9.6) {
            gh = [86, 50 + Math.round((t - 9.1) * 20)];
            clipBox = true;
          }
        }
        if (env && t >= 6.9) {
          out.push({
            y: deliverTarget.y + 4.5,
            behindCurtain: false,
            draw(ctx) {
              if (kind === 'news') drawNewsLetterAt(ctx, deliverTarget, 1);
              else Nest.light.draw(ctx, eIm, Math.round(env[0]), Math.round(env[1]), 0.85, 1);
              if (t > 7.2 && !newsReading) drawStars(ctx, starsForSpot(deliverTarget), t, 2.0);
            },
          });
        }
        if (gh) {
          out.push({
            y: ghostLayerY(gh, clipBox),
            behindCurtain: false,
            draw: (ctx) => drawGhostAndEnv(ctx, gh, gKey, t < 6.9 ? env : null, eIm, clipBox),
          });
        }
        if (t > 4.2 && t < 5.0 && Nest.img.fx_question) {
          out.push({ y: 86.5, behindCurtain: false, draw: (ctx) => ctx.drawImage(Nest.img.fx_question, 34, 59) });
        }
        return out;
      }

      out.push({
        y: 62,
        behindCurtain: false,
        draw(ctx) {
          drawBoxLid(ctx, t, 0.4, 1.9, 0.20);
          drawBoxLid(ctx, t, 8.9, 10.0, 0.20);
        },
      });
      const F0 = 1.5, F1 = 4.4, PUT = 5.0, BACK = 7.4, END = 9.3;
      const EX = HOLLOW_ENV.x, EY = HOLLOW_ENV.y;
      let gh = null, env = null, gKey = 'ghost', clipBox = false;
      if (t > 0.55 && t < F0) {
        const u = Math.min(1, (t - 0.55) / 0.35);
        const yy = 42 + Math.round(12 * (1 - u));
        gh = [86, yy - (u >= 1 ? bob : 0)];
        env = [85, gh[1] + 6];
        clipBox = true;
      } else if (t >= F0 && t < F1) {
        const u = easeIO((t - F0) / (F1 - F0));
        const x = lerp(86, EX + 1, u);
        const y = lerp(42, 68, u) - 5 * Math.sin(Math.PI * u) + bob;
        const sway = (u > 0.05 && u < 0.95) ? [0, 1, 0, -1][Math.floor(t / 0.24) % 4] : 0;
        gh = [Math.round(x), Math.round(y)];
        env = [gh[0] - 1 + sway, gh[1] + 6];
        gKey = 'ghost_side';
      } else if (t >= F1 && t < PUT) {
        const u = easeIO((t - F1) / (PUT - F1));
        gh = [EX + 1, Math.round(lerp(68, EY - 6, u))];
        env = [EX, gh[1] + 6];
      } else if (t >= PUT) {
        env = [EX, EY];
        if (t < BACK) {
          const u = easeIO((t - PUT) / 0.5);
          gh = [lerp(EX + 1, 40, u), lerp(EY - 6, 73, u) - 3 * Math.sin(Math.PI * u) + (u >= 1 ? bob : 0)];
          gKey = 'ghost_side';
        } else if (t < END) {
          const u = easeIO((t - BACK) / (END - BACK));
          gh = [lerp(40, 86, u), lerp(73, 50, u) - 8 * Math.sin(Math.PI * u) + bob];
        } else if (t < END + 0.5) {
          gh = [86, 50 + (t - END) * 16];
          clipBox = true;
        }
      }

      if (env && t >= PUT) {
        out.push({
          y: HOLLOW_ENV.y + 4.5,
          behindCurtain: false,
          draw(ctx) {
            if (kind === 'news') drawNewsLetterAt(ctx, HOLLOW_ENV, 1);
            else Nest.light.draw(ctx, eIm, Math.round(env[0]), Math.round(env[1]), 0.85, 1);
            if (t > PUT + 0.6 && !newsReading) drawStars(ctx, HOLLOW_STARS, t - PUT);
          },
        });
      }
      if (gh) {
        out.push({
          y: ghostLayerY(gh, clipBox),
          behindCurtain: false,
          draw: (ctx) => drawGhostAndEnv(ctx, gh, gKey, t < PUT ? env : null, eIm, clipBox),
        });
      }
      return out;
    }

    function ghostFleeDrawables() {
      const flee = S.flee;
      if (!flee) return [];
      const ft = flee.t, kind = S.kind, globT = S.globT, newsReading = S.newsReading;
      const out = [
        { y: 62, behindCurtain: false, draw: (ctx) => drawBoxLid(ctx, ft, 0.85, 1.45, 0.25) },
      ];
      const uDrop = Math.min(1, ft / 0.25);
      const ex = Math.round(lerp(flee.envFrom.x, flee.envTo.x, uDrop));
      const ey = Math.round(lerp(flee.envFrom.y, flee.envTo.y, uDrop * uDrop));
      out.push({
        y: flee.envTo.y + 4.5,
        behindCurtain: false,
        draw(ctx) {
          if (kind === 'news') drawNewsLetterAt(ctx, { x: ex, y: ey }, 1);
          else Nest.light.draw(ctx, envSprite('update'), ex, ey, 0.85, 1);
          if (uDrop >= 1 && !newsReading) drawStars(ctx, starsForSpot(flee.envTo), globT, 2.2);
        },
      });
      const bob = Math.floor(ft / 0.5) % 2;
      let gh = null, clipBox = false;
      if (ft < 1.25) {
        const u = easeIO(ft / 1.25);
        gh = [lerp(flee.gx0, 86, u), lerp(flee.gy0, 50, u) - 8 * Math.sin(Math.PI * u) + bob];
      } else if (ft < 1.65) {
        gh = [86, 50 + (ft - 1.25) * 24];
        clipBox = true;
      }
      if (gh && Nest.img.ghost) {
        out.push({
          y: ghostLayerY(gh, clipBox),
          behindCurtain: false,
          draw: (ctx) => drawGhostAndEnv(ctx, gh, 'ghost', null, null, clipBox),
        });
      }
      return out;
    }

    function meetDrawables() {
      const ev = evalMeet(S.meetRawT, S.meetFirst);
      const mt = ev.mt;
      const eIm = envSprite(S.kind);
      const out = [
        {
          y: 62,
          behindCurtain: false,
          draw(ctx) {
            drawBoxLid(ctx, mt, 0.4, 1.9, 0.20);
            drawBoxLid(ctx, mt, 14.8, 15.5, 0.20);
          },
        },
        {
          y: 80,
          behindCurtain: false,
          draw: (ctx) => Nest.drawLitFox(ctx, `fox_${ev.foxPose}`, ev.fx, 80 - ev.fh, 80, S.sp.sq, false),
        },
      ];
      if (ev.env && ev.envBehind) {
        out.push({
          y: Math.round(ev.env[1]) + 4.5,
          behindCurtain: false,
          draw: (ctx) => Nest.light.draw(ctx, eIm, Math.round(ev.env[0]), Math.round(ev.env[1]), 0.85, 1),
        });
      }
      if (ev.gh || (ev.env && !ev.envBehind)) {
        const gy = ev.gh ? ghostLayerY(ev.gh, ev.clipBox) : Math.round(ev.env[1]) + 4.5;
        out.push({
          y: gy,
          behindCurtain: false,
          draw(ctx) {
            ctx.save();
            if (ev.clipBox) {
              ctx.beginPath();
              ctx.rect(0, 0, 120, 57);
              ctx.clip();
            }
            if (ev.gh) {
              const gim = Nest.img[ev.gKey] || Nest.img.ghost;
              if (gim) Nest.light.draw(ctx, gim, Math.round(ev.gh[0]), Math.round(ev.gh[1]), 0.80, 0.95);
            }
            if (ev.env && !ev.envBehind) {
              Nest.light.draw(ctx, eIm, Math.round(ev.env[0]), Math.round(ev.env[1]), 0.85, 1);
            }
            ctx.restore();
          },
        });
      }
      if (ev.fxList.length) {
        out.push({
          y: 86.5,
          behindCurtain: false,
          draw(ctx) {
            for (const [nm, x, y] of ev.fxList) {
              const im = Nest.img[`fx_${nm}`];
              if (im) ctx.drawImage(im, x, y);
            }
          },
        });
      }
      return out;
    }

    function drawNewsVanishEnv(ctx) {
      const sx = Math.round(S.newsSpot.x);
      const bot = Math.round(S.newsSpot.y) + 5;
      const emptyIm = Nest.img.letter_news_empty || envSprite('news');
      if (emptyIm && S.t < 0.48) {
        const ea = S.t < 0.20 ? 1 : Math.max(0, 1 - (S.t - 0.20) / 0.28);
        Nest.light.draw(ctx, emptyIm, sx, bot - 7, 0.88, ea);
      }
    }

    function drawNewsVanishOverlay(ctx) {
      const sx = Math.round(S.newsSpot.x);
      const paperIm = Nest.img.letter_roll_5;
      if (paperIm && S.t < 0.22) {
        const pa = Math.max(0, 1 - S.t / 0.22);
        Nest.light.draw(ctx, paperIm, sx, S.vanishPaperTop, 0.90, pa);
      }
      const offs = [[0, 0], [4, -3], [7, 1]];
      for (let k = 0; k < offs.length; k++) {
        const z = S.t - k * 0.07;
        if (z > 0 && z < 0.50) {
          const im = Nest.img[k % 2 ? 'fx_star_gold' : 'fx_star_pale'];
          if (im) {
            ctx.save();
            ctx.globalAlpha = z < 0.35 ? 1 : 0.5;
            ctx.drawImage(im, sx + offs[k][0], Math.round(S.newsSpot.y - 4 + offs[k][1] - Math.round(z * 9)));
            ctx.restore();
          }
        }
      }
    }

    function drawAwakeFox(ctx) {
      if (!S.activePlan) return false;
      const st = S.step;
      const stepT = Math.max(0, S.t - st.t0);
      const u = clamp(stepT / st.d, 0, 1);
      let x = Math.round(lerp(st.x0, st.x1, u));
      let yy = st.y - Math.round(Math.sin(Math.PI * u) * st.h);
      if (st.back && st.backSpan) {
        const span = Math.abs(st.backSpan[1] - st.backSpan[0]) || 1;
        const frac = clamp(Math.abs(x - st.backSpan[0]) / span, 0, 1);
        yy -= Math.round(4 * Math.sin(Math.PI * frac));
      }

      let name = st.n;
      if (name === 'DIG') {
        name = Math.floor(stepT * 5) % 2 ? 'fox_sniff_1' : 'fox_sniff_0';
        x += Math.floor(stepT * 7) % 2;
      } else if (name === 'YAWN') {
        name = u < 0.12 ? 'fox_sit_1' : u < 0.72 ? 'fox_yawn' : 'fox_drowsy_1';
      }

      const drawFloorEnv = () => {
        const pink = envSprite('update');
        if (st.ev === 'hollow' || st.ev === 'hollow_pop') {
          Nest.light.draw(ctx, pink, HOLLOW_ENV.x, HOLLOW_ENV.y, 0.85, 1);
          drawStars(ctx, HOLLOW_STARS, S.globT);
          return;
        }
        if (st.ev === 'floor' || st.ev === 'pat' || st.ev === 'heart') {
          const jig = st.ev === 'pat' && u > 0.4 ? (Math.floor(stepT * 12) % 2) : 0;
          const jx = st.flip ? -jig : jig;
          Nest.light.draw(ctx, pink, S.updateSpot.x + jx, S.updateSpot.y - jig, 0.85, 1);
          drawStars(ctx, starsForSpot(S.updateSpot), S.globT);
        } else if (st.ev === 'drop' && u > 0.3) {
          Nest.light.draw(ctx, pink, S.updateSpot.x, Math.round(70 + u * 5), 0.85, 1);
        }
      };

      let box = null;
      if (st.back) {
        box = Nest.drawLitFox(ctx, name, x, yy, st.y, S.sp.sq, st.flip);
        drawFloorEnv();
      } else {
        drawFloorEnv();
        box = Nest.drawLitFox(ctx, name, x, yy, st.y, S.sp.sq, st.flip);
      }

      if (box && st.ev === 'carry') {
        Nest.light.draw(ctx, envSprite('update'), box.ox + 13, box.oy + 6, 0.85, 1);
      } else if (st.ev === 'drop' && u <= 0.3) {
        Nest.light.draw(ctx, envSprite('update'), x - 8 + 13, yy - 8, 0.85, 1);
      }

      for (const d of S.debris) {
        const dim = Nest.img[`fx_${d.kind}`];
        if (dim) Nest.light.draw(ctx, dim, Math.round(d.x), Math.round(d.y), 1, 1);
      }

      if ((st.ev === 'pop' || st.ev === 'hollow_pop') && u < 0.6 && Nest.img.fx_exclaim) {
        ctx.drawImage(Nest.img.fx_exclaim, x - 8, yy - 22);
      }
      if (st.n === 'YAWN' && u > 0.15 && u < 0.80 && Nest.img.fx_tilde) {
        ctx.save();
        ctx.globalAlpha = u < 0.65 ? 1 : 0.5;
        ctx.drawImage(Nest.img.fx_tilde, x + 7, yy - 17 - Math.round(4 * (u - 0.15)));
        ctx.restore();
      }
      if (st.ev === 'heart' && u < 0.8 && Nest.img.fx_heart) {
        ctx.drawImage(Nest.img.fx_heart, x + 5, yy - 20 - Math.round(u * 3));
      }
      return true;
    }

    return function drawables() {
      sync();
      if (S.phase === 'idle') return [];
      if (S.phase === 'meet') return meetDrawables();
      if (S.ownsFox) {
        return [{ y: S.step ? S.step.y + 0.5 : 80.5, behindCurtain: false, draw: (ctx) => drawAwakeFox(ctx) }];
      }
      if (S.phase === 'news_deliver') return newsDeliverDrawables();
      if (S.phase === 'news_vanish') {
        return [
          { y: S.newsSpot.y + 4.5, behindCurtain: false, draw: (ctx) => drawNewsVanishEnv(ctx) },
          { y: 86.2, behindCurtain: false, draw: (ctx) => drawNewsVanishOverlay(ctx) },
        ];
      }
      if (S.phase === 'news_wait' || S.phase === 'news_read') {
        const stars = starsForSpot(S.newsSpot);
        const list = [{
          y: S.newsSpot.y + 4.5,
          behindCurtain: false,
          draw(ctx) {
            drawNewsEnvelopeAt(ctx, S.newsSpot, 1);
            if (!S.newsReading) drawStars(ctx, stars, S.globT, 2.4);
          },
        }];
        if (S.newsReading && S.newsTapT >= 0.50) {
          list.push({
            y: 86.2,
            behindCurtain: false,
            draw: (ctx) => drawNewsPaperAt(ctx, S.newsSpot, 1),
          });
        }
        return list;
      }
      if (S.phase === 'ghost_deliver') return ghostDeliverDrawables();
      if (S.phase === 'ghost_flee') return ghostFleeDrawables();
      const spot = S.phase === 'hollow_wait' ? HOLLOW_ENV : S.updateSpot;
      const stars = starsForSpot(spot);
      return [{
        y: spot.y + 4.5,
        behindCurtain: false,
        draw(ctx) {
          Nest.light.draw(ctx, envSprite('update'), spot.x, spot.y, 0.85, 1);
          drawStars(ctx, stars, S.globT);
        },
      }];
    };
  }

  Nest._letterRender = { createRenderer };
})();
