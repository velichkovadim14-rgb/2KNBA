// ---------------------------------------------------------------------------
// Match engine: players, AI, ball physics, rules, camera, HUD
// ---------------------------------------------------------------------------
HL.Input = (function () {
  const down = {}, pressed = {}, released = {};
  window.addEventListener('keydown', (e) => {
    const k = e.code;
    if (!down[k]) pressed[k] = true;
    down[k] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && HL.Input.active) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { down[e.code] = false; released[e.code] = true; });
  window.addEventListener('blur', () => { for (const k in down) down[k] = false; });
  return {
    active: false,
    down: (k) => !!down[k],
    pressed: (k) => !!pressed[k],
    released: (k) => !!released[k],
    endFrame() { for (const k in pressed) delete pressed[k]; for (const k in released) delete released[k]; },
  };
})();

HL.Game = (function () {
  const C = HL.COURT;
  const V3 = THREE.Vector3;
  const G = 9.8;
  const PERFECT_T = 0.55; // shot release sweet spot (seconds into the jumper)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  const SPOTS = [ // dx = distance from hoop toward mid-court, z = lateral
    { dx: 7.8, z: 0 }, { dx: 5.6, z: -5.0 }, { dx: 5.6, z: 5.0 }, { dx: 1.2, z: -6.5 }, { dx: 2.4, z: 2.8 },
  ];

  class Game {
    constructor(renderer, opts) {
      this.renderer = renderer;
      this.opts = opts;
      this.save = HL.Save.get();
      this.settings = this.save.settings;
      this.diff = HL.DATA.difficulties.find((d) => d.id === this.settings.difficulty) || HL.DATA.difficulties[1];
      this.ballCfg = HL.DATA.balls.find((b) => b.id === this.save.ball) || HL.DATA.balls[0];
      this.n = this.settings.teamSize === 5 ? 5 : 3;
      this.onEnd = opts.onEnd;

      const oppData = HL.DATA.teams.find((t) => t.id === opts.opponentId);
      const homeColors = { c1: 0xc8102e, c2: 0xffffff };
      if (oppData.c1 === 0xc8102e) homeColors.c1 = 0x0b3d91;
      const awayColors = { c1: oppData.c1, c2: oppData.c2 };
      this.world = HL.World.build(opts.courtId, homeColors, awayColors);
      this.scene = this.world.scene;

      this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 900);
      this.camPos = new V3(0, 12, 26); this.camLook = new V3(0, 1, 0);

      // Teams
      const star = HL.DATA.players.find((p) => p.id === this.save.player);
      const boost = this.save.playerBoost;
      const starR = {}; for (const k in star.r) starR[k] = Math.min(99, star.r[k] + boost);
      const homeRoster = [Object.assign({}, star, { r: starR })];
      this.save.teammates.slice(0, this.n - 1).forEach((t) => homeRoster.push(Object.assign({}, t, { r: HL.DATA.ratingsFromOvr(t.pos, t.ovr) })));
      const awayRoster = HL.DATA.makeRoster(oppData.id, oppData.ovr, 5).slice(0, this.n);

      const homeName = this.save.teamName;
      this.teams = [
        { name: this.save.teamCity + ' ' + homeName, abbr: homeName.slice(0, 3).toUpperCase(), colors: homeColors, score: 0, players: [] },
        { name: oppData.city + ' ' + oppData.name, abbr: oppData.abbr, colors: awayColors, score: 0, players: [], ovr: oppData.ovr },
      ];
      this.players = [];
      [homeRoster, awayRoster].forEach((roster, ti) => {
        roster.forEach((info, slot) => {
          const model = HL.Models.makePlayer(info, this.teams[ti].colors);
          this.scene.add(model.root);
          const p = {
            team: ti, slot, info, r: info.r, model, pos: new V3(), vel: new V3(), facing: ti === 0 ? Math.PI / 2 : -Math.PI / 2,
            y: 0, vy: 0, action: null, cooldown: 0, stun: 0, decide: Math.random() * 0.3, target: new V3(), cut: 0,
            stats: { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0 },
            maxSpeed: 4.3 + info.r.spd / 100 * 2.6, isStar: ti === 0 && slot === 0, wantsBall: 0, lastPasser: null, lastPassTime: -99,
          };
          this.teams[ti].players.push(p); this.players.push(p);
        });
      });
      this.user = this.teams[0].players[0];
      this.controlled = this.user;

      // Ball
      this.ball = { mesh: HL.Models.makeBall(this.ballCfg), pos: new V3(0, 1, 0), vel: new V3(), state: 'held', owner: null, flight: null, lastTouch: 0, dribble: 0, noGrab: null, noGrabT: 0, rimHit: false };
      this.scene.add(this.ball.mesh);
      this.makeTrail();

      // Match state
      this.quarter = 1; this.clock = this.settings.quarter * 60; this.shotClock = 24;
      this.offense = 0; this.state = 'intro'; this.stateT = 0; this.time = 0;
      this.paused = false; this.excite = 0.2; this.userStreak = 0; this.onFire = false;
      this.lastJumbo = '';

      this.hud = HL.HUD;
      this.hud.setupMatch(this);
      this.resize();
      this._onResize = () => this.resize();
      window.addEventListener('resize', this._onResize);
      this.formation(0);
      this.hud.banner('TIP-OFF', this.teams[0].name + '  vs  ' + this.teams[1].name, 2.4);
      HL.Audio.setCrowd(true); HL.Audio.cheer(0.6);
    }

    resize() {
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    }

    dispose() {
      window.removeEventListener('resize', this._onResize);
      HL.Audio.setCrowd(false);
      this.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      });
    }

    makeTrail() {
      this.trail = [];
      if (!this.ballCfg.trail) return;
      const geo = new THREE.SphereGeometry(0.1, 8, 6);
      for (let i = 0; i < 30; i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: this.ballCfg.trail, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        this.scene.add(m); this.trail.push({ m, life: 0 });
      }
      this.trailIdx = 0; this.trailT = 0;
    }

    // ---------------------------------------------------------------- helpers
    attackX(team) { return team === 0 ? C.HOOP_X : -C.HOOP_X; }
    hoopPos(team) { return new V3(this.attackX(team), C.RIM_Y, 0); }
    hoopObj(team) { return this.world.hoops[team === 0 ? 1 : 0]; }
    opponents(p) { return this.teams[1 - p.team].players; }
    mates(p) { return this.teams[p.team].players.filter((q) => q !== p); }
    nearestOpp(p) { let best = null, bd = 1e9; this.opponents(p).forEach((q) => { const d = hdist(p.pos, q.pos); if (d < bd) { bd = d; best = q; } }); return { p: best, d: bd }; }
    distToHoop(p) { return Math.hypot(p.pos.x - this.attackX(p.team), p.pos.z); }
    isUserControlled(p) { return p === this.controlled; }
    spotFor(team, slot) {
      const s = SPOTS[slot % SPOTS.length], hx = this.attackX(team), sg = Math.sign(hx);
      const sideFlip = this.n === 3 && slot > 0 ? (slot === 1 ? -1 : 1) : 1;
      let z = s.z;
      if (this.n === 3) { z = slot === 0 ? 0 : sideFlip * 4.6; return new V3(hx - sg * (slot === 0 ? 7.6 : 5.0), 0, z); }
      return new V3(hx - sg * s.dx, 0, z);
    }

    formation(team) {
      // Center-court setup at start of each quarter
      this.offense = team;
      const sg = Math.sign(this.attackX(team));
      this.players.forEach((p) => {
        const off = p.team === team;
        const zs = [0, -3.5, 3.5, -6, 5.5][p.slot];
        p.pos.set(off ? -sg * (p.slot === 0 ? 0.5 : 2.5 + p.slot * 0.4) : sg * (p.slot === 0 ? 1.5 : 3.5), 0, zs * (p.slot === 0 ? 1 : 1));
        p.vel.set(0, 0, 0); p.y = 0; p.vy = 0; p.action = null;
        p.facing = off ? (sg > 0 ? Math.PI / 2 : -Math.PI / 2) : (sg > 0 ? -Math.PI / 2 : Math.PI / 2);
      });
      const handler = this.teams[team].players[0];
      this.giveBall(handler);
      this.shotClock = 24;
    }

    giveBall(p) {
      const b = this.ball;
      b.state = 'held'; b.owner = p; b.flight = null; b.lastTouch = p.team; b.vel.set(0, 0, 0);
      if (this.settings.control === 'handler' && p.team === 0) this.controlled = p;
    }

    changePossession(team, reset) {
      if (this.offense !== team) { this.offense = team; this.shotClock = 24; }
      else if (reset) this.shotClock = Math.max(this.shotClock, 14);
    }

    announce(text, sub, big) { this.hud.announce(text, sub, big); }

    // ---------------------------------------------------------------- main update
    update(dt) {
      dt = Math.min(dt, 1 / 30);
      if ((HL.Input.pressed('Escape') || HL.Input.pressed('KeyP')) && !HL.Main.isSettingsFromGame()) { this.togglePause(); }
      if (this.paused) { this.render(); return; }
      this.time += dt; this.stateT += dt;

      if (this.state === 'intro') {
        if (this.stateT > 2.4) { this.state = 'live'; this.stateT = 0; HL.Audio.whistle(); }
      } else if (this.state === 'live' || this.state === 'inbound') {
        if (this.state === 'live') {
          this.clock -= dt;
          if (this.ball.state === 'held' || this.ball.state === 'pass') this.shotClock -= dt;
          if (this.shotClock <= 0 && this.ball.state !== 'shot') { this.violation('SHOT CLOCK VIOLATION'); }
          if (this.clock <= 0) { this.clock = 0; if (this.ball.state !== 'shot') this.endQuarter(); }
        }
      } else if (this.state === 'dead') {
        if (this.stateT > 1.5) this.setupInbound(this.nextOffense);
      } else if (this.state === 'break') {
        if (this.stateT > 3) {
          this.quarter++;
          this.clock = this.quarter > 4 ? Math.min(60, this.settings.quarter * 60) : this.settings.quarter * 60;
          this.formation(this.quarter % 2 === 0 ? 1 : 0);
          this.state = 'intro'; this.stateT = 0;
          this.hud.banner(this.quarter > 4 ? 'OVERTIME' : 'QUARTER ' + this.quarter, this.teams[0].abbr + ' ' + this.teams[0].score + '  -  ' + this.teams[1].score + ' ' + this.teams[1].abbr, 2.2);
        }
      } else if (this.state === 'final') {
        if (this.stateT > 4 && !this.ended) { this.ended = true; this.finish(); }
      }

      this.updateControl();
      const canPlay = this.state === 'live' || this.state === 'inbound';
      this.players.forEach((p) => {
        p.cooldown = Math.max(0, p.cooldown - dt); p.stun = Math.max(0, p.stun - dt); p.wantsBall = Math.max(0, p.wantsBall - dt);
        if (canPlay) {
          if (this.isUserControlled(p) && this.state === 'live' && !HL.autoplay) this.userInput(p, dt);
          else this.ai(p, dt);
        } else {
          this.idleAI(p, dt);
        }
        this.updateAction(p, dt);
        this.integrate(p, dt);
      });
      this.separate();
      this.updateBall(dt);
      this.updateTrail(dt);
      this.players.forEach((p) => this.updateModel(p, dt));

      this.excite = Math.max(0.15, this.excite - dt * 0.25);
      this.world.update(dt, this.excite);
      HL.Audio.update(dt);
      this.updateCamera(dt);
      this.hud.update(this, dt);
      const jk = this.teams[0].score + '|' + this.teams[1].score + '|' + Math.ceil(this.clock);
      if (jk !== this.lastJumbo) {
        this.lastJumbo = jk;
        this.world.setJumbo({ a: this.teams[0].abbr, b: this.teams[1].abbr, sa: String(this.teams[0].score), sb: String(this.teams[1].score), clock: 'Q' + Math.min(this.quarter, 4) + (this.quarter > 4 ? ' OT' : '') + '  ' + HL.HUD.fmtClock(this.clock) });
      }
      this.render();
    }

    render() { this.renderer.render(this.scene, this.camera); }

    togglePause() {
      if (this.state === 'final') return;
      this.paused = !this.paused;
      this.hud.pause(this.paused);
    }

    updateControl() {
      const ps = this.teams[0].players;
      ps.forEach((p) => { p.model.ring.visible = false; p.model.arrow.visible = false; });
      if (this.settings.control === 'handler') {
        if (this.ball.state === 'held' && this.ball.owner && this.ball.owner.team === 0) this.controlled = this.ball.owner;
        if (HL.Input.pressed('KeyQ') && this.offense === 1) {
          let best = null, bd = 1e9; ps.forEach((p) => { const d = hdist(p.pos, this.ball.pos); if (d < bd) { bd = d; best = p; } });
          if (best) this.controlled = best;
        }
      } else this.controlled = this.user;
      this.controlled.model.ring.visible = true;
      this.controlled.model.arrow.visible = true;
      this.controlled.model.arrow.rotation.y = this.time * 3;
    }

    // ---------------------------------------------------------------- user input
    userInput(p, dt) {
      const I = HL.Input;
      let mx = 0, mz = 0;
      if (I.down('KeyA') || I.down('ArrowLeft')) mx -= 1;
      if (I.down('KeyD') || I.down('ArrowRight')) mx += 1;
      if (I.down('KeyW') || I.down('ArrowUp')) mz -= 1;
      if (I.down('KeyS') || I.down('ArrowDown')) mz += 1;
      const sprint = I.down('ShiftLeft') || I.down('ShiftRight');
      const len = Math.hypot(mx, mz);
      const hasBall = this.ball.state === 'held' && this.ball.owner === p;
      let spd = p.maxSpeed * (sprint ? 1.32 : 1) * (hasBall ? 0.92 : 1) * (p.boost > 0 ? 1.25 : 1);
      if (p.action && (p.action.type === 'shoot' || p.action.type === 'dunk' || p.action.type === 'layup')) spd = 0;
      p.target.set(len ? mx / len * spd : 0, 0, len ? mz / len * spd : 0);
      p.desiredVel = p.target.clone();
      p.sprinting = sprint && len > 0;
      this.inputDir = len ? new V3(mx / len, 0, mz / len) : null;

      if (hasBall && !p.action) {
        if (I.pressed('Space')) {
          const d = this.distToHoop(p);
          if (d < 3.2 && (sprint || d < 1.9)) this.startFinish(p);
          else this.startJumper(p);
        } else if (I.pressed('KeyE')) {
          const t = this.choosePassTarget(p, this.inputDir);
          if (t) this.pass(p, t);
        } else if (I.pressed('KeyF') && p.cooldown <= 0) {
          this.juke(p);
        }
      } else if (p.action && p.action.type === 'shoot' && p.action.userHeld && !p.action.released) {
        if (!I.down('Space')) this.releaseJumper(p);
      } else if (!hasBall) {
        if (this.offense === p.team && this.ball.state === 'held') {
          if (I.pressed('KeyE')) { p.wantsBall = 1.5; this.hud.toast('Calling for the ball!'); }
          if (I.pressed('Space') && p.y <= 0) this.jump(p, 3.4);
        } else {
          if (I.pressed('Space') && p.y <= 0 && !p.action) this.blockJump(p);
          if (I.pressed('KeyE') && p.cooldown <= 0) this.trySteal(p, true);
        }
      }
    }

    // ---------------------------------------------------------------- AI
    ai(p, dt) {
      const b = this.ball;
      p.decide -= dt;
      const think = p.decide <= 0;
      if (think) p.decide = rand(0.18, 0.35);
      p.sprinting = false;
      let tgt = null, speedMul = 0.85;

      if (this.state === 'inbound') {
        tgt = this.inboundTarget(p);
        speedMul = 1;
      } else if (b.state === 'loose' || (b.state === 'shot' && b.flight && b.flight.t > 0.55)) {
        // Rebound / loose ball scramble
        const land = this.landingSpot();
        const myDist = hdist(p.pos, land);
        const teamDists = this.teams[p.team].players.map((q) => hdist(q.pos, land)).sort((a, c) => a - c);
        if (myDist <= teamDists[Math.min(1, teamDists.length - 1)] + 0.01 || myDist < 3) { tgt = land; speedMul = 1.2; p.sprinting = true; }
        else tgt = this.offense === p.team ? this.spotFor(p.team, p.slot) : this.defTarget(p);
        // Jump for rebound
        if (b.state === 'loose' && p.y <= 0 && !p.action && myDist < 1.3 && b.vel.y < 0 && b.pos.y > 2.0 && b.pos.y < 3.4) this.jump(p, 3.6);
      } else if (this.offense === p.team) {
        if (b.state === 'held' && b.owner === p) tgt = this.aiHandler(p, think);
        else if (b.state === 'pass' && b.flight && b.flight.to === p) { tgt = b.flight.end.clone(); speedMul = 0.6; }
        else {
          // Off-ball movement
          if (p.cut > 0) p.cut -= dt;
          else if (think && Math.random() < 0.025) p.cut = rand(1.2, 2.0);
          if (p.cut > 0) { const hx = this.attackX(p.team); tgt = new V3(hx - Math.sign(hx) * 1.6, 0, (p.slot % 2 ? -1.2 : 1.2)); p.sprinting = true; speedMul = 1.1; }
          else tgt = this.spotFor(p.team, p.slot);
          // Spread from ball handler
          if (b.owner && b.owner !== p && hdist(tgt, b.owner.pos) < 2.5) tgt.z += tgt.z >= b.owner.pos.z ? 2.5 : -2.5;
        }
      } else {
        tgt = this.defTarget(p);
        speedMul = 1.0 * (0.85 + this.diff.def * 0.15);
        const man = this.opponents(p)[p.slot];
        // Steal attempts
        if (b.state === 'held' && b.owner === man && hdist(p.pos, man.pos) < 1.4 && p.cooldown <= 0 && think) {
          if (Math.random() < 0.018 * this.diff.def * (p.r.steal / 80)) this.trySteal(p, false);
        }
        if (man && hdist(p.pos, man.pos) > 2.5) { p.sprinting = true; speedMul = 1.15; }
        else if (b.owner === man) speedMul = 0.78 + this.diff.def * 0.12;
      }

      if (p.stun > 0) speedMul *= 0.25;
      const to = tgt.clone().sub(p.pos); to.y = 0;
      const d = to.length();
      const spd = p.maxSpeed * speedMul * (p.sprinting ? 1.2 : 1);
      if (d > 0.15) to.multiplyScalar(Math.min(spd, d * 3) / d); else to.set(0, 0, 0);
      if (p.action && (p.action.type === 'shoot' || p.action.type === 'dunk' || p.action.type === 'layup')) to.set(0, 0, 0);
      p.desiredVel = to;
    }

    idleAI(p, dt) {
      p.desiredVel = new V3();
      if (this.state === 'final' && p.team === this.winnerTeam && !p.action) p.action = { type: 'celebrate', t: 0, dur: 99 };
    }

    defTarget(p) {
      const man = this.opponents(p)[p.slot];
      const defHoop = new V3(this.attackX(man.team), 0, 0);
      const hasBall = this.ball.owner === man && this.ball.state === 'held';
      const toHoop = defHoop.clone().sub(man.pos); toHoop.y = 0;
      const dHoop = toHoop.length() || 1;
      let gap = hasBall ? 1.25 + (1 - this.diff.def) * 0.9 : 1.6 + Math.min(2, dHoop * 0.1);
      if (dHoop > 16) gap = 3.0; // man is in backcourt: sag off
      const t = man.pos.clone().add(toHoop.multiplyScalar(Math.min(gap, dHoop - 0.3) / dHoop));
      // Help defense: shade toward ball
      if (!hasBall && this.ball.owner) { t.lerp(this.ball.owner.pos, 0.15); }
      return t;
    }

    inboundTarget(p) {
      const ib = this.inbound;
      if (p === ib.passer) return ib.spot.clone();
      if (p === ib.receiver) return ib.recvSpot.clone();
      if (p.team === this.offense) { const s = this.spotFor(p.team, p.slot); s.x = s.x * 0.2 + ib.spot.x * 0.25; return s; }
      return this.defTarget(p);
    }

    aiHandler(p, think) {
      const hx = this.attackX(p.team), sg = Math.sign(hx);
      const d = this.distToHoop(p);
      const near = this.nearestOpp(p);
      if (!p.action && think) {
        const open = near.d;
        const shotQ = this.shotQuality(p);
        const user = this.controlled;
        const userWants = user.team === p.team && user.wantsBall > 0 && user !== p;
        p.holdT = (p.holdT || 0) + 0.27;
        if (userWants && Math.random() < 0.85) { this.pass(p, user); return p.pos.clone(); }
        if (d < 2.4 && (open > 0.8 || Math.random() < 0.5)) { this.startFinish(p); return p.pos.clone(); }
        if (this.shotClock < 2.5) { if (d < 3) this.startFinish(p); else this.startJumper(p); return p.pos.clone(); }
        const shootChance = shotQ > 0.4 ? 0.42 : shotQ > 0.32 ? 0.2 : shotQ > 0.26 ? 0.06 : 0.01;
        if (d < 8.6 && Math.random() < shootChance * (open > 1.4 ? 1 : 0.5) * (p.holdT > 2 ? 1.4 : 0.8)) { this.startJumper(p); return p.pos.clone(); }
        // Pass logic — AI teammates of the user like to feed the star
        let passP = (open < 1.0 ? 0.12 : 0.04) + (p.holdT > 4 ? 0.15 : 0);
        if (p.team === 0 && user !== p && user.team === 0) passP += 0.06;
        if (Math.abs(p.pos.x - hx) > 16) passP *= 0.3;
        if (Math.random() < passP) {
          const t = this.choosePassTarget(p, null, p.team === 0 ? user : null);
          if (t) { this.pass(p, t); return p.pos.clone(); }
        }
        if (open < 1.0 && Math.random() < 0.08 * (p.r.handle / 80) && p.cooldown <= 0) this.juke(p);
      }
      // Drive lane
      if (!p.lane || Math.random() < 0.01) p.lane = rand(-3.5, 3.5);
      let tx = hx - sg * (near.d > 1.2 ? 0.8 : 3.0), tz = p.lane * (near.d > 1.2 ? 0.3 : 1);
      if (near.d < 1.1 && near.p) tz = p.pos.z + (p.pos.z > near.p.pos.z ? 2.5 : -2.5); // dribble around
      p.sprinting = Math.abs(p.pos.x - hx) > 14 || near.d > 2;
      return new V3(tx, 0, tz);
    }

    shotQuality(p) {
      const d = this.distToHoop(p);
      const three = this.isThree(p.pos, p.team);
      const near = this.nearestOpp(p).d;
      const attr = d < 3 ? p.r.inside : three ? p.r.three : p.r.shot;
      let base = d < 2 ? 0.66 : d < 4.5 ? 0.52 : d < 6.5 ? 0.48 : !three ? 0.45 : d < 8.2 ? 0.41 : 0.2;
      base *= 0.55 + attr / 100 * 0.6;
      if (near < 0.75) base *= 0.6; else if (near < 1.3) base *= 0.85; else if (near > 2.5) base *= 1.1;
      return base;
    }

    isThree(pos, team) {
      const hx = this.attackX(team);
      return Math.abs(pos.z) > C.CORNER_Z || Math.hypot(pos.x - hx, pos.z) > C.THREE_R;
    }

    choosePassTarget(p, dir, prefer) {
      let best = null, bs = -1e9;
      this.mates(p).forEach((q) => {
        const open = this.nearestOpp(q).d;
        const v = q.pos.clone().sub(p.pos); v.y = 0; const dist = v.length(); v.normalize();
        let s = Math.min(open, 4) * 1.0 - Math.abs(dist - 6) * 0.15;
        s += (this.distToHoop(p) - this.distToHoop(q)) * 0.12;
        if (dir) s += v.dot(dir) * 4;
        if (prefer && q === prefer) s += 2.2;
        if (s > bs) { bs = s; best = q; }
      });
      return best;
    }

    // ---------------------------------------------------------------- actions
    jump(p, v) { p.vy = v; p.y = 0.001; }

    blockJump(p) { this.jump(p, 3.3 + p.r.block / 100 * 0.9); p.action = { type: 'block', t: 0, dur: 0.75 }; p.blockAt = this.time; }

    juke(p) {
      p.cooldown = 1.4; p.boost = 0.55;
      const d = this.nearestOpp(p);
      if (d.p && d.d < 1.8) {
        const chance = 0.3 + (p.r.handle - d.p.r.def) / 120;
        if (Math.random() < chance) { d.p.stun = 0.7; if (p.team === 0) this.announce('ANKLES!', p.info.short + ' breaks ' + d.p.info.short); HL.Audio.cheer(0.4); this.excite += 0.3; }
      }
      HL.Audio.sneaker();
      p.jukeT = 0.35;
    }

    trySteal(p, isUser) {
      p.cooldown = isUser ? 0.9 : 1.6;
      p.action = { type: 'steal', t: 0, dur: 0.35 };
      const b = this.ball;
      if (b.state !== 'held' || !b.owner || b.owner.team === p.team) return;
      const h = b.owner;
      const dd = hdist(p.pos, h.pos);
      if (dd > 1.6) return;
      let chance = 0.12 + (p.r.steal - h.r.handle) / 200 + (isUser ? 0.12 : 0);
      if (h.action) chance += 0.15;
      if (Math.random() < clamp(chance, 0.03, isUser ? 0.5 : 0.35)) {
        p.stats.stl++;
        HL.Audio.steal(); HL.Audio.cheer(0.4); this.excite += 0.4;
        this.announce(p.team === 0 ? 'STOLEN!' : 'TURNOVER', p.info.short + ' with the steal');
        h.action = null;
        this.giveBall(p); this.changePossession(p.team);
      }
    }

    startJumper(p) {
      p.action = { type: 'shoot', t: 0, dur: 1.4, userHeld: this.isUserControlled(p) && !HL.autoplay, released: false, aiRelease: PERFECT_T + rand(-0.06, 0.06) };
      p.vel.multiplyScalar(0.2);
      p.holdT = 0;
      this.contestStart(p);
    }

    releaseJumper(p) {
      const a = p.action; a.released = true;
      let timing = 'good';
      const err = a.t - PERFECT_T;
      if (a.userHeld) {
        const win = 0.045 * this.diff.green * (0.8 + p.r.shot / 250);
        const ae = Math.abs(err);
        timing = ae <= win ? 'perfect' : ae <= win * 2.4 ? 'good' : ae <= win * 4.5 ? (err < 0 ? 'early' : 'late') : (err < 0 ? 'very early' : 'very late');
        this.hud.meterResult(timing);
        if (timing === 'perfect') HL.Audio.meterGreen();
      }
      this.shoot(p, timing);
    }

    startFinish(p) {
      const hx = this.attackX(p.team);
      const near = this.nearestOpp(p);
      const canDunk = p.r.dunk >= 70 && (p.sprinting || p.r.dunk > 85 || near.d > 2) && this.distToHoop(p) < 3.3;
      const hoop = new V3(hx, 0, 0);
      const dir = hoop.clone().sub(p.pos); dir.y = 0; const dist = dir.length(); dir.normalize();
      p.facing = Math.atan2(dir.x, dir.z);
      p.holdT = 0;
      if (canDunk && Math.random() < 0.85) {
        const end = hoop.clone().sub(dir.clone().multiplyScalar(0.55));
        p.action = { type: 'dunk', t: 0, dur: 1.15, from: p.pos.clone(), end, slammed: false, peak: Math.max(0.55, 3.3 - p.info.height * 1.32) };
      } else {
        const end = p.pos.clone().add(dir.clone().multiplyScalar(Math.max(0, Math.min(1.4, dist - 0.9))));
        p.action = { type: 'layup', t: 0, dur: 0.8, from: p.pos.clone(), end, released: false };
      }
      this.contestStart(p);
    }

    contestStart(shooter) {
      // AI defenders react to the shot with a block attempt
      this.opponents(shooter).forEach((d) => {
        if (this.isUserControlled(d)) return;
        const dist = hdist(d.pos, shooter.pos);
        if (dist < 1.9 && d.y <= 0 && !d.action && Math.random() < 0.35 + d.r.block / 250 * this.diff.def) {
          setTimeout(() => { if (!d.action && d.y <= 0) this.blockJump(d); }, rand(80, 260));
        }
      });
    }

    pass(p, t) {
      const b = this.ball;
      p.action = { type: 'pass', t: 0, dur: 0.3 };
      const from = p.pos.clone(); from.y = 1.3 * p.model.scale;
      const dist = hdist(p.pos, t.pos);
      const dur = clamp(dist / 15, 0.22, 1.1);
      const lead = t.vel.clone().multiplyScalar(dur * 0.8);
      const end = t.pos.clone().add(lead); end.y = 1.25;
      end.x = clamp(end.x, -14, 14); end.z = clamp(end.z, -7.4, 7.4);
      // Interceptions
      let receiver = t;
      for (const d of this.opponents(p)) {
        const ap = d.pos.clone().sub(from); ap.y = 0; const seg = end.clone().sub(from); seg.y = 0;
        const L = seg.length(); if (L < 0.01) continue;
        const proj = clamp(ap.dot(seg) / (L * L), 0, 1);
        if (proj < 0.15 || proj > 0.9) continue;
        const closest = from.clone().add(seg.multiplyScalar(proj)); closest.y = 0;
        const off = Math.hypot(d.pos.x - closest.x, d.pos.z - closest.z);
        if (off < 0.55 && Math.random() < (d.r.steal / 100) * 0.22 * (this.isUserControlled(d) ? 1.8 : this.diff.def)) {
          receiver = d; end.copy(d.pos); end.y = 1.2; break;
        }
      }
      b.state = 'pass'; b.owner = null; b.lastTouch = p.team;
      b.flight = { from, end, to: receiver, t: 0, dur, arc: dist > 9 ? 1.6 : 0.35, passer: p };
      this.passer = p;
      HL.Audio.click();
    }

    shoot(p, timing) {
      const b = this.ball;
      const hx = this.attackX(p.team);
      const d = this.distToHoop(p);
      const three = this.isThree(p.pos, p.team);
      let prob = this.shotQuality(p);
      if (p.team === 1) prob *= this.diff.ai;
      if (p.team === 0) prob += this.ballCfg.bonus / 100;
      if (p.team === 0 && p === this.user && this.onFire) prob += 0.1;
      if (timing === 'perfect') prob = Math.max(prob * 1.6, this.nearestOpp(p).d < 0.9 ? 0.6 : 0.9);
      else if (timing === 'good') prob *= 1.08;
      else if (timing === 'early' || timing === 'late') prob *= 0.55;
      else if (timing === 'very early' || timing === 'very late') prob *= 0.12;
      // Contest from jumping defenders
      let blocked = null;
      this.opponents(p).forEach((dfd) => {
        const dist = hdist(dfd.pos, p.pos);
        if (dist < 1.8 && (dfd.y > 0.05 || (dfd.blockAt && this.time - dfd.blockAt < 0.4))) {
          prob *= 0.7;
          const bc = (dfd.r.block / 100) * 0.38 * (1.8 - dist) / 1.8 * (this.isUserControlled(dfd) ? 1.5 : this.diff.def) * (d < 3 ? 1.3 : 0.8);
          if (!blocked && Math.random() < bc) blocked = dfd;
        }
      });
      prob = clamp(prob, 0.02, 0.97);
      const make = !blocked && Math.random() < prob;
      p.stats.fga++; if (three) p.stats.tpa++;
      const from = this.model_hand(p);
      const hoop = new V3(hx, C.RIM_Y + 0.05, 0);
      const to = hoop.clone();
      let miss = null;
      if (!make) {
        const airball = timing === 'very early' || timing === 'very late';
        const ang = Math.random() * Math.PI * 2;
        const r = airball ? 0.75 : 0.2 + Math.random() * 0.08;
        to.x += Math.cos(ang) * r; to.z += Math.sin(ang) * r;
        miss = { airball, dir: new V3(Math.cos(ang), 0, Math.sin(ang)) };
      }
      b.state = 'shot'; b.owner = null; b.lastTouch = p.team;
      b.flight = {
        from, to, t: 0, dur: 0.7 + d * 0.055, arc: 1.4 + d * 0.16, make, miss, shooter: p, pts: three ? 3 : 2,
        blocked, blockAt: 0.18, kind: 'jumper', timing,
      };
      HL.Audio.click();
    }

    model_hand(p) {
      const v = new V3(); p.model.root.updateMatrixWorld(true); p.model.handWorld(true, v);
      if (!isFinite(v.y) || v.y < 1) { v.copy(p.pos); v.y = p.info.height + 0.3 + p.y; }
      return v;
    }

    updateAction(p, dt) {
      const a = p.action; if (!a) return;
      a.t += dt;
      if (a.type === 'shoot') {
        // scripted jump
        const jt = clamp((a.t - 0.12) / 0.75, 0, 1);
        p.y = Math.sin(jt * Math.PI) * (0.35 + p.r.spd / 100 * 0.15);
        if (!a.released) {
          if (!a.userHeld && a.t >= a.aiRelease) this.releaseJumper(p);
          else if (a.userHeld && a.t >= 1.0) this.releaseJumper(p);
        }
        if (a.t >= 0.95 && a.released) { p.action = null; p.y = 0; }
      } else if (a.type === 'dunk') {
        const k = clamp(a.t / 0.62, 0, 1);
        const e = 1 - Math.pow(1 - k, 2);
        p.pos.lerpVectors(a.from, a.end, e);
        if (a.t < 0.62) p.y = Math.sin(k * Math.PI * 0.5) * a.peak;
        else if (a.t < 0.9) p.y = a.peak; // hang on the rim
        else p.y = Math.max(0, a.peak * (1 - (a.t - 0.9) / 0.25));
        if (!a.slammed && a.t >= 0.6) { a.slammed = true; this.slam(p); }
        if (a.t >= a.dur) { p.action = null; p.y = 0; }
      } else if (a.type === 'layup') {
        const k = clamp(a.t / 0.5, 0, 1);
        p.pos.lerpVectors(a.from, a.end, k);
        p.y = Math.sin(clamp(a.t / 0.75, 0, 1) * Math.PI) * 0.6;
        if (!a.released && a.t >= 0.42) { a.released = true; this.layupRelease(p); }
        if (a.t >= a.dur) { p.action = null; p.y = 0; }
      } else if (a.t >= a.dur) {
        p.action = null;
      }
    }

    slam(p) {
      const b = this.ball;
      const near = this.nearestOpp(p);
      let make = Math.random() < 0.82 + p.r.dunk / 600;
      let blocker = null;
      if (near.d < 1.3 && near.p.y > 0.2 && Math.random() < near.p.r.block / 100 * 0.25) { make = false; blocker = near.p; }
      p.stats.fga++;
      const hoop = this.hoopObj(p.team);
      if (make) {
        hoop.shake = 1.2; hoop.swish = 1;
        b.state = 'score'; b.owner = null; b.pos.set(this.attackX(p.team), C.RIM_Y - 0.05, 0); b.vel.set(0, -4, 0);
        this.score(p, 2, near.d < 1.3 ? 'posterized' : 'dunk');
        HL.Audio.dunk(); HL.Audio.rim();
      } else {
        b.state = 'loose'; b.owner = null; b.pos.set(this.attackX(p.team) - Math.sign(this.attackX(p.team)) * 0.2, C.RIM_Y + 0.1, 0);
        b.vel.set(-Math.sign(this.attackX(p.team)) * rand(2, 4), rand(2, 4), rand(-2, 2)); b.rimHit = true; b.noGrab = p; b.noGrabT = 0.4;
        if (blocker) { blocker.stats.blk++; this.announce('REJECTED!', blocker.info.short + ' denies the dunk', true); HL.Audio.cheer(0.9); this.excite += 0.8; }
        else { this.announce('RIMMED OUT', ''); HL.Audio.rim(); hoop.shake = 1; }
      }
    }

    layupRelease(p) {
      const b = this.ball;
      const hx = this.attackX(p.team);
      let prob = 0.45 + p.r.inside / 100 * 0.35;
      if (p.team === 1) prob *= this.diff.ai;
      if (p.team === 0) prob += this.ballCfg.bonus / 100;
      let blocked = null;
      this.opponents(p).forEach((d) => {
        const dist = hdist(d.pos, p.pos);
        if (dist < 1.6) {
          prob *= 0.78;
          if ((d.y > 0.05 || (d.blockAt && this.time - d.blockAt < 0.4)) && !blocked && Math.random() < d.r.block / 100 * 0.45 * (this.isUserControlled(d) ? 1.5 : this.diff.def)) blocked = d;
        }
      });
      const make = !blocked && Math.random() < clamp(prob, 0.05, 0.92);
      p.stats.fga++;
      const from = this.model_hand(p);
      const to = new V3(hx, C.RIM_Y + 0.05, 0);
      let miss = null;
      if (!make) { const ang = Math.random() * Math.PI * 2; to.x += Math.cos(ang) * 0.22; to.z += Math.sin(ang) * 0.22; miss = { dir: new V3(Math.cos(ang), 0, Math.sin(ang)) }; }
      b.state = 'shot'; b.owner = null; b.lastTouch = p.team;
      b.flight = { from, to, t: 0, dur: 0.5, arc: 0.55, make, miss, shooter: p, pts: 2, blocked, blockAt: 0.25, kind: 'layup' };
    }

    // ---------------------------------------------------------------- scoring/rules
    score(p, pts, kind) {
      const team = this.teams[p.team];
      team.score += pts;
      p.stats.pts += pts; p.stats.fgm++; if (pts === 3) p.stats.tpm++;
      // assist
      if (p.lastPasser && this.time - p.lastPassTime < 4 && p.lastPasser.team === p.team) p.lastPasser.stats.ast++;
      p.lastPasser = null;
      const userTeam = p.team === 0;
      this.excite += userTeam ? 1.0 : 0.5;
      HL.Audio.cheer(userTeam ? 1.0 : 0.45);
      const name = p.info.short;
      if (kind === 'posterized') this.announce('POSTERIZED!', name + ' throws it down!', true);
      else if (kind === 'dunk') this.announce(['SLAM DUNK!', 'BOOM!', 'JAM!'][(Math.random() * 3) | 0], name + ' with authority', true);
      else if (pts === 3) this.announce(['SPLASH!', 'BANG!', 'FROM DOWNTOWN!'][(Math.random() * 3) | 0], name + ' for three', true);
      else this.announce(['BUCKET!', 'GOOD!', 'AND IT FALLS'][(Math.random() * 3) | 0], name + ' for two');
      if (p === this.user) {
        this.userStreak++;
        if (this.userStreak >= 3 && !this.onFire) { this.onFire = true; this.hud.toast('🔥 ' + name + ' IS ON FIRE! +10% shooting'); }
      } else if (p.team === 0) { /* teammates don't break the streak */ }
      this.state = 'dead'; this.stateT = 0; this.nextOffense = 1 - p.team;
      this.shotClock = 24;
      if (this.clock <= 0) this.endQuarter();
    }

    userMissed() { this.userStreak = 0; if (this.onFire) { this.onFire = false; this.hud.toast('Cooled off…'); } }

    violation(text) {
      HL.Audio.whistle();
      this.announce(text, 'Turnover');
      this.state = 'dead'; this.stateT = 0; this.nextOffense = 1 - this.offense;
      this.ball.state = 'dead'; this.ball.owner = null;
      this.players.forEach((p) => { if (p.action && p.action.type !== 'celebrate') p.action = null; });
    }

    outOfBounds() {
      HL.Audio.whistle();
      this.announce('OUT OF BOUNDS', (1 - this.ball.lastTouch) === 0 ? this.teams[0].abbr + ' ball' : this.teams[1].abbr + ' ball');
      this.state = 'dead'; this.stateT = 0; this.nextOffense = 1 - this.ball.lastTouch;
      this.ball.state = 'dead';
    }

    setupInbound(team) {
      if (this.clock <= 0) { this.endQuarter(); return; }
      this.offense = team; this.shotClock = 24;
      const defX = -this.attackX(team);
      const sg = Math.sign(defX);
      const spot = new V3(sg * 14.5, 0, 1.8);
      const mates = this.teams[team].players;
      let passer = mates.slice().sort((a, b) => hdist(a.pos, spot) - hdist(b.pos, spot))[0];
      if (passer === this.user && mates.length > 1 && this.settings.control === 'player') passer = mates.find((m) => m !== this.user);
      let receiver = mates.find((m) => m !== passer && m === this.user) || mates.find((m) => m !== passer);
      const recvSpot = new V3(sg * 10.5, 0, -1.5);
      this.inbound = { passer, receiver, spot, recvSpot, t: 0 };
      // Teleport passer if very far to keep the pace up
      if (hdist(passer.pos, spot) > 6) { passer.pos.copy(spot); passer.pos.x -= sg * 1.5; }
      this.ball.state = 'held'; this.ball.owner = passer; this.ball.flight = null; this.ball.lastTouch = team;
      passer.action = null;
      this.state = 'inbound'; this.stateT = 0;
    }

    updateInbound(dt) {
      const ib = this.inbound; if (!ib) return;
      ib.t += dt;
      const ready = hdist(ib.passer.pos, ib.spot) < 0.5;
      if ((ready && ib.t > 0.8) || ib.t > 3.0) {
        if (ib.t > 3.0) ib.passer.pos.copy(ib.spot);
        this.pass(ib.passer, ib.receiver);
        this.state = 'live'; this.stateT = 0; this.inbound = null;
      }
    }

    endQuarter() {
      if (this.state === 'break' || this.state === 'final') return;
      HL.Audio.buzzer();
      this.players.forEach((p) => { if (p.action && p.action.type !== 'celebrate') p.action = null; });
      if (this.ball.state === 'held' || this.ball.state === 'pass') { this.ball.state = 'dead'; this.ball.owner = null; }
      const [a, b] = [this.teams[0].score, this.teams[1].score];
      if (this.quarter >= 4 && a !== b) {
        this.state = 'final'; this.stateT = 0; this.winnerTeam = a > b ? 0 : 1;
        this.hud.banner('FINAL', this.teams[0].abbr + ' ' + a + '  -  ' + b + ' ' + this.teams[1].abbr, 4);
        HL.Audio.cheer(1.5); this.excite = 2;
        return;
      }
      this.state = 'break'; this.stateT = 0;
      this.hud.banner(this.quarter === 2 ? 'HALFTIME' : this.quarter >= 4 ? 'TIED — OVERTIME!' : 'END OF Q' + this.quarter, this.teams[0].abbr + ' ' + a + '  -  ' + b + ' ' + this.teams[1].abbr, 3);
    }

    finish() {
      const res = {
        won: this.teams[0].score > this.teams[1].score,
        home: this.teams[0].score, away: this.teams[1].score,
        homeName: this.teams[0].name, awayName: this.teams[1].name, opponentId: this.opts.opponentId,
        userStats: this.user.stats, userName: this.user.info.name,
        box: this.players.map((p) => ({ team: p.team, name: p.info.short, pos: p.info.pos, ...p.stats })),
        oppOvr: this.teams[1].ovr,
      };
      if (this.onEnd) this.onEnd(res);
    }

    // ---------------------------------------------------------------- physics
    integrate(p, dt) {
      if (p.boost > 0) p.boost -= dt;
      if (p.jukeT > 0) p.jukeT -= dt;
      const dv = p.desiredVel || new V3();
      const scripted = p.action && (p.action.type === 'dunk' || p.action.type === 'layup');
      if (!scripted) {
        const acc = 22 * dt;
        const diff = dv.clone().sub(p.vel); const L = diff.length();
        if (L > acc) diff.multiplyScalar(acc / L);
        p.vel.add(diff);
        if (p.action && p.action.type === 'shoot') p.vel.multiplyScalar(0.85);
        p.pos.addScaledVector(p.vel, dt);
      } else p.vel.set(0, 0, 0);
      // generic jump physics (when not scripted by an action)
      const scriptedY = p.action && (p.action.type === 'shoot' || p.action.type === 'dunk' || p.action.type === 'layup');
      if (!scriptedY && (p.y > 0 || p.vy > 0)) {
        p.vy -= 12 * dt; p.y += p.vy * dt;
        if (p.y <= 0) { p.y = 0; p.vy = 0; }
      }
      p.pos.x = clamp(p.pos.x, -15.2, 15.2); p.pos.z = clamp(p.pos.z, -8.2, 8.2);
      // facing
      const sp = Math.hypot(p.vel.x, p.vel.z);
      let face = null;
      const defending = this.offense !== p.team && (this.ball.state === 'held' || this.ball.state === 'pass');
      if (p.action && (p.action.type === 'shoot' || p.action.type === 'layup' || p.action.type === 'dunk')) face = Math.atan2(this.attackX(p.team) - p.pos.x, -p.pos.z);
      else if (defending && this.ball.owner) face = Math.atan2(this.ball.owner.pos.x - p.pos.x, this.ball.owner.pos.z - p.pos.z);
      else if (this.ball.state === 'pass' && this.ball.flight && this.ball.flight.to === p) face = Math.atan2(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z);
      else if (sp > 0.4) face = Math.atan2(p.vel.x, p.vel.z);
      if (face !== null) {
        let df = face - p.facing; while (df > Math.PI) df -= Math.PI * 2; while (df < -Math.PI) df += Math.PI * 2;
        p.facing += df * Math.min(1, dt * 10);
      }
      if (sp > 4 && Math.random() < dt * 0.6) HL.Audio.sneaker();
    }

    separate() {
      const ps = this.players;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if ((a.action && a.action.type === 'dunk') || (b.action && b.action.type === 'dunk')) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz), min = 0.62;
        if (d < min && d > 0.0001) {
          const push = (min - d) / 2; const nx = dx / d, nz = dz / d;
          a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
        }
      }
    }

    landingSpot() {
      const b = this.ball;
      if (b.state === 'shot' && b.flight) { const t = b.flight.to.clone(); t.y = 0; const h = this.attackX(b.flight.shooter.team); t.x -= Math.sign(h) * 1.2; return t; }
      const p = b.pos.clone(), v = b.vel.clone();
      for (let i = 0; i < 100; i++) {
        v.y -= G * 0.02; p.addScaledVector(v, 0.02);
        if (v.y < 0 && p.y < 1.6) break;
      }
      p.y = 0; p.x = clamp(p.x, -14, 14); p.z = clamp(p.z, -7.4, 7.4);
      return p;
    }

    updateBall(dt) {
      const b = this.ball;
      if (b.noGrabT > 0) { b.noGrabT -= dt; if (b.noGrabT <= 0) b.noGrab = null; }
      if (this.state === 'inbound') this.updateInbound(dt);

      if (b.state === 'held' && b.owner) {
        const p = b.owner;
        const a = p.action;
        if (a && (a.type === 'shoot' || a.type === 'dunk' || a.type === 'layup' || a.type === 'pass' || a.type === 'celebrate')) {
          const v = this.model_hand(p);
          const fwd = new V3(Math.sin(p.facing), 0, Math.cos(p.facing));
          b.pos.copy(v).addScaledVector(fwd, 0.12);
          if (a.type === 'shoot') { b.pos.x -= Math.cos(p.facing) * 0.25; b.pos.z += Math.sin(p.facing) * 0.25; }
        } else if (this.state === 'inbound' && p === (this.inbound && this.inbound.passer)) {
          b.pos.set(p.pos.x + Math.sin(p.facing) * 0.35, 1.3, p.pos.z + Math.cos(p.facing) * 0.35);
        } else {
          const speed = Math.hypot(p.vel.x, p.vel.z);
          const prev = Math.sin(b.dribble);
          b.dribble += dt * (7 + speed * 1.3);
          const cur = Math.sin(b.dribble);
          if (prev > 0 && cur <= 0 && hdist(p.pos, this.camLook) < 25) { if (p === this.controlled || Math.random() < 0.4) HL.Audio.dribble(); }
          const right = new V3(Math.cos(p.facing), 0, -Math.sin(p.facing));
          const fwd = new V3(Math.sin(p.facing), 0, Math.cos(p.facing));
          const side = p.jukeT > 0 ? -Math.cos((p.jukeT / 0.35) * Math.PI) : 1;
          b.pos.copy(p.pos).addScaledVector(right, 0.32 * side).addScaledVector(fwd, 0.3 + speed * 0.04);
          b.pos.y = 0.12 + Math.abs(Math.sin(b.dribble)) * 0.85 * p.model.scale;
        }
        b.mesh.rotation.x += dt * 8;
      } else if (b.state === 'pass') {
        const f = b.flight; f.t += dt;
        const k = clamp(f.t / f.dur, 0, 1);
        b.pos.lerpVectors(f.from, f.end, k); b.pos.y += Math.sin(k * Math.PI) * f.arc;
        b.mesh.rotation.z -= dt * 12;
        if (k >= 1) {
          const r = f.to;
          if (hdist(r.pos, f.end) < 2.6) {
            if (r.team !== f.passer.team) {
              r.stats.stl++; this.announce(r.team === 0 ? 'PICKED OFF!' : 'INTERCEPTED', r.info.short + ' jumps the lane'); HL.Audio.steal(); HL.Audio.cheer(0.5);
              this.changePossession(r.team);
            } else { r.lastPasser = f.passer; r.lastPassTime = this.time; }
            this.giveBall(r); r.holdT = 0;
          } else {
            b.state = 'loose'; b.vel.set((f.end.x - f.from.x) / f.dur * 0.5, 0, (f.end.z - f.from.z) / f.dur * 0.5);
          }
        }
      } else if (b.state === 'shot') {
        const f = b.flight; f.t += dt;
        const k = clamp(f.t / f.dur, 0, 1);
        b.pos.lerpVectors(f.from, f.to, k); b.pos.y += Math.sin(k * Math.PI) * f.arc;
        b.mesh.rotation.z += dt * 10 * Math.sign(this.attackX(f.shooter.team));
        if (f.blocked && k >= f.blockAt) {
          const blk = f.blocked; blk.stats.blk++;
          b.state = 'loose'; b.lastTouch = blk.team;
          const away = f.from.clone().sub(f.to); away.y = 0; away.normalize();
          b.vel.set(away.x * rand(3, 6) + rand(-1.5, 1.5), rand(1, 3.5), away.z * rand(3, 6) + rand(-1.5, 1.5));
          this.announce(blk.team === 0 ? 'BLOCKED!' : 'SWATTED!', blk.info.short + ' gets a piece', true);
          HL.Audio.board(); HL.Audio.cheer(0.9); this.excite += 0.8;
          if (f.shooter === this.user) this.userMissed();
          b.flight = null;
        } else if (k >= 1) {
          const hoop = this.hoopObj(f.shooter.team);
          if (f.make) {
            b.state = 'score'; b.pos.copy(f.to); b.vel.set(0, -3.2, 0);
            hoop.swish = 1;
            if (f.timing === 'perfect' || Math.random() < 0.6) HL.Audio.swish(); else { HL.Audio.rim(); HL.Audio.swish(); hoop.shake = 0.4; }
            this.score(f.shooter, f.pts, 'shot');
          } else {
            if (f.shooter === this.user) this.userMissed();
            b.state = 'loose'; b.rimHit = !f.miss.airball;
            const dir = f.miss.dir;
            if (f.miss.airball) {
              b.vel.set((f.to.x - f.from.x) / f.dur, -2, (f.to.z - f.from.z) / f.dur);
              this.announce('AIRBALL', '', false); HL.Audio.cheer(0.2);
            } else {
              b.vel.set(dir.x * rand(1.5, 3.8) - Math.sign(this.attackX(f.shooter.team)) * rand(0.5, 1.5), rand(2.2, 4.6), dir.z * rand(1.5, 3.8));
              HL.Audio.rim(); hoop.shake = 0.8;
            }
            b.noGrab = f.shooter; b.noGrabT = 0.25;
          }
          b.flight = null;
        }
      } else if (b.state === 'score') {
        b.vel.y -= G * dt; b.pos.addScaledVector(b.vel, dt);
        if (b.pos.y < 0.12) { b.pos.y = 0.12; b.vel.y = Math.abs(b.vel.y) * 0.55; b.vel.x += rand(-0.5, 0.5); b.vel.z += rand(-0.5, 0.5); }
        b.vel.x *= 0.99; b.vel.z *= 0.99;
      } else if (b.state === 'loose' || b.state === 'dead') {
        b.vel.y -= G * dt; b.pos.addScaledVector(b.vel, dt);
        if (b.pos.y < 0.12) {
          b.pos.y = 0.12;
          if (Math.abs(b.vel.y) > 1.2) HL.Audio.dribble();
          b.vel.y = Math.abs(b.vel.y) * 0.62; b.vel.x *= 0.82; b.vel.z *= 0.82;
          if (b.vel.y < 0.4) b.vel.y = 0;
        }
        // backboard
        for (const sg of [-1, 1]) {
          const bx = sg * C.BOARD_X;
          if (Math.abs(b.pos.x - bx) < 0.14 && b.pos.y > 2.9 && b.pos.y < 3.97 && Math.abs(b.pos.z) < 0.92 && Math.sign(b.vel.x) === sg) { b.vel.x = -b.vel.x * 0.6; HL.Audio.board(); }
        }
        b.mesh.rotation.x += b.vel.z * dt * 3; b.mesh.rotation.z -= b.vel.x * dt * 3;
        if (b.state === 'loose' && this.state === 'live') {
          if ((Math.abs(b.pos.x) > 14.1 || Math.abs(b.pos.z) > 7.6) && b.pos.y < 1.5) { this.outOfBounds(); }
          else this.tryPickup();
        }
      }
      b.mesh.position.copy(b.pos);
    }

    tryPickup() {
      const b = this.ball;
      let best = null, bd = 1e9;
      for (const p of this.players) {
        if (p === b.noGrab) continue;
        if (p.action && (p.action.type === 'dunk' || p.action.type === 'layup' || p.action.type === 'shoot')) continue;
        const d = hdist(p.pos, b.pos);
        const reach = p.info.height * 1.22 + p.y + (p.y > 0 ? 0.35 : 0);
        if (d < 0.7 && b.pos.y < reach && d < bd) { best = p; bd = d; }
      }
      if (!best) return;
      const wasOffense = this.offense;
      if (b.pos.y > 1.6) { best.stats.reb++; if (best.team === 0 && b.rimHit) this.hud.toast(best.info.short + ' rebound'); }
      best.action = null;
      this.giveBall(best); best.holdT = 0;
      if (best.team !== wasOffense) this.changePossession(best.team);
      else if (b.rimHit) this.changePossession(best.team, true);
      b.rimHit = false;
    }

    updateTrail(dt) {
      if (!this.trail.length) return;
      const b = this.ball;
      const moving = b.state === 'shot' || b.state === 'pass' || (b.state === 'loose' && b.vel.length() > 3) || (this.onFire && b.owner === this.user);
      this.trailT += dt;
      if (moving && this.trailT > 0.016) {
        this.trailT = 0;
        const t = this.trail[this.trailIdx++ % this.trail.length];
        t.m.position.copy(b.pos); t.life = 1;
      }
      this.trail.forEach((t) => {
        if (t.life > 0) { t.life -= dt * 2.6; t.m.material.opacity = Math.max(0, t.life) * 0.7; t.m.scale.setScalar(0.4 + t.life * 0.9); }
        else t.m.material.opacity = 0;
      });
    }

    updateModel(p, dt) {
      const m = p.model;
      m.root.position.set(p.pos.x, p.y, p.pos.z);
      m.root.rotation.y = p.facing;
      const sp = Math.hypot(p.vel.x, p.vel.z) / 7;
      const hasBall = this.ball.owner === p && this.ball.state === 'held';
      let action = p.action ? p.action.type : (hasBall ? (this.state === 'inbound' ? 'hold' : 'dribble') : 'none');
      if (action === 'layup') action = 'shoot';
      const t = p.action ? (p.action.type === 'shoot' ? p.action.t / 0.6 : p.action.t / Math.max(0.01, p.action.dur)) : 0;
      const defending = this.offense !== p.team && this.state === 'live' && this.ball.state === 'held';
      m.animate(dt, { speed: Math.min(1, sp), stance: defending && !p.action ? 0.8 : 0, action, t: p.action && p.action.type === 'celebrate' ? p.action.t : t, dribblePhase: this.ball.dribble });
      // Ring color: blue on offense, red on defense
      if (m.ring.visible) m.ring.material.color.setHex(this.onFire ? 0xff6a00 : this.offense === p.team ? 0x38bdf8 : 0xf43f5e);
    }

    // ---------------------------------------------------------------- camera
    updateCamera(dt) {
      const b = this.ball;
      const mode = this.settings.camera;
      const focus = b.pos.clone();
      if (b.owner) focus.lerp(b.owner.pos, 0.5);
      let pos, look;
      if (this.state === 'intro' && this.quarter === 1 && this.stateT < 2.4) {
        const a = this.stateT * 0.5;
        pos = new V3(Math.sin(a) * 16, 9 + this.stateT * 1.2, Math.cos(a) * 18);
        look = new V3(0, 1.5, 0);
        this.camPos.lerp(pos, 0.08); this.camLook.lerp(look, 0.1);
      } else {
        const fx = clamp(focus.x, -11, 11);
        if (mode === 'close') { pos = new V3(fx * 0.9, 6.5, 13 + focus.z * 0.3); look = new V3(fx, 1.3, focus.z * 0.4); }
        else if (mode === 'wide') { pos = new V3(fx * 0.6, 15, 27); look = new V3(fx * 0.75, 0.5, 0); }
        else if (mode === 'baseline') {
          const sg = this.offense === 0 ? 1 : -1;
          pos = new V3(focus.x - sg * 11, 7.5, focus.z * 0.5); look = new V3(focus.x + sg * 6, 1.5, focus.z * 0.3);
        } else { pos = new V3(fx * 0.8, 8.2, 16 + focus.z * 0.15); look = new V3(fx * 0.9, 1.0, focus.z * 0.25); }
        const k = 1 - Math.pow(0.02, dt);
        this.camPos.lerp(pos, k); this.camLook.lerp(look, k * 1.2);
      }
      // Shake on big plays
      const shake = Math.max(0, this.excite - 1) * 0.04;
      this.camera.position.set(this.camPos.x + rand(-shake, shake), this.camPos.y + rand(-shake, shake), this.camPos.z);
      this.camera.lookAt(this.camLook);
    }
  }

  return Game;
})();
