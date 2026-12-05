// ---------------------------------------------------------------------------
// World builder: courts, hoops, arenas, crowds, lighting
// ---------------------------------------------------------------------------
HL.COURT = { L: 14, W: 7.5, HOOP_X: 12.425, RIM_Y: 3.05, RIM_R: 0.23, BOARD_X: 12.8, THREE_R: 7.24, CORNER_Z: 6.71 };

HL.World = (function () {
  const C = HL.COURT;

  function canvasTex(w, h, draw, opts) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    if (opts && opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
    t.anisotropy = 8;
    t.userData = { canvas: cv, ctx: g };
    return t;
  }

  // ---- Court floor texture -------------------------------------------------
  const STYLES = {
    arena: { base: '#c98b4f', plank: true, paint: '#1d3f8f', paint2: '#c8102e', line: '#ffffff', apron: 0x1d3f8f, logo: 'METRO', glow: false },
    gym: { base: '#e2b779', plank: true, paint: '#7a1f1f', paint2: '#7a1f1f', line: '#111111', apron: 0x7a1f1f, logo: 'EAGLES', glow: false },
    rooftop: { base: '#2d6cb3', plank: false, noise: 18, paint: '#c0392b', paint2: '#c0392b', line: '#ffffff', apron: 0x1b3d66, logo: 'SKYLINE', glow: false },
    beach: { base: '#1aa39a', plank: false, noise: 14, paint: '#f2994a', paint2: '#f2994a', line: '#ffffff', apron: 0x0f6f69, logo: 'SUNSET', glow: false },
    neon: { base: '#131020', plank: false, noise: 8, paint: '#2a0f4a', paint2: '#0f2a4a', line: '#ff2bd6', line2: '#22e8ff', apron: 0x0a0812, logo: 'NEON', glow: true },
  };

  function makeCourtTexture(style) {
    const s = 2048 / 28;
    return canvasTex(2048, Math.round(15 * s), (g, w, h) => {
      const X = (x) => (x + 14) * s, Z = (z) => (z + 7.5) * s;
      g.fillStyle = style.base; g.fillRect(0, 0, w, h);
      if (style.plank) {
        // Hardwood planks
        const pw = 0.09 * s;
        for (let y = 0; y < h; y += pw) {
          let x = -Math.random() * 300;
          while (x < w) {
            const len = 200 + Math.random() * 380;
            const l = (Math.random() - 0.5) * 22;
            g.fillStyle = `hsl(30, ${45 + Math.random() * 10}%, ${55 + l * 0.4}%)`;
            g.globalAlpha = 0.35; g.fillRect(x, y, len, pw - 1); g.globalAlpha = 1;
            g.fillStyle = 'rgba(60,30,10,0.25)'; g.fillRect(x, y, 2, pw);
            x += len;
          }
          g.fillStyle = 'rgba(60,30,10,0.18)'; g.fillRect(0, y, w, 1);
        }
      } else {
        const img = g.getImageData(0, 0, w, h); const d = img.data;
        for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * style.noise; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
        g.putImageData(img, 0, 0);
      }
      // Paint (keys)
      [-1, 1].forEach((side) => {
        g.fillStyle = side > 0 ? style.paint : style.paint2; g.globalAlpha = 0.92;
        const x0 = side > 0 ? X(8.21) : X(-14);
        g.fillRect(x0, Z(-2.44), 5.79 * s, 4.88 * s);
        g.globalAlpha = 1;
      });
      // Center circle fill + logo
      g.fillStyle = style.paint; g.globalAlpha = 0.85;
      g.beginPath(); g.arc(X(0), Z(0), 1.83 * s, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      g.save(); g.translate(X(0), Z(0)); g.rotate(-Math.PI / 2);
      g.font = `900 ${0.62 * s}px Impact, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = style.glow ? '#22e8ff' : '#ffffff'; g.fillText(style.logo, 0, 0); g.restore();
      // Baseline text
      g.font = `900 ${0.7 * s}px Impact, Arial Black, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.18)';
      [-1, 1].forEach((side) => { g.save(); g.translate(X(side * 13.2), Z(0)); g.rotate(side * Math.PI / 2); g.textAlign = 'center'; g.fillText('HOOP LEGENDS', 0, 0); g.restore(); });

      // Lines
      const lw = 0.06 * s;
      const stroke = (col) => { g.strokeStyle = col; g.lineWidth = lw; if (style.glow) { g.shadowColor = col; g.shadowBlur = 25; } };
      stroke(style.line);
      g.strokeRect(X(-14) + lw / 2, Z(-7.5) + lw / 2, 28 * s - lw, 15 * s - lw);
      g.beginPath(); g.moveTo(X(0), Z(-7.5)); g.lineTo(X(0), Z(7.5)); g.stroke();
      g.beginPath(); g.arc(X(0), Z(0), 1.83 * s, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(X(0), Z(0), 0.6 * s, 0, Math.PI * 2); g.stroke();
      [-1, 1].forEach((side) => {
        stroke(side > 0 ? style.line : (style.line2 || style.line));
        const hx = side * C.HOOP_X;
        // key
        const kx = side > 0 ? X(8.21) : X(-14);
        g.strokeRect(kx, Z(-2.44), 5.79 * s, 4.88 * s);
        // FT circle
        g.beginPath(); g.arc(X(side * 8.21), Z(0), 1.83 * s, 0, Math.PI * 2); g.stroke();
        // restricted
        g.beginPath();
        if (side > 0) g.arc(X(hx), Z(0), 1.25 * s, Math.PI / 2, Math.PI * 1.5); else g.arc(X(hx), Z(0), 1.25 * s, -Math.PI / 2, Math.PI / 2);
        g.stroke();
        // 3pt
        const dx = Math.sqrt(C.THREE_R * C.THREE_R - C.CORNER_Z * C.CORNER_Z);
        const ang = Math.atan2(C.CORNER_Z, dx);
        g.beginPath();
        g.moveTo(X(side * 14), Z(-C.CORNER_Z)); g.lineTo(X(hx - side * dx), Z(-C.CORNER_Z));
        if (side > 0) g.arc(X(hx), Z(0), C.THREE_R * s, Math.PI + ang, Math.PI - ang, true);
        else g.arc(X(hx), Z(0), C.THREE_R * s, -ang, ang, false);
        g.lineTo(X(side * 14), Z(C.CORNER_Z)); g.stroke();
        // hash marks
        for (const off of [1.0, 2.0, 3.0]) {
          const mx = X(side * (14 - 1.75 - off * 0.9));
          g.beginPath(); g.moveTo(mx, Z(-2.44)); g.lineTo(mx, Z(-2.64)); g.moveTo(mx, Z(2.44)); g.lineTo(mx, Z(2.64)); g.stroke();
        }
      });
      g.shadowBlur = 0;
    });
  }

  function netTexture() {
    return canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 5;
      for (let i = -4; i <= 8; i++) {
        g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 64, h); g.stroke();
        g.beginPath(); g.moveTo(i * 16 + 64, 0); g.lineTo(i * 16, h); g.stroke();
      }
    }, { repeat: [3, 1] });
  }

  // ---- Hoop -----------------------------------------------------------------
  function makeHoop(side, opts) {
    const grp = new THREE.Group();
    const hx = side * C.HOOP_X;
    const metal = new THREE.MeshStandardMaterial({ color: opts.poleColor || 0x222831, metalness: 0.6, roughness: 0.4 });
    const pad = new THREE.MeshStandardMaterial({ color: opts.padColor || 0x1d3f8f, roughness: 0.8 });
    // Stanchion
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 1.6), pad);
    base.position.set(side * 16.0, 0.5, 0); base.castShadow = true; grp.add(base);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 0.28), metal);
    pole.position.set(side * 16.0, 2.6, 0); pole.castShadow = true; grp.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.22), metal);
    arm.position.set(side * 14.4, 4.0, 0); arm.rotation.z = side * 0.18; arm.castShadow = true; grp.add(arm);
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.16), metal);
    arm2.position.set(side * 14.2, 3.4, 0); arm2.castShadow = true; grp.add(arm2);
    // Backboard
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.07, 1.83),
      new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1 }));
    glass.position.set(side * (C.BOARD_X + 0.02), 3.43, 0); grp.add(glass);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: opts.boardGlow || 0x000000, emissiveIntensity: opts.boardGlow ? 1.5 : 0 });
    const addBar = (w, h, d, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat); m.position.set(side * (C.BOARD_X + 0.02), y, z); grp.add(m); };
    addBar(0.06, 0.05, 1.87, 3.43 + 0.535, 0); addBar(0.06, 0.05, 1.87, 3.43 - 0.535, 0);
    addBar(0.06, 1.12, 0.05, 3.43, 0.915); addBar(0.06, 1.12, 0.05, 3.43, -0.915);
    // inner square
    addBar(0.05, 0.035, 0.61, 3.05 + 0.45, 0); addBar(0.05, 0.035, 0.61, 3.05 + 0.02, 0);
    addBar(0.05, 0.45, 0.035, 3.05 + 0.24, 0.305); addBar(0.05, 0.45, 0.035, 3.05 + 0.24, -0.305);
    // Rim
    const rimGrp = new THREE.Group(); rimGrp.position.set(hx, C.RIM_Y, 0);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.5, roughness: 0.35, emissive: opts.rimGlow || 0x000000, emissiveIntensity: opts.rimGlow ? 1.2 : 0 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(C.RIM_R, 0.018, 8, 32), rimMat);
    rim.rotation.x = Math.PI / 2; rim.castShadow = true; rimGrp.add(rim);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.14), rimMat);
    bracket.position.set(side * (C.RIM_R + 0.07), 0, 0); rimGrp.add(bracket);
    // Net
    const netGeo = new THREE.CylinderGeometry(C.RIM_R, 0.13, 0.45, 16, 4, true);
    const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ map: netTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, transparent: true }));
    net.position.y = -0.225; rimGrp.add(net);
    grp.add(rimGrp);
    return { group: grp, rimGrp, net, side, x: hx, shake: 0, swish: 0, glass };
  }

  // ---- Crowd -----------------------------------------------------------------
  function makeCrowd(spots, palette) {
    const geo = new THREE.CapsuleGeometry(0.2, 0.45, 2, 6);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const col = new THREE.Color();
    const m = new THREE.Matrix4();
    spots.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z); mesh.setMatrixAt(i, m);
      col.setHex(palette[(Math.random() * palette.length) | 0]); col.offsetHSL(0, 0, (Math.random() - 0.5) * 0.15);
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const phase = spots.map(() => Math.random() * Math.PI * 2);
    const speed = spots.map(() => 4 + Math.random() * 5);
    let t = 0;
    return {
      mesh,
      update(dt, excite) {
        t += dt;
        for (let i = 0; i < spots.length; i++) {
          const p = spots[i];
          const jump = Math.max(0, Math.sin(t * speed[i] + phase[i])) * (0.04 + excite * 0.35);
          m.makeTranslation(p.x, p.y + jump, p.z); mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  function standsSpots(cfg) {
    // cfg: rows, startDist, rowDepth, rowRise, baseY, lenX, lenZ, density
    const spots = [];
    for (let r = 0; r < cfg.rows; r++) {
      const dz = cfg.start + r * cfg.depth, y = cfg.baseY + r * cfg.rise + 0.45;
      // sidelines
      for (let x = -cfg.lenX; x <= cfg.lenX; x += 0.62) {
        if (Math.random() > cfg.density) continue;
        spots.push({ x: x + (Math.random() - 0.5) * 0.1, y, z: -(dz + 7.5) });
        if (cfg.bothSides && (cfg.nearRows === undefined || r < cfg.nearRows)) spots.push({ x: x + (Math.random() - 0.5) * 0.1, y, z: dz + 7.5 });
      }
      // baselines
      if (cfg.baselines) for (let z = -cfg.lenZ; z <= cfg.lenZ; z += 0.62) {
        if (Math.random() > cfg.density) continue;
        spots.push({ x: dz + 14 + 2.5, y, z }); spots.push({ x: -(dz + 14 + 2.5), y, z });
      }
    }
    return spots;
  }

  function standsMesh(cfg, color) {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    for (let r = 0; r < cfg.rows; r++) {
      const dz = cfg.start + r * cfg.depth, y = cfg.baseY + r * cfg.rise;
      const h = y + 0.02;
      const side = new THREE.Mesh(new THREE.BoxGeometry(cfg.lenX * 2 + 1, Math.max(0.1, h), cfg.depth), mat);
      side.position.set(0, h / 2, -(dz + 7.5)); side.receiveShadow = true; grp.add(side);
      if (cfg.bothSides && (cfg.nearRows === undefined || r < cfg.nearRows)) { const s2 = side.clone(); s2.position.z = dz + 7.5; grp.add(s2); }
      if (cfg.baselines) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(cfg.depth, Math.max(0.1, h), cfg.lenZ * 2 + 1), mat);
        b.position.set(dz + 14 + 2.5, h / 2, 0); grp.add(b);
        const b2 = b.clone(); b2.position.x = -(dz + 14 + 2.5); grp.add(b2);
      }
    }
    return grp;
  }

  function skyDome(top, mid, bottom) {
    const tex = canvasTex(16, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, top); gr.addColorStop(0.48, mid); gr.addColorStop(0.52, bottom); gr.addColorStop(1, bottom);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
    return m;
  }

  function windowTexture(lit) {
    return canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = '#0b0f1a'; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 14) for (let x = 6; x < w; x += 14) {
        if (Math.random() < lit) { g.fillStyle = ['#ffe9a8', '#fff4d6', '#a8d8ff', '#ffd27a'][(Math.random() * 4) | 0]; g.fillRect(x, y, 8, 9); }
      }
    });
  }

  function jumbotronTex() {
    return canvasTex(512, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); });
  }

  function drawJumbo(tex, info) {
    const g = tex.userData.ctx; const w = 512, h = 256;
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#0b1a3a'); grd.addColorStop(1, '#020617');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 36px Impact, Arial Black'; g.fillStyle = '#9ec5ff';
    g.fillText(info.a, 128, 50); g.fillText(info.b, 384, 50);
    g.font = '900 110px Impact, Arial Black'; g.fillStyle = '#ffffff';
    g.fillText(info.sa, 128, 145); g.fillText(info.sb, 384, 145);
    g.font = '900 34px Impact, Arial Black'; g.fillStyle = '#ffcc00';
    g.fillText(info.clock, 256, 225);
    g.fillStyle = '#334155'; g.fillRect(254, 30, 4, 170);
    tex.needsUpdate = true;
  }

  function addLightsBasic(scene, opts) {
    const hemi = new THREE.HemisphereLight(opts.sky, opts.ground, opts.hemi);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(opts.sun, opts.sunI);
    dir.position.set(opts.sunPos[0], opts.sunPos[1], opts.sunPos[2]);
    const s = HL.Save.get().settings;
    dir.castShadow = !!s.shadows;
    dir.shadow.mapSize.set(2048, 2048);
    const cam = dir.shadow.camera; cam.left = -18; cam.right = 18; cam.top = 14; cam.bottom = -14; cam.near = 1; cam.far = 80;
    dir.shadow.bias = -0.0005;
    dir.shadow.normalBias = 0.02;
    scene.add(dir); scene.add(dir.target);
    return dir;
  }

  // ---- Main builder ------------------------------------------------------------
  function build(courtId, homeColors, awayColors) {
    const court = HL.DATA.courts.find((c) => c.id === courtId) || HL.DATA.courts[0];
    const type = court.type;
    const style = STYLES[type];
    const scene = new THREE.Scene();
    const updaters = [];
    let crowd = null, jumbo = null;

    // Floor
    const floorTex = makeCourtTexture(style);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: type === 'arena' || type === 'gym' ? 0.32 : 0.85, metalness: type === 'arena' ? 0.08 : 0 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 15), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(38, 24), new THREE.MeshStandardMaterial({ color: style.apron, roughness: 0.6 }));
    apron.rotation.x = -Math.PI / 2; apron.position.y = -0.005; apron.receiveShadow = true; scene.add(apron);

    const hoopOpts = { padColor: style.apron };
    if (type === 'neon') { hoopOpts.boardGlow = 0xff2bd6; hoopOpts.rimGlow = 0xff3a00; hoopOpts.padColor = 0x111111; }
    const hoops = [makeHoop(-1, hoopOpts), makeHoop(1, hoopOpts)];
    hoops.forEach((h) => scene.add(h.group));

    const crowdPalette = [homeColors.c1, homeColors.c2, awayColors.c1, 0xffffff, 0x222222, 0x8a8a8a, 0xb45309, 0x1f2937, 0xdc2626, 0x2563eb];

    if (type === 'arena') {
      scene.background = new THREE.Color(0x05070d);
      scene.fog = new THREE.Fog(0x05070d, 40, 110);
      addLightsBasic(scene, { sky: 0x9fb8ff, ground: 0x20140a, hemi: 0.55, sun: 0xfff3e0, sunI: 1.25, sunPos: [6, 30, 10] });
      // Spotlights from rafters
      [[-10, -6], [10, -6], [-10, 6], [10, 6], [0, 0]].forEach(([x, z]) => {
        const sp = new THREE.SpotLight(0xffffff, 0.6, 60, 0.6, 0.6, 1); sp.position.set(x, 24, z); sp.target.position.set(x * 0.6, 0, z * 0.5);
        scene.add(sp); scene.add(sp.target);
      });
      const cfg = { rows: 16, start: 2.5, depth: 0.85, rise: 0.48, baseY: 0.3, lenX: 18, lenZ: 11, density: 0.92, bothSides: true, baselines: true, nearRows: 6 };
      scene.add(standsMesh(cfg, 0x1a1f2e));
      crowd = makeCrowd(standsSpots(cfg), crowdPalette); scene.add(crowd.mesh);
      // Court-side LED boards
      const ledTex = canvasTex(1024, 64, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#1d3f8f'); gr.addColorStop(0.5, '#c8102e'); gr.addColorStop(1, '#1d3f8f');
        g.fillStyle = gr; g.fillRect(0, 0, w, h); g.font = '900 44px Impact'; g.fillStyle = '#fff'; g.textBaseline = 'middle';
        for (let x = 10; x < w; x += 340) g.fillText('HOOP LEGENDS', x, h / 2);
      }, { repeat: [3, 1] });
      const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
      [-1, 1].forEach((sd) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(36, 0.8, 0.2), ledMat); b.position.set(0, 0.4, sd * 9.6); scene.add(b);
      });
      updaters.push((dt) => { ledTex.offset.x += dt * 0.05; });
      // Jumbotron
      const jt = jumbotronTex();
      const jMat = new THREE.MeshBasicMaterial({ map: jt });
      const frame = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.7, roughness: 0.3 });
      const jg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 6), [jMat, jMat, frame, frame, jMat, jMat]);
      jg.add(body); jg.position.set(0, 15, 0); scene.add(jg);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.12, 8, 48), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = -1.7; jg.add(ring);
      jumbo = jt;
      // Ceiling
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x07090f }));
      ceil.rotation.x = Math.PI / 2; ceil.position.y = 26; scene.add(ceil);
      for (let i = -3; i <= 3; i++) {
        const truss = new THREE.Mesh(new THREE.BoxGeometry(60, 0.4, 0.4), frame); truss.position.set(0, 24, i * 6); scene.add(truss);
      }
    } else if (type === 'gym') {
      scene.background = new THREE.Color(0x2a2118);
      scene.fog = new THREE.Fog(0x2a2118, 45, 90);
      addLightsBasic(scene, { sky: 0xfff6e5, ground: 0x6b4a2b, hemi: 0.9, sun: 0xffffff, sunI: 1.0, sunPos: [-4, 25, 6] });
      const brick = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#8a8a86'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < w; x += 64) {
          g.fillStyle = `hsl(40, 6%, ${62 + Math.random() * 10}%)`; g.fillRect(x + 2, y + 2, 60, 28);
        }
      }, { repeat: [10, 3] });
      const wallMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 });
      const wallN = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), wallMat); wallN.position.set(0, 7, -15); scene.add(wallN);
      const wallE = new THREE.Mesh(new THREE.PlaneGeometry(36, 14), wallMat); wallE.position.set(21, 7, 0); wallE.rotation.y = -Math.PI / 2; scene.add(wallE);
      const wallW = wallE.clone(); wallW.position.x = -21; wallW.rotation.y = Math.PI / 2; scene.add(wallW);
      const wallS = wallN.clone(); wallS.position.z = 18; wallS.rotation.y = Math.PI; scene.add(wallS);
      const ceilM = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x3b342c }));
      ceilM.rotation.x = Math.PI / 2; ceilM.position.y = 14; scene.add(ceilM);
      for (let x = -15; x <= 15; x += 6) for (let z = -6; z <= 6; z += 6) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.4, 12), new THREE.MeshBasicMaterial({ color: 0xfff8e0 }));
        lamp.position.set(x, 13.6, z); scene.add(lamp);
      }
      const cfg = { rows: 7, start: 2.2, depth: 0.8, rise: 0.42, baseY: 0.25, lenX: 14, lenZ: 0, density: 0.75, bothSides: true, baselines: false, nearRows: 4 };
      scene.add(standsMesh(cfg, 0xb5874f));
      crowd = makeCrowd(standsSpots(cfg), crowdPalette.concat([0x7a1f1f, 0x7a1f1f, 0xf5f5f5])); scene.add(crowd.mesh);
      // Championship banners
      ['1998', '2004', '2011', '2019'].forEach((yr, i) => {
        const t = canvasTex(128, 256, (g) => {
          g.fillStyle = '#7a1f1f'; g.fillRect(0, 0, 128, 256); g.strokeStyle = '#f5d76e'; g.lineWidth = 6; g.strokeRect(6, 6, 116, 244);
          g.fillStyle = '#f5d76e'; g.font = '900 26px Impact'; g.textAlign = 'center'; g.fillText('STATE', 64, 80); g.fillText('CHAMPS', 64, 115); g.font = '900 40px Impact'; g.fillText(yr, 64, 180);
        });
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.2), new THREE.MeshStandardMaterial({ map: t }));
        b.position.set(-9 + i * 6, 10.5, -14.9); scene.add(b);
      });
    } else if (type === 'rooftop') {
      scene.add(skyDome('#020414', '#14183a', '#0a0a12'));
      scene.fog = new THREE.Fog(0x0a0d22, 50, 260);
      addLightsBasic(scene, { sky: 0x6677cc, ground: 0x111122, hemi: 0.45, sun: 0xcfd8ff, sunI: 0.7, sunPos: [10, 25, 12] });
      // Flood lights
      [[-15, -9], [15, -9], [-15, 9], [15, 9]].forEach(([x, z]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 9, 8), new THREE.MeshStandardMaterial({ color: 0x333333 }));
        pole.position.set(x * 1.12, 4.5, z * 1.25); scene.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffee }));
        head.position.set(x * 1.12, 9, z * 1.25); head.lookAt(0, 0, 0); scene.add(head);
        const sp = new THREE.SpotLight(0xfff5dd, 0.9, 50, 0.8, 0.5, 1); sp.position.copy(head.position); sp.target.position.set(x * 0.3, 0, z * 0.3);
        scene.add(sp); scene.add(sp.target);
      });
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(60, 44), new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 1 }));
      roof.rotation.x = -Math.PI / 2; roof.position.y = -0.01; roof.receiveShadow = true; scene.add(roof);
      // Fence
      const fenceTex = canvasTex(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = '#c0c4cc'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }, { repeat: [60, 6] });
      const fenceMat = new THREE.MeshStandardMaterial({ map: fenceTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.6 });
      const f1 = new THREE.Mesh(new THREE.PlaneGeometry(44, 5), fenceMat); f1.position.set(0, 2.5, -12); scene.add(f1);
      const f2 = new THREE.Mesh(new THREE.PlaneGeometry(26, 5), fenceMat); f2.position.set(-21, 2.5, 0); f2.rotation.y = Math.PI / 2; scene.add(f2);
      const f3 = f2.clone(); f3.position.x = 21; scene.add(f3);
      // City
      const wt = [windowTexture(0.35), windowTexture(0.5), windowTexture(0.25)];
      for (let i = 0; i < 90; i++) {
        const ang = Math.random() * Math.PI * 2, dist = 60 + Math.random() * 140;
        const w = 8 + Math.random() * 14, h = 15 + Math.random() * 90;
        const t = wt[i % 3].clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 10, h / 20);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ map: t, color: 0xbbbbbb }));
        b.position.set(Math.cos(ang) * dist, h / 2 - 25, Math.sin(ang) * dist); scene.add(b);
      }
      // Small crowd standing along the fence
      const spots = [];
      for (let x = -18; x <= 18; x += 0.7) { if (Math.random() < 0.6) spots.push({ x, y: 0.75, z: -10.6 + Math.random() * 0.6 }); }
      for (let x = -18; x <= 18; x += 0.7) { if (Math.random() < 0.35) spots.push({ x, y: 0.75, z: 10.3 + Math.random() * 1.2 }); }
      crowd = makeCrowd(spots, crowdPalette); scene.add(crowd.mesh);
    } else if (type === 'beach') {
      scene.add(skyDome('#3b4c9b', '#ff9a5a', '#ffd7a0'));
      scene.fog = new THREE.Fog(0xffb27a, 70, 300);
      addLightsBasic(scene, { sky: 0xffd0a0, ground: 0xd9a066, hemi: 0.8, sun: 0xffb070, sunI: 1.5, sunPos: [-30, 14, -25] });
      const sun = new THREE.Mesh(new THREE.CircleGeometry(18, 32), new THREE.MeshBasicMaterial({ color: 0xffe0a0, fog: false }));
      sun.position.set(-160, 30, -300); sun.lookAt(0, 0, 0); scene.add(sun);
      const sandTex = canvasTex(256, 256, (g, w, h) => {
        g.fillStyle = '#e8c48a'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 6000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(170,130,80,0.25)' : 'rgba(255,240,210,0.3)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      }, { repeat: [40, 40] });
      const sand = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
      sand.rotation.x = -Math.PI / 2; sand.position.y = -0.02; sand.receiveShadow = true; scene.add(sand);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), new THREE.MeshStandardMaterial({ color: 0x1b6f9a, roughness: 0.15, metalness: 0.6 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.3, -290); scene.add(sea);
      updaters.push((dt, t) => { sea.position.y = -0.3 + Math.sin(t * 0.6) * 0.08; });
      // Palms
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b6b43, roughness: 1 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.9, side: THREE.DoubleSide });
      [[-22, -14], [22, -15], [-26, 10], [25, 12], [-14, -20], [12, -22], [32, -4], [-34, -2]].forEach(([x, z]) => {
        const palm = new THREE.Group();
        let px = 0, py = 0; const lean = (Math.random() - 0.5) * 0.4;
        for (let i = 0; i < 8; i++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - i * 0.012, 0.26 - i * 0.012, 1.1, 8), trunkMat);
          seg.position.set(px, py + 0.55, 0); seg.rotation.z = -lean; palm.add(seg); seg.castShadow = true;
          px += Math.sin(lean) * 1.0; py += 1.05;
        }
        for (let k = 0; k < 8; k++) {
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.4), leafMat);
          leaf.position.set(px, py, 0); leaf.rotation.set(-1.0, (k / 8) * Math.PI * 2, 0, 'YXZ');
          leaf.translateY(1.5); leaf.castShadow = true; palm.add(leaf);
        }
        palm.position.set(x, 0, z); scene.add(palm);
      });
      // Boardwalk + crowd sitting on sand
      const deck = new THREE.Mesh(new THREE.BoxGeometry(50, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x9c7a54 }));
      deck.position.set(0, 0.15, 13.5); scene.add(deck);
      const spots = [];
      for (let x = -20; x <= 20; x += 0.65) { if (Math.random() < 0.55) spots.push({ x, y: 0.85, z: 13 + Math.random() * 2.5 }); }
      for (let x = -16; x <= 16; x += 0.7) { if (Math.random() < 0.4) spots.push({ x, y: 0.5, z: -10.5 - Math.random() * 2 }); }
      crowd = makeCrowd(spots, crowdPalette.concat([0xfacc15, 0x22d3ee, 0xf472b6])); scene.add(crowd.mesh);
    } else if (type === 'neon') {
      scene.background = new THREE.Color(0x05020b);
      scene.fog = new THREE.Fog(0x0a0414, 25, 70);
      addLightsBasic(scene, { sky: 0x8844ff, ground: 0x110022, hemi: 0.45, sun: 0xd0b0ff, sunI: 0.6, sunPos: [0, 25, 8] });
      const colors = [0xff2bd6, 0x22e8ff, 0x8b5cf6, 0x39ff14];
      colors.forEach((c, i) => {
        const pl = new THREE.PointLight(c, 1.4, 30, 2); pl.position.set(i % 2 ? 12 : -12, 6, i < 2 ? -8 : 8); scene.add(pl);
      });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x120d1c, roughness: 0.9 });
      const wN = new THREE.Mesh(new THREE.BoxGeometry(56, 12, 0.5), wallMat); wN.position.set(0, 6, -14); scene.add(wN);
      const wE = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 30), wallMat); wE.position.set(22, 6, 1); scene.add(wE);
      const wW = wE.clone(); wW.position.x = -22; scene.add(wW);
      const tubes = [];
      for (let i = 0; i < 4; i++) {
        const c = colors[i];
        const tube = new THREE.Mesh(new THREE.BoxGeometry(50, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: c }));
        tube.position.set(0, 2.5 + i * 2.2, -13.7); scene.add(tube); tubes.push(tube);
      }
      updaters.push((dt, t) => { tubes.forEach((tb, i) => { tb.material.color.setHSL(((t * 0.08) + i * 0.25) % 1, 1, 0.55); }); });
      const sign = canvasTex(512, 128, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128); g.font = '900 86px Impact'; g.textAlign = 'center'; g.shadowColor = '#ff2bd6'; g.shadowBlur = 30; g.fillStyle = '#ff7be9'; g.fillText('UNDERGROUND', 256, 95); });
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: sign }));
      sg.position.set(0, 9.5, -13.7); scene.add(sg);
      const spots = [];
      for (let r = 0; r < 3; r++) for (let x = -19; x <= 19; x += 0.6) { if (Math.random() < 0.6) spots.push({ x, y: 0.75 + r * 0.05, z: -10.5 - r * 0.8 }); if (Math.random() < 0.6) spots.push({ x, y: 0.75, z: 10.5 + r * 0.8 }); }
      crowd = makeCrowd(spots, [0xff2bd6, 0x22e8ff, 0x8b5cf6, 0x222222, 0x111111, 0x39ff14, 0xffffff]); scene.add(crowd.mesh);
    }

    let time = 0;
    return {
      scene, hoops, jumbo, court,
      setJumbo(info) { if (jumbo) drawJumbo(jumbo, info); },
      update(dt, excite) {
        time += dt;
        if (crowd) crowd.update(dt, excite);
        updaters.forEach((u) => u(dt, time));
        hoops.forEach((h) => {
          if (h.shake > 0) { h.shake = Math.max(0, h.shake - dt * 3); h.rimGrp.rotation.z = Math.sin(time * 60) * 0.06 * h.shake * h.side; h.rimGrp.position.y = C.RIM_Y - h.shake * 0.05; }
          else { h.rimGrp.rotation.z = 0; h.rimGrp.position.y = C.RIM_Y; }
          if (h.swish > 0) { h.swish = Math.max(0, h.swish - dt * 2.5); const s = Math.sin(h.swish * Math.PI); h.net.scale.set(1 - s * 0.25, 1 + s * 0.35, 1 - s * 0.25); h.net.position.y = -0.225 - s * 0.08; }
          else { h.net.scale.set(1, 1, 1); h.net.position.y = -0.225; }
        });
      },
    };
  }

  return { build, canvasTex };
})();
