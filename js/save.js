// ---------------------------------------------------------------------------
// Save system (localStorage)
// ---------------------------------------------------------------------------
HL.Save = (function () {
  const KEY = 'hoopLegendsSave_v1';

  function fresh() {
    return {
      coins: 500,
      ownedBalls: ['classic'],
      ownedPlayers: ['jet', 'cross', 'tank'],
      ownedCourts: ['arena', 'gym'],
      ball: 'classic',
      player: 'jet',
      court: 'arena',
      teamName: 'Legends',
      teamCity: 'Your City',
      teamLevel: 1,
      teamXP: 0,
      teammates: HL.DATA.defaultTeammates(),
      playerBoost: 0, // extra rating points earned for your star
      unlocked: 1, // number of ladder teams unlocked
      beaten: [],
      wins: 0,
      losses: 0,
      history: [],
      settings: {
        difficulty: 'pro', quarter: 2, teamSize: 3, camera: 'broadcast', shadows: true,
        quality: 'high', volume: 0.8, crowd: 0.6, meter: true, control: 'player', hints: true,
      },
    };
  }

  let data = fresh();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = fresh();
        data = Object.assign(base, parsed);
        data.settings = Object.assign(base.settings, parsed.settings || {});
      }
    } catch (e) { console.warn('Save load failed', e); }
    return data;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  function reset() { data = fresh(); save(); return data; }

  function xpForLevel(level) { return 300 + (level - 1) * 150; }

  // Adds XP; returns number of levels gained
  function addXP(xp) {
    let gained = 0;
    data.teamXP += xp;
    while (data.teamXP >= xpForLevel(data.teamLevel)) {
      data.teamXP -= xpForLevel(data.teamLevel);
      data.teamLevel++;
      gained++;
      data.playerBoost = Math.min(20, data.playerBoost + 1);
      data.teammates.forEach((t) => { t.ovr = Math.min(99, t.ovr + 1); });
    }
    return gained;
  }

  function teamOvr() {
    const t = data.teammates;
    const star = HL.DATA.players.find((p) => p.id === data.player);
    const starOvr = HL.DATA.ovrOf(star.r) + data.playerBoost;
    return Math.round((starOvr * 2 + t.reduce((a, b) => a + b.ovr, 0)) / (t.length + 2));
  }

  return { load, save, reset, get: () => data, addXP, xpForLevel, teamOvr };
})();
