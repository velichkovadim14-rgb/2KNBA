// ---------------------------------------------------------------------------
// Boot, render loop, menu background and game flow
// ---------------------------------------------------------------------------
HL.Main = (function () {
  let renderer, clock, game = null;
  let menu = null; // {world, camera, star, ball, t}
  let settingsFromGame = false;

  function qualityRatio(q) { return q === 'low' ? 0.7 : q === 'medium' ? 1 : Math.min(window.devicePixelRatio || 1, 2); }

  function initRenderer() {
    const canvas = document.getElementById('gl');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    applySettings();
    window.addEventListener('resize', onResize);
  }

  function onResize() {
    renderer.setSize(innerWidth, innerHeight, false);
    if (menu) { menu.camera.aspect = innerWidth / innerHeight; menu.camera.updateProjectionMatrix(); }
  }

  function applySettings() {
    const s = HL.Save.get().settings;
    renderer.setPixelRatio(qualityRatio(s.quality));
    renderer.setSize(innerWidth, innerHeight, false);
    if (renderer.shadowMap.enabled !== !!s.shadows) {
      renderer.shadowMap.enabled = !!s.shadows;
      const scenes = [menu && menu.world.scene, game && game.scene].filter(Boolean);
      scenes.forEach((sc) => sc.traverse((o) => {
        if (o.isDirectionalLight) o.castShadow = !!s.shadows;
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; });
      }));
    }
    HL.Audio.applySettings();
    if (game) document.getElementById('hint').classList.toggle('hidden', !s.hints);
  }

  // ---- Menu background: arena with your star dribbling under the lights
  function buildMenu() {
    const world = HL.World.build('arena', { c1: 0xc8102e, c2: 0xffffff }, { c1: 0x1d3f8f, c2: 0xffffff });
    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 900);
    menu = { world, camera, star: null, ball: null, t: 0 };
    world.setJumbo({ a: 'HOOP', b: 'LGND', sa: '26', sb: '26', clock: 'WELCOME' });
    refreshMenuStar();
  }

  function refreshMenuStar() {
    if (!menu) return;
    const s = HL.Save.get();
    const sc = menu.world.scene;
    if (menu.star) sc.remove(menu.star.root);
    if (menu.ball) sc.remove(menu.ball);
    const info = HL.DATA.players.find((p) => p.id === s.player);
    menu.star = HL.Models.makePlayer(info, { c1: 0xc8102e, c2: 0xffffff });
    menu.star.root.position.set(8.5, 0, 1.5);
    sc.add(menu.star.root);
    menu.ball = HL.Models.makeBall(HL.DATA.balls.find((b) => b.id === s.ball));
    sc.add(menu.ball);
  }

  function updateMenu(dt) {
    const m = menu; m.t += dt;
    const a = m.t * 0.08;
    m.camera.position.set(8.5 + Math.cos(a) * 6.5, 2.4 + Math.sin(m.t * 0.2) * 0.4, 1.5 + Math.sin(a) * 6.5);
    m.camera.lookAt(9.5, 1.6, 1.0);
    const st = m.star;
    st.root.rotation.y = Math.PI / 2 + Math.sin(m.t * 0.5) * 0.6;
    const dp = m.t * 7;
    st.animate(dt, { speed: 0.05, action: 'dribble', dribblePhase: dp });
    const f = st.root.rotation.y;
    const right = new THREE.Vector3(Math.cos(f), 0, -Math.sin(f)), fwd = new THREE.Vector3(Math.sin(f), 0, Math.cos(f));
    m.ball.position.copy(st.root.position).addScaledVector(right, 0.32).addScaledVector(fwd, 0.3);
    m.ball.position.y = 0.12 + Math.abs(Math.sin(dp)) * 0.85 * st.scale;
    m.ball.rotation.x += dt * 6;
    const prevS = Math.sin(dp - dt * 7), curS = Math.sin(dp);
    if (prevS > 0 && curS <= 0 && HL.UI.current() === 'main') HL.Audio.dribble();
    m.world.update(dt, 0.2);
    renderer.render(m.world.scene, m.camera);
  }

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.1);
    if (game) game.update(dt);
    else if (menu) updateMenu(dt);
    HL.Input.endFrame();
  }

  // ---- Game flow
  function startGame(oppId, courtId) {
    const loading = document.getElementById('loading');
    loading.querySelector('.ld-txt').textContent = 'ENTERING THE ARENA…';
    loading.classList.remove('fade'); loading.style.display = 'flex';
    setTimeout(() => {
      document.querySelectorAll('.screen').forEach((e) => e.classList.add('hidden'));
      document.getElementById('topbar').classList.add('hidden');
      HL.Input.active = true;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      game = new HL.Game(renderer, { opponentId: oppId, courtId, onEnd: endGame });
      game.render();
      loading.classList.add('fade');
      setTimeout(() => { loading.style.display = 'none'; }, 500);
    }, 60);
  }

  function computeRewards(res) {
    const s = HL.Save.get();
    const d = HL.DATA.difficulties.find((x) => x.id === s.settings.difficulty);
    const lines = [];
    let coins = 0, xp = 0, unlocked = null;
    if (res.quit) {
      lines.push(['Forfeit', 0]);
      xp = 0;
    } else if (res.won) {
      const opp = HL.DATA.teams.find((t) => t.id === res.opponentId);
      lines.push(['Victory bonus', Math.round(200 * d.reward)]);
      lines.push(['Opponent strength (' + opp.ovr + ' OVR)', Math.round(opp.ovr * 4 * d.reward)]);
      const margin = res.home - res.away;
      if (margin > 0) lines.push(['Winning margin (+' + margin + ')', Math.min(200, margin * 8)]);
      if (!s.beaten.includes(opp.id)) {
        lines.push(['First win vs ' + opp.name, 300]);
        s.beaten.push(opp.id);
        const idx = HL.DATA.teams.findIndex((t) => t.id === opp.id);
        if (idx + 1 >= s.unlocked && idx + 1 < HL.DATA.teams.length) { s.unlocked = idx + 2; unlocked = HL.DATA.teams[idx + 1].city + ' ' + HL.DATA.teams[idx + 1].name; }
      }
      xp = 150 + opp.ovr;
      s.wins++;
    } else {
      lines.push(['Participation', 50]);
      xp = 60;
      s.losses++;
    }
    if (!res.quit) {
      const u = res.userStats;
      const perf = u.pts * 4 + u.ast * 6 + u.reb * 3 + u.stl * 8 + u.blk * 8;
      if (perf > 0) lines.push(['Your performance', perf]);
    }
    coins = lines.reduce((a, b) => a + b[1], 0);
    s.coins += coins;
    const levels = HL.Save.addXP(xp);
    s.history.unshift({ opp: res.opponentId, home: res.home, away: res.away, won: res.won });
    s.history = s.history.slice(0, 20);
    HL.Save.save();
    return { lines, coins, xp, levels, unlocked };
  }

  function endGame(res) {
    const rw = computeRewards(res);
    teardownGame();
    HL.UI.showResults(res, rw);
  }

  function teardownGame() {
    if (!game) return;
    game.dispose();
    game = null;
    HL.Input.active = false;
    HL.HUD.hide();
    document.getElementById('pauseMenu').classList.add('hidden');
  }

  function quitGame() {
    if (!game) return;
    const res = {
      quit: true, won: false, home: game.teams[0].score, away: game.teams[1].score,
      homeName: game.teams[0].name, awayName: game.teams[1].name, opponentId: game.opts.opponentId,
      userStats: game.user.stats, userName: game.user.info.name,
      box: game.players.map((p) => ({ team: p.team, name: p.info.short, pos: p.info.pos, ...p.stats })),
    };
    HL.Save.get().losses++;
    endGame(res);
  }

  function openSettingsInGame() {
    settingsFromGame = true;
    document.getElementById('pauseMenu').classList.add('hidden');
    document.getElementById('hud').style.visibility = 'hidden';
    HL.UI.show('settings');
  }

  function closeSettingsInGame() {
    document.getElementById('hud').style.visibility = '';
    if (game && game.paused) document.getElementById('pauseMenu').classList.remove('hidden');
    settingsFromGame = false;
  }

  function boot() {
    HL.Save.load();
    initRenderer();
    clock = new THREE.Clock();
    HL.UI.init();
    buildMenu();
    onResize();
    loop();

    document.getElementById('btnResume').onclick = () => { if (game) game.togglePause(); };
    document.getElementById('btnQuit').onclick = () => { if (confirm('Quit this game? It counts as a loss.')) quitGame(); };
    document.getElementById('btnPauseSettings').onclick = () => openSettingsInGame();

    const loading = document.getElementById('loading');
    setTimeout(() => {
      loading.classList.add('fade');
      setTimeout(() => { loading.style.display = 'none'; }, 500);
      const cs = document.getElementById('clickStart');
      cs.classList.remove('hidden');
      const go = () => {
        cs.classList.add('hidden');
        window.removeEventListener('keydown', go); cs.removeEventListener('click', go);
        HL.Audio.init();
        HL.UI.show('main');
      };
      window.addEventListener('keydown', go); cs.addEventListener('click', go);
    }, 400);
  }

  window.addEventListener('load', boot);

  return { startGame, applySettings, refreshMenuStar, closeSettingsInGame, quitGame, game: () => game, isSettingsFromGame: () => settingsFromGame };
})();
