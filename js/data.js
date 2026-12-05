// ---------------------------------------------------------------------------
// HOOP LEGENDS — static game data (teams, players, balls, courts)
// All teams, players and courts are fictional.
// ---------------------------------------------------------------------------
window.HL = window.HL || {};

HL.DATA = (function () {
  // Playable stars. ratings: spd, shot (mid), three, inside, dunk, pass, def, steal, block, handle
  const players = [
    { id: 'jet', name: 'Marcus "Jet" Vale', short: 'VALE', pos: 'PG', num: 3, height: 1.88,
      skin: 0x8d5524, hair: 0x1a1a1a, price: 0,
      r: { spd: 95, shot: 82, three: 85, inside: 78, dunk: 70, pass: 92, def: 72, steal: 88, block: 40, handle: 95 },
      desc: 'Lightning-quick floor general. Elite handles and passing.' },
    { id: 'cross', name: 'Dante Cross', short: 'CROSS', pos: 'SG', num: 11, height: 1.96,
      skin: 0xc68642, hair: 0x2b1b0e, price: 0,
      r: { spd: 86, shot: 90, three: 94, inside: 76, dunk: 72, pass: 74, def: 74, steal: 76, block: 48, handle: 84 },
      desc: 'Pure sniper. Deadly from anywhere past the arc.' },
    { id: 'tank', name: 'Andre "Tank" Holloway', short: 'HOLLOWAY', pos: 'C', num: 34, height: 2.13,
      skin: 0x5c3a1e, hair: 0x0f0f0f, price: 0,
      r: { spd: 66, shot: 62, three: 40, inside: 94, dunk: 96, pass: 64, def: 90, steal: 52, block: 95, handle: 55 },
      desc: 'Paint beast. Rim protector and thunderous finisher.' },
    { id: 'kaze', name: 'Riku Kazemoto', short: 'KAZEMOTO', pos: 'SF', num: 7, height: 2.01,
      skin: 0xf1c27d, hair: 0x101010, price: 2500,
      r: { spd: 88, shot: 88, three: 86, inside: 88, dunk: 88, pass: 80, def: 84, steal: 80, block: 66, handle: 86 },
      desc: 'Two-way wing. Smooth scorer who locks down the perimeter.' },
    { id: 'blaze', name: 'Leon "Blaze" Okoro', short: 'OKORO', pos: 'PF', num: 23, height: 2.06,
      skin: 0x6b4423, hair: 0x1b1b1b, price: 4000,
      r: { spd: 84, shot: 84, three: 78, inside: 94, dunk: 99, pass: 78, def: 86, steal: 72, block: 84, handle: 80 },
      desc: 'High-flyer. Posterizes anyone foolish enough to jump.' },
    { id: 'ghost', name: 'Viktor "Ghost" Lind', short: 'LIND', pos: 'SG', num: 0, height: 1.98,
      skin: 0xffdbac, hair: 0xd9c27a, price: 7500,
      r: { spd: 92, shot: 95, three: 98, inside: 85, dunk: 82, pass: 88, def: 82, steal: 90, block: 55, handle: 94 },
      desc: 'Legend status. Unguardable shot-maker with ice in his veins.' },
  ];

  // Opponent ladder (beat a team to unlock the next one)
  const teams = [
    { id: 'sharks', city: 'Harbor City', name: 'Sharks', abbr: 'HCS', ovr: 68, c1: 0x0e7c86, c2: 0xf2f2f2 },
    { id: 'vipers', city: 'Desert', name: 'Vipers', abbr: 'DSV', ovr: 72, c1: 0xd98b0b, c2: 0x2a2a2a },
    { id: 'bears', city: 'Granite', name: 'Bears', abbr: 'GRB', ovr: 75, c1: 0x6d4c33, c2: 0xe8d9a8 },
    { id: 'knights', city: 'Neon', name: 'Knights', abbr: 'NNK', ovr: 78, c1: 0x7a1fd1, c2: 0x39ff14 },
    { id: 'storm', city: 'Thunder Bay', name: 'Storm', abbr: 'TBS', ovr: 81, c1: 0x1e3a8a, c2: 0xfacc15 },
    { id: 'titans', city: 'Iron Valley', name: 'Titans', abbr: 'IVT', ovr: 84, c1: 0x4b5563, c2: 0xef4444 },
    { id: 'wolves', city: 'Midnight', name: 'Wolves', abbr: 'MNW', ovr: 87, c1: 0x111827, c2: 0x60a5fa },
    { id: 'dynasty', city: 'Royal', name: 'Dynasty', abbr: 'RYD', ovr: 91, c1: 0x6b21a8, c2: 0xf59e0b },
    { id: 'phantoms', city: 'Eclipse', name: 'Phantoms', abbr: 'ECP', ovr: 95, c1: 0x0a0a0a, c2: 0xe11d48 },
  ];

  const firstNames = ['Jalen', 'Tyrese', 'Malik', 'Devin', 'Isaiah', 'Caleb', 'Omar', 'Luka', 'Nico', 'Theo',
    'Jamal', 'Xavier', 'Andre', 'Kofi', 'Mateo', 'Elijah', 'Darius', 'Rashad', 'Quinn', 'Zion',
    'Brandon', 'Kendrick', 'Marco', 'Ivan', 'Tariq', 'Cole', 'Jaylen', 'Amari', 'Emeka', 'Silas'];
  const lastNames = ['Banks', 'Rivers', 'Stone', 'Wells', 'Carter', 'Hayes', 'Brooks', 'Price', 'Knight', 'Fox',
    'Mercer', 'Duval', 'Reyes', 'Petrov', 'Adeyemi', 'Santos', 'Graves', 'Mills', 'Wade', 'Hart',
    'Monroe', 'Sterling', 'Booker', 'Ellis', 'Nash', 'Okafor', 'Lowry', 'Vance', 'Pierce', 'Harlow'];
  const skins = [0x8d5524, 0xc68642, 0xe0ac69, 0xf1c27d, 0xffdbac, 0x5c3a1e, 0x6b4423, 0x3d2314];
  const positions = ['PG', 'SG', 'SF', 'PF', 'C'];

  // Shop balls. bonus = small shooting bonus (percentage points)
  const balls = [
    { id: 'classic', name: 'Classic Leather', price: 0, color: 0xd35400, seam: 0x1a0d05, bonus: 0, desc: 'The timeless original.' },
    { id: 'street', name: 'Street Grip', price: 300, color: 0x8b4513, seam: 0x000000, bonus: 1, desc: 'Worn-in outdoor rubber. +1% shooting.' },
    { id: 'usa', name: 'Stars & Stripes', price: 600, color: 0xb91c1c, seam: 0xffffff, alt: 0x1d4ed8, bonus: 1, desc: 'Red, white and blue ABA-style. +1% shooting.' },
    { id: 'ice', name: 'Frostbite', price: 900, color: 0x7dd3fc, seam: 0xe0f2fe, emissive: 0x0ea5e9, bonus: 2, desc: 'Cold-blooded. +2% shooting.' },
    { id: 'fire', name: 'Inferno', price: 1400, color: 0xff4500, seam: 0xffd000, emissive: 0xff2200, trail: 0xff6a00, bonus: 2, desc: 'Leaves a blazing trail. +2% shooting.' },
    { id: 'neon', name: 'Neon Pulse', price: 2000, color: 0x111111, seam: 0x39ff14, emissive: 0x39ff14, trail: 0x39ff14, bonus: 3, desc: 'Glows in the dark. +3% shooting.' },
    { id: 'gold', name: '24K Gold', price: 3500, color: 0xffc83d, seam: 0x7a5200, metal: 0.9, trail: 0xffd700, bonus: 4, desc: 'Pure luxury. +4% shooting.' },
    { id: 'galaxy', name: 'Galaxy', price: 5000, color: 0x2e1065, seam: 0xc084fc, emissive: 0x7c3aed, trail: 0xa855f7, bonus: 5, desc: 'Out of this world. +5% shooting.' },
    { id: 'diamond', name: 'Diamond Legend', price: 9000, color: 0xe0f7ff, seam: 0x60a5fa, metal: 1.0, emissive: 0x3b82f6, trail: 0xbfdbfe, bonus: 7, desc: 'The ultimate flex. +7% shooting.' },
  ];

  const courts = [
    { id: 'arena', name: 'Metro Arena', price: 0, type: 'arena', desc: 'Sold-out pro arena under the big lights.' },
    { id: 'gym', name: 'Classic Gym', price: 0, type: 'gym', desc: 'Old-school hardwood and wooden bleachers.' },
    { id: 'rooftop', name: 'Skyline Rooftop', price: 800, type: 'rooftop', desc: 'Night run above the city lights.' },
    { id: 'beach', name: 'Sunset Beach', price: 1500, type: 'beach', desc: 'Golden hour hoops on the boardwalk.' },
    { id: 'neon', name: 'Neon Underground', price: 2500, type: 'neon', desc: 'Glowing warehouse court. Bass in the air.' },
  ];

  const difficulties = [
    { id: 'rookie', name: 'Rookie', ai: 0.75, def: 0.6, green: 1.45, reward: 0.7 },
    { id: 'pro', name: 'Pro', ai: 0.9, def: 0.85, green: 1.15, reward: 1.0 },
    { id: 'allstar', name: 'All-Star', ai: 1.0, def: 1.0, green: 1.0, reward: 1.35 },
    { id: 'hof', name: 'Hall of Fame', ai: 1.12, def: 1.2, green: 0.8, reward: 1.8 },
  ];

  function rng(seed) {
    let s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function hashStr(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // Generates a deterministic roster for a team with a given overall
  function makeRoster(teamId, ovr, count) {
    const rand = rng(hashStr(teamId));
    const roster = [];
    const used = new Set();
    for (let i = 0; i < count; i++) {
      let fn, ln, key;
      do { fn = firstNames[(rand() * firstNames.length) | 0]; ln = lastNames[(rand() * lastNames.length) | 0]; key = ln; } while (used.has(key));
      used.add(key);
      const pos = positions[i % 5];
      const big = pos === 'PF' || pos === 'C';
      const guard = pos === 'PG' || pos === 'SG';
      const v = () => Math.round(ovr + (rand() - 0.5) * 10);
      const clamp = (x) => Math.max(35, Math.min(99, x));
      roster.push({
        name: fn + ' ' + ln, short: ln.toUpperCase(), pos,
        num: [1, 2, 4, 5, 8, 9, 10, 12, 13, 14, 15, 20, 21, 22, 24, 25, 30, 31, 32, 33, 44, 55][(rand() * 22) | 0],
        height: big ? 2.04 + rand() * 0.12 : guard ? 1.85 + rand() * 0.1 : 1.97 + rand() * 0.08,
        skin: skins[(rand() * skins.length) | 0], hair: rand() < 0.85 ? 0x111111 : 0x5a3a1a,
        r: {
          spd: clamp(v() + (guard ? 6 : big ? -8 : 0)), shot: clamp(v() + (big ? -8 : 2)), three: clamp(v() + (guard ? 6 : big ? -18 : 0)),
          inside: clamp(v() + (big ? 6 : 0)), dunk: clamp(v() + (big ? 8 : guard ? -10 : 2)), pass: clamp(v() + (pos === 'PG' ? 8 : -2)),
          def: clamp(v()), steal: clamp(v() + (guard ? 5 : -5)), block: clamp(v() + (big ? 10 : -15)), handle: clamp(v() + (guard ? 8 : big ? -12 : 0)),
        },
      });
    }
    return roster;
  }

  function defaultTeammates() {
    return [
      { name: 'Chris Mendez', short: 'MENDEZ', pos: 'SG', num: 5, height: 1.93, skin: 0xe0ac69, hair: 0x1a1a1a, ovr: 64 },
      { name: 'Jordan Pike', short: 'PIKE', pos: 'PF', num: 21, height: 2.05, skin: 0x8d5524, hair: 0x111111, ovr: 63 },
      { name: 'Sam Achebe', short: 'ACHEBE', pos: 'SF', num: 9, height: 2.0, skin: 0x5c3a1e, hair: 0x111111, ovr: 62 },
      { name: 'Eli Novak', short: 'NOVAK', pos: 'C', num: 50, height: 2.11, skin: 0xffdbac, hair: 0x6b4a2a, ovr: 61 },
    ];
  }

  // Convert an OVR teammate into full ratings
  function ratingsFromOvr(pos, ovr) {
    const big = pos === 'PF' || pos === 'C';
    const guard = pos === 'PG' || pos === 'SG';
    const c = (x) => Math.max(35, Math.min(99, Math.round(x)));
    return {
      spd: c(ovr + (guard ? 6 : big ? -8 : 0)), shot: c(ovr + (big ? -6 : 2)), three: c(ovr + (guard ? 5 : big ? -16 : 0)),
      inside: c(ovr + (big ? 6 : 0)), dunk: c(ovr + (big ? 8 : guard ? -8 : 2)), pass: c(ovr + (pos === 'PG' ? 6 : -1)),
      def: c(ovr), steal: c(ovr + (guard ? 4 : -4)), block: c(ovr + (big ? 10 : -14)), handle: c(ovr + (guard ? 6 : big ? -10 : 0)),
    };
  }

  function ovrOf(r) {
    return Math.round((r.spd + r.shot + r.three + r.inside + r.dunk + r.pass + r.def + r.steal + r.block + r.handle) / 10);
  }

  return { players, teams, balls, courts, difficulties, makeRoster, defaultTeammates, ratingsFromOvr, ovrOf };
})();
