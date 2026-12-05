// ---------------------------------------------------------------------------
// HUD (in-game overlay) and menu screens
// ---------------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const hex = (c) => '#' + new THREE.Color(c).getHexString();

HL.HUD = (function () {
  let annT = 0, bannerT = 0, toastT = 0, meterTextT = 0;
  let lastHome = -1, lastAway = -1;
  const v = new THREE.Vector3();

  function fmtClock(s) {
    s = Math.max(0, s);
    if (s < 10) return s.toFixed(1);
    const m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  }

  function setupMatch(g) {
    $('#hud').classList.remove('hidden');
    $('#sbHomeAbbr').textContent = g.teams[0].abbr; $('#sbAwayAbbr').textContent = g.teams[1].abbr;
    const h = $('.sb-team.home'), a = $('.sb-team.away');
    h.style.background = `linear-gradient(90deg, ${hex(g.teams[0].colors.c1)}, ${shade(g.teams[0].colors.c1)})`;
    a.style.background = `linear-gradient(90deg, ${shade(g.teams[1].colors.c1)}, ${hex(g.teams[1].colors.c1)})`;
    h.style.color = '#fff'; a.style.color = '#fff';
    $('#hint').classList.toggle('hidden', !g.settings.hints);
    $('#pauseMenu').classList.add('hidden');
    lastHome = lastAway = -1;
  }
  function shade(c) { const col = new THREE.Color(c); col.multiplyScalar(0.55); return '#' + col.getHexString(); }

  function update(g, dt) {
    if (g.teams[0].score !== lastHome) { lastHome = g.teams[0].score; pop('#sbHome', lastHome); }
    if (g.teams[1].score !== lastAway) { lastAway = g.teams[1].score; pop('#sbAway', lastAway); }
    const q = g.quarter;
    $('#sbQuarter').textContent = q > 4 ? 'OT' : ['1ST', '2ND', '3RD', '4TH'][q - 1];
    $('#sbClock').textContent = fmtClock(g.clock);
    const sc = Math.ceil(Math.max(0, g.shotClock));
    const sb = $('#sbShot'); sb.textContent = g.state === 'live' ? sc : '—'; sb.classList.toggle('low', g.state === 'live' && sc <= 5);
    $('#possession').textContent = g.state === 'live' || g.state === 'inbound' ? '◆ ' + g.teams[g.offense].abbr + ' BALL' : '';
    $('#fireBadge').classList.toggle('hidden', !g.onFire);

    // Shot meter
    const p = g.controlled;
    const meter = $('#meter');
    if (p && p.action && p.action.type === 'shoot' && p.action.userHeld && g.settings.meter) {
      meter.classList.remove('hidden');
      v.set(p.pos.x, p.y + p.info.height * 0.7, p.pos.z).project(g.camera);
      const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
      meter.style.left = (x + 45) + 'px'; meter.style.top = (y - 70) + 'px';
      const total = 0.9, perfect = 0.55;
      const win = 0.045 * g.diff.green * (0.8 + p.r.shot / 250);
      $('#meterFill').style.height = Math.min(100, (p.action.t / total) * 100) + '%';
      const gEl = $('#meterGreen');
      gEl.style.bottom = ((perfect - win) / total * 100) + '%';
      gEl.style.height = (win * 2 / total * 100) + '%';
      meter.dataset.x = x; meter.dataset.y = y;
    } else if (!meter.classList.contains('hidden') && meterTextT <= 0) {
      meter.classList.add('hidden'); meter.classList.remove('perfect');
    }
    if (meterTextT > 0) { meterTextT -= dt; if (meterTextT <= 0) { $('#meterText').style.opacity = 0; meter.classList.add('hidden'); meter.classList.remove('perfect'); } }

    if (annT > 0) { annT -= dt; }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('#banner').classList.remove('show'); }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').classList.remove('show'); }
  }

  function pop(sel, val) {
    const el = $(sel); el.textContent = val;
    el.classList.remove('score-pop'); void el.offsetWidth; el.classList.add('score-pop');
  }

  function announce(text, sub, big) {
    const el = $('#announce');
    el.querySelector('.ann-main').textContent = text; el.querySelector('.ann-sub').textContent = sub || '';
    el.classList.toggle('big', !!big);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    annT = 1.8;
  }

  function banner(main, sub, dur) {
    const el = $('#banner');
    el.querySelector('.bn-main').textContent = main; el.querySelector('.bn-sub').textContent = sub || '';
    el.classList.add('show'); bannerT = dur || 2;
  }

  function toast(text) { const el = $('#toast'); el.textContent = text; el.classList.add('show'); toastT = 2.2; }

  function meterResult(timing) {
    const t = $('#meterText'); const m = $('#meter');
    const colors = { perfect: '#22c55e', good: '#facc15', early: '#fb923c', late: '#fb923c', 'very early': '#ef4444', 'very late': '#ef4444' };
    t.textContent = timing === 'perfect' ? 'EXCELLENT!' : timing.toUpperCase();
    t.style.color = colors[timing] || '#fff';
    t.style.left = (parseFloat(m.dataset.x || innerWidth / 2) + 52) + 'px'; t.style.top = (parseFloat(m.dataset.y || innerHeight / 2) - 105) + 'px';
    t.style.opacity = 1; meterTextT = 0.9;
    if (timing === 'perfect') m.classList.add('perfect');
  }

  function pause(on) { $('#pauseMenu').classList.toggle('hidden', !on); }
  function hide() { $('#hud').classList.add('hidden'); $('#banner').classList.remove('show'); $('#announce').classList.remove('show'); }

  return { setupMatch, update, announce, banner, toast, meterResult, pause, hide, fmtClock };
})();

// ---------------------------------------------------------------------------
HL.UI = (function () {
  let current = 'main', prev = 'main';
  let selOpp = null, selCourt = null, shopTab = 'balls';
  let ballImgs = {};
  const S = () => HL.Save.get();
  const ATTRS = [['spd', 'SPEED'], ['shot', 'MID-RANGE'], ['three', '3-POINT'], ['inside', 'INSIDE'], ['dunk', 'DUNK'], ['pass', 'PASSING'], ['handle', 'HANDLES'], ['def', 'DEFENSE'], ['steal', 'STEAL'], ['block', 'BLOCK']];
  const COURT_SWATCH = {
    arena: 'linear-gradient(135deg,#c98b4f 0 60%,#1d3f8f 60% 100%)', gym: 'linear-gradient(135deg,#e2b779 0 60%,#7a1f1f 60%)',
    rooftop: 'linear-gradient(135deg,#2d6cb3 0 60%,#0b0f1a 60%)', beach: 'linear-gradient(135deg,#1aa39a 0 50%,#ff9a5a 50% 75%,#e8c48a 75%)',
    neon: 'linear-gradient(135deg,#131020 0 45%,#ff2bd6 45% 55%,#22e8ff 55% 65%,#131020 65%)',
  };

  function coinHtml(n) { return `<span class="coin"></span>${n.toLocaleString()}`; }
  function ovrColor(o) { return o >= 90 ? '#c084fc' : o >= 80 ? '#facc15' : o >= 70 ? '#4ade80' : '#94a3b8'; }

  function refreshTop() {
    const s = S();
    $('#tbCoins').textContent = s.coins.toLocaleString();
    $('#tbLevel').textContent = s.teamLevel;
    $('#tbRecord').textContent = s.wins + '-' + s.losses;
    $('#tbXp').style.width = (s.teamXP / HL.Save.xpForLevel(s.teamLevel) * 100) + '%';
  }

  function show(name) {
    if (name === 'back') name = HL.Main.isSettingsFromGame() ? 'game' : 'main';
    $$('.screen').forEach((e) => e.classList.add('hidden'));
    if (name !== current) prev = current;
    current = name;
    if (name === 'game') { $('#topbar').classList.add('hidden'); HL.Main.closeSettingsInGame(); return; }
    $('#topbar').classList.toggle('hidden', name === 'results' || HL.Main.isSettingsFromGame());
    const el = $('#scr-' + name); if (el) el.classList.remove('hidden');
    $('#topbar .brand').style.visibility = name === 'main' ? 'hidden' : '';
    refreshTop();
    if (name === 'main') renderMain();
    if (name === 'setup') renderSetup();
    if (name === 'myteam') renderTeam();
    if (name === 'players') renderPlayers();
    if (name === 'shop') renderShop();
    if (name === 'settings') renderSettings();
  }

  function renderMain() {
    const s = S();
    const star = HL.DATA.players.find((p) => p.id === s.player);
    $('#mmStar').textContent = star.name;
    $('#mmStarInfo').textContent = star.pos + ' · OVR ' + (HL.DATA.ovrOf(star.r) + s.playerBoost) + ' · ' + s.teamCity + ' ' + s.teamName;
    const next = HL.DATA.teams[Math.min(s.unlocked, HL.DATA.teams.length) - 1];
    $('#mmNext').textContent = next.city + ' ' + next.name + ' (' + next.ovr + ' OVR)';
  }

  // ---- Setup
  function rewardFor(team) {
    const d = HL.DATA.difficulties.find((x) => x.id === S().settings.difficulty);
    return Math.round((200 + team.ovr * 4) * d.reward);
  }
  function renderSetup() {
    const s = S();
    if (!selOpp || HL.DATA.teams.findIndex((t) => t.id === selOpp) >= s.unlocked) selOpp = HL.DATA.teams[Math.min(s.unlocked, HL.DATA.teams.length) - 1].id;
    if (!selCourt || !s.ownedCourts.includes(selCourt)) selCourt = s.ownedCourts.includes(s.court) ? s.court : 'arena';
    $('#oppList').innerHTML = HL.DATA.teams.map((t, i) => {
      const locked = i >= s.unlocked;
      return `<div class="opp ${locked ? 'locked' : ''} ${t.id === selOpp ? 'sel' : ''}" data-opp="${t.id}">
        <div class="crest" style="background:${hex(t.c1)};color:${hex(t.c2)}">${t.abbr}</div>
        <div><div class="o-name">${locked ? '🔒 ' : ''}${t.city} ${t.name}</div><div class="o-sub">${locked ? 'Beat the previous team to unlock' : 'Win: ' + rewardFor(t) + '+ coins'}</div></div>
        <div class="o-ovr" style="color:${ovrColor(t.ovr)}">${t.ovr}</div>
        ${s.beaten.includes(t.id) ? '<div class="beaten">✔ BEATEN</div>' : ''}
      </div>`;
    }).join('');
    $('#courtList').innerHTML = HL.DATA.courts.map((c) => {
      const owned = s.ownedCourts.includes(c.id);
      return `<div class="court ${owned ? '' : 'locked'} ${c.id === selCourt ? 'sel' : ''}" data-court="${c.id}">
        <div class="swatch" style="background:${COURT_SWATCH[c.type]}"></div><b>${owned ? '' : '🔒 '}${c.name}</b><span>${owned ? c.desc : 'Unlock in the Shop'}</span></div>`;
    }).join('');
    const opp = HL.DATA.teams.find((t) => t.id === selOpp);
    const star = HL.DATA.players.find((p) => p.id === s.player);
    const myOvr = HL.Save.teamOvr();
    $('#matchup').innerHTML = `
      <div class="side"><span>${s.teamCity.toUpperCase()}</span><b>${s.teamName.toUpperCase()}</b><div class="ovr" style="color:${ovrColor(myOvr)}">${myOvr}</div><span>Starring ${star.name}</span></div>
      <div class="vs">VS</div>
      <div class="side"><span>${opp.city.toUpperCase()}</span><b>${opp.name.toUpperCase()}</b><div class="ovr" style="color:${ovrColor(opp.ovr)}">${opp.ovr}</div><span>${HL.DATA.difficulties.find((d) => d.id === s.settings.difficulty).name} · ${s.settings.teamSize}v${s.settings.teamSize}</span></div>`;
    $$('#oppList .opp').forEach((el) => el.onclick = () => { if (el.classList.contains('locked')) return; HL.Audio.click(); selOpp = el.dataset.opp; renderSetup(); });
    $$('#courtList .court').forEach((el) => el.onclick = () => { if (el.classList.contains('locked')) return; HL.Audio.click(); selCourt = el.dataset.court; S().court = selCourt; HL.Save.save(); renderSetup(); });
  }

  // ---- My Team
  function trainCost(ovr) { return Math.round(150 + Math.pow(Math.max(0, ovr - 55), 1.6) * 6); }
  function starCost(boost) { return 400 + boost * 250; }
  function renderTeam() {
    const s = S();
    $('#teamCity').value = s.teamCity; $('#teamName').value = s.teamName;
    $('#mtLevel').textContent = s.teamLevel; $('#mtOvr').textContent = HL.Save.teamOvr(); $('#mtRecord').textContent = s.wins + '-' + s.losses;
    const need = HL.Save.xpForLevel(s.teamLevel);
    $('#mtXpText').textContent = `${s.teamXP} / ${need} XP to level ${s.teamLevel + 1}`;
    $('#mtXp').style.width = (s.teamXP / need * 100) + '%';
    const star = HL.DATA.players.find((p) => p.id === s.player);
    const starOvr = HL.DATA.ovrOf(star.r) + s.playerBoost;
    let html = `<div class="r-row star"><div class="r-num">#${star.num}</div><div><div class="r-name">${star.name} ⭐</div><div class="r-pos">${star.pos} · YOU · +${s.playerBoost} boost</div></div>
      <div class="r-ovr" style="color:${ovrColor(starOvr)}">${starOvr}</div><div class="ovr-bar"><i style="width:${starOvr}%"></i></div>
      <button class="buy-btn" data-star="1" ${s.playerBoost >= 20 || s.coins < starCost(s.playerBoost) ? 'disabled' : ''}>${s.playerBoost >= 20 ? 'MAXED' : 'UPGRADE +1 · ' + coinHtml(starCost(s.playerBoost))}</button></div>`;
    s.teammates.forEach((t, i) => {
      const c = trainCost(t.ovr);
      const active = i < s.settings.teamSize - 1;
      html += `<div class="r-row"><div class="r-num">#${t.num}</div><div><div class="r-name">${t.name}</div><div class="r-pos">${t.pos} · ${active ? 'STARTER' : 'BENCH (plays in 5v5)'}</div></div>
        <div class="r-ovr" style="color:${ovrColor(t.ovr)}">${t.ovr}</div><div class="ovr-bar"><i style="width:${t.ovr}%"></i></div>
        <button class="buy-btn" data-train="${i}" ${t.ovr >= 99 || s.coins < c ? 'disabled' : ''}>${t.ovr >= 99 ? 'MAXED' : 'TRAIN +2 · ' + coinHtml(c)}</button></div>`;
    });
    $('#rosterList').innerHTML = html;
    $$('[data-train]').forEach((b) => b.onclick = () => {
      const t = s.teammates[+b.dataset.train]; const c = trainCost(t.ovr);
      if (s.coins < c) return; s.coins -= c; t.ovr = Math.min(99, t.ovr + 2); HL.Save.save(); HL.Audio.coin(); refreshTop(); renderTeam();
    });
    $$('[data-star]').forEach((b) => b.onclick = () => {
      const c = starCost(s.playerBoost); if (s.coins < c) return; s.coins -= c; s.playerBoost++; HL.Save.save(); HL.Audio.coin(); refreshTop(); renderTeam();
    });
    const saveName = () => {
      s.teamCity = $('#teamCity').value.trim() || 'Your City'; s.teamName = $('#teamName').value.trim() || 'Legends'; HL.Save.save();
    };
    $('#teamCity').onchange = saveName; $('#teamName').onchange = saveName;
  }

  // ---- Players
  function playerCard(p, mode) {
    const s = S();
    const owned = s.ownedPlayers.includes(p.id);
    const sel = s.player === p.id;
    const ovr = HL.DATA.ovrOf(p.r) + (owned ? s.playerBoost : 0);
    const bars = ATTRS.map(([k, n]) => { const val = Math.min(99, p.r[k] + (owned ? s.playerBoost : 0)); return `<div class="attr"><span>${n}</span><div class="bar"><i style="width:${val}%;background:${ovrColor(val)}"></i></div><b>${val}</b></div>`; }).join('');
    let btn;
    if (sel) btn = `<button class="buy-btn equip" disabled>✔ SELECTED</button>`;
    else if (owned) btn = `<button class="buy-btn owned" data-pick="${p.id}">SELECT</button>`;
    else btn = `<button class="buy-btn" data-buyp="${p.id}" ${s.coins < p.price ? 'disabled' : ''}>UNLOCK · ${coinHtml(p.price)}</button>`;
    return `<div class="pcard ${sel ? 'sel' : ''}">
      <div class="pc-top" style="background:linear-gradient(135deg, ${hex(p.skin)}, #0b0f1a)"><div class="pc-num">${p.num}</div><div><div class="pc-ovr" style="color:${ovrColor(ovr)}">${ovr}</div><div class="pc-pos">${p.pos} · ${(p.height * 3.281).toFixed(0)}'${Math.round(((p.height * 3.281) % 1) * 12)}"</div></div></div>
      <div class="pc-body"><div class="pc-name">${owned ? '' : '🔒 '}${p.name}</div><div class="pc-desc">${p.desc}</div>${bars}${btn}</div></div>`;
  }
  function bindPlayerButtons(rerender) {
    $$('[data-pick]').forEach((b) => b.onclick = () => { S().player = b.dataset.pick; HL.Save.save(); HL.Audio.click(); HL.Main.refreshMenuStar(); rerender(); });
    $$('[data-buyp]').forEach((b) => b.onclick = () => {
      const p = HL.DATA.players.find((x) => x.id === b.dataset.buyp); const s = S();
      if (s.coins < p.price) return; s.coins -= p.price; s.ownedPlayers.push(p.id); s.player = p.id; HL.Save.save(); HL.Audio.coin(); refreshTop(); HL.Main.refreshMenuStar(); rerender();
    });
  }
  function renderPlayers() {
    $('#playerCards').innerHTML = HL.DATA.players.map((p) => playerCard(p)).join('');
    bindPlayerButtons(renderPlayers);
  }

  // ---- Shop
  function makeBallImages() {
    if (Object.keys(ballImgs).length) return;
    try {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(256, 256); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping;
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xffffff, 0x333344, 0.9));
      const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(2, 3, 4); sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 10); cam.position.set(0, 0, 0.62);
      HL.DATA.balls.forEach((b) => {
        const m = HL.Models.makeBall(b); m.rotation.set(0.4, 0.6, 0.2); sc.add(m);
        r.render(sc, cam); ballImgs[b.id] = r.domElement.toDataURL();
        sc.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose();
      });
      r.dispose();
      if (r.forceContextLoss) r.forceContextLoss();
    } catch (e) { console.warn('ball previews failed', e); }
  }

  function renderShop() {
    const s = S();
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === shopTab));
    let html = '';
    if (shopTab === 'balls') {
      makeBallImages();
      html = HL.DATA.balls.map((b) => {
        const owned = s.ownedBalls.includes(b.id), eq = s.ball === b.id;
        const btn = eq ? `<button class="buy-btn equip" disabled>✔ EQUIPPED</button>` : owned ? `<button class="buy-btn owned" data-eqb="${b.id}">EQUIP</button>` : `<button class="buy-btn" data-buyb="${b.id}" ${s.coins < b.price ? 'disabled' : ''}>BUY · ${coinHtml(b.price)}</button>`;
        return `<div class="item ${eq ? 'equipped' : ''}"><img src="${ballImgs[b.id] || ''}" alt=""><div class="i-name">${b.name}</div><div class="i-desc">${b.desc}</div>${btn}</div>`;
      }).join('');
    } else if (shopTab === 'players') {
      html = HL.DATA.players.filter((p) => p.price > 0).map((p) => playerCard(p)).join('');
    } else {
      html = HL.DATA.courts.map((c) => {
        const owned = s.ownedCourts.includes(c.id);
        const btn = owned ? `<button class="buy-btn owned" disabled>✔ OWNED</button>` : `<button class="buy-btn" data-buyc="${c.id}" ${s.coins < c.price ? 'disabled' : ''}>BUY · ${coinHtml(c.price)}</button>`;
        return `<div class="item"><div class="swatch" style="background:${COURT_SWATCH[c.type]}"></div><div class="i-name">${c.name}</div><div class="i-desc">${c.desc}</div>${btn}</div>`;
      }).join('');
    }
    $('#shopGrid').className = shopTab === 'players' ? 'player-cards' : 'shop-grid';
    $('#shopGrid').innerHTML = html;
    $$('[data-eqb]').forEach((b) => b.onclick = () => { s.ball = b.dataset.eqb; HL.Save.save(); HL.Audio.click(); HL.Main.refreshMenuStar(); renderShop(); });
    $$('[data-buyb]').forEach((b) => b.onclick = () => {
      const it = HL.DATA.balls.find((x) => x.id === b.dataset.buyb); if (s.coins < it.price) return;
      s.coins -= it.price; s.ownedBalls.push(it.id); s.ball = it.id; HL.Save.save(); HL.Audio.coin(); refreshTop(); HL.Main.refreshMenuStar(); renderShop();
    });
    $$('[data-buyc]').forEach((b) => b.onclick = () => {
      const it = HL.DATA.courts.find((x) => x.id === b.dataset.buyc); if (s.coins < it.price) return;
      s.coins -= it.price; s.ownedCourts.push(it.id); HL.Save.save(); HL.Audio.coin(); refreshTop(); renderShop();
    });
    bindPlayerButtons(renderShop);
  }

  // ---- Settings
  function renderSettings() {
    const st = S().settings;
    $$('.seg').forEach((seg) => {
      const key = seg.dataset.set;
      const opts = seg.dataset.opts.split(',').map((o) => o.split(':'));
      seg.innerHTML = opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
      const cur = String(st[key]);
      seg.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', b.dataset.v === cur);
        b.onclick = () => {
          let val = b.dataset.v;
          if (seg.dataset.num) val = Number(val);
          if (seg.dataset.bool) val = val === 'true';
          st[key] = val; HL.Save.save(); HL.Audio.click(); HL.Main.applySettings(); renderSettings();
        };
      });
    });
    $$('[data-range]').forEach((r) => {
      r.value = st[r.dataset.range];
      r.oninput = () => { st[r.dataset.range] = parseFloat(r.value); HL.Save.save(); HL.Audio.applySettings(); };
    });
  }

  // Two-step confirmation (native confirm() is blocked in some embeds)
  function confirmBtn(btn, prompt, action) {
    const label = btn.innerHTML; let armed = false, timer = null;
    btn.onclick = () => {
      if (!armed) {
        armed = true; btn.innerHTML = `<span class="nb-t">${prompt}</span>`;
        timer = setTimeout(() => { armed = false; btn.innerHTML = label; }, 3000);
        return;
      }
      clearTimeout(timer); armed = false; btn.innerHTML = label; action();
    };
  }

  function init() {
    $$('[data-go]').forEach((b) => b.addEventListener('click', () => { HL.Audio.click(); show(b.dataset.go); }));
    $$('.nav-btn').forEach((b) => b.addEventListener('mouseenter', () => HL.Audio.hover()));
    $$('.tab').forEach((t) => t.onclick = () => { shopTab = t.dataset.tab; HL.Audio.click(); renderShop(); });
    $('#btnStart').onclick = () => { HL.Audio.click(); HL.Main.startGame(selOpp, selCourt); };
    confirmBtn($('#btnReset'), 'CLICK AGAIN TO RESET EVERYTHING', () => { HL.Save.reset(); HL.Main.refreshMenuStar(); HL.Main.applySettings(); renderSettings(); refreshTop(); });
    $('#btnResCont').onclick = () => { HL.Audio.click(); show('main'); };
  }

  // ---- Results
  function showResults(res, rw) {
    $$('.screen').forEach((e) => e.classList.add('hidden'));
    $('#topbar').classList.add('hidden');
    current = 'results';
    $('#scr-results').classList.remove('hidden');
    const t = $('#resTitle'); t.textContent = res.quit ? 'FORFEIT' : res.won ? 'VICTORY' : 'DEFEAT'; t.className = 'res-title ' + (res.won ? 'win' : 'loss');
    $('#resHome').textContent = res.home; $('#resAway').textContent = res.away;
    $('#resHomeName').textContent = res.homeName.toUpperCase(); $('#resAwayName').textContent = res.awayName.toUpperCase();
    const u = res.userStats;
    const pct = u.fga ? Math.round(u.fgm / u.fga * 100) : 0;
    $('#resStats').innerHTML = [['PTS', u.pts], ['REB', u.reb], ['AST', u.ast], ['STL', u.stl], ['BLK', u.blk], ['FG%', pct + '%']].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    const star = res.userName;
    $('#resBox').innerHTML = '<table><tr><th>PLAYER</th><th>POS</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG</th><th>3PT</th></tr>' +
      (res.box || []).map((b, i) => `<tr class="${b.team ? 'away' : ''} ${i === 0 ? 'me' : ''}"><td>${b.name}</td><td>${b.pos}</td><td>${b.pts}</td><td>${b.reb}</td><td>${b.ast}</td><td>${b.stl}</td><td>${b.blk}</td><td>${b.fgm}/${b.fga}</td><td>${b.tpm}/${b.tpa}</td></tr>`).join('') + '</table>';
    $('#resRewards').innerHTML = rw.lines.map(([k, v]) => `<div class="rw"><span>${k}</span><b>+${v.toLocaleString()}</b></div>`).join('') +
      `<div class="rw total"><span>TOTAL COINS</span><b>${coinHtml(rw.coins)}</b></div><div class="rw"><span>TEAM XP</span><b style="color:#93c5fd">+${rw.xp} XP</b></div>`;
    const s = S(); const need = HL.Save.xpForLevel(s.teamLevel);
    $('#resXpText').textContent = `TEAM LEVEL ${s.teamLevel} · ${s.teamXP} / ${need} XP`;
    $('#resXp').style.width = '0%'; setTimeout(() => { $('#resXp').style.width = (s.teamXP / need * 100) + '%'; }, 200);
    $('#resLevelUp').classList.toggle('hidden', !rw.levels);
    if (rw.levels) $('#resLevelUp').textContent = `LEVEL UP! → LV ${s.teamLevel}  ·  All players +${rw.levels} OVR`;
    $('#resUnlock').classList.toggle('hidden', !rw.unlocked);
    if (rw.unlocked) $('#resUnlock').textContent = '🔓 NEW OPPONENT UNLOCKED: ' + rw.unlocked;
    if (rw.coins > 0) setTimeout(() => HL.Audio.coin(), 600);
  }

  return { init, show, refreshTop, showResults, current: () => current, rewardFor, confirmBtn };
})();
