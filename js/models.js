// ---------------------------------------------------------------------------
// Procedural player and ball models
// ---------------------------------------------------------------------------
HL.Models = (function () {
  function jerseyTexture(c1, c2, num, name) {
    const col1 = '#' + new THREE.Color(c1).getHexString();
    const col2 = '#' + new THREE.Color(c2).getHexString();
    return HL.World.canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = col1; g.fillRect(0, 0, w, h);
      // side stripes
      g.fillStyle = col2; g.fillRect(w * 0.23, 0, 10, h); g.fillRect(w * 0.73, 0, 10, h);
      // collar trim
      g.fillRect(0, 0, w, 10);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.font = '900 120px Impact, Arial Black, sans-serif';
      g.fillStyle = col2;
      // Front (wraps around the seam at u=0)
      [0, w].forEach((x) => { g.strokeText(String(num), x, h * 0.58); g.fillText(String(num), x, h * 0.58); });
      // Back with name
      g.strokeText(String(num), w / 2, h * 0.62); g.fillText(String(num), w / 2, h * 0.62);
      g.font = '900 30px Impact, Arial Black, sans-serif';
      g.fillText(name, w / 2, h * 0.2);
    });
  }

  function cyl(rt, rb, h, mat, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat);
    m.castShadow = true; return m;
  }

  // info: {height, skin, hair, num, short}; colors: {c1, c2}
  function makePlayer(info, colors) {
    const root = new THREE.Group();
    const body = new THREE.Group(); // scaled to height
    root.add(body);
    const scale = (info.height || 2) / 2.0;
    body.scale.setScalar(scale);

    const skin = new THREE.MeshStandardMaterial({ color: info.skin, roughness: 0.6 });
    const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTexture(colors.c1, colors.c2, info.num, info.short), roughness: 0.7 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: colors.c1, roughness: 0.75 });
    const trimMat = new THREE.MeshStandardMaterial({ color: colors.c2, roughness: 0.7 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: colors.c2 === 0xffffff ? 0x111111 : 0xf5f5f5, roughness: 0.5 });
    const hairMat = new THREE.MeshStandardMaterial({ color: info.hair, roughness: 0.9 });
    const sockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

    const hips = new THREE.Group(); hips.position.y = 1.0; body.add(hips);

    const shorts = cyl(0.21, 0.23, 0.36, shortsMat, 12); shorts.position.y = -0.08; shorts.scale.z = 0.75; hips.add(shorts);
    const band = cyl(0.215, 0.215, 0.04, trimMat, 12); band.position.y = 0.09; band.scale.z = 0.75; hips.add(band);

    function leg(side) {
      const upper = new THREE.Group(); upper.position.set(side * 0.11, -0.08, 0); hips.add(upper);
      const thigh = cyl(0.085, 0.07, 0.46, skin); thigh.position.y = -0.23; upper.add(thigh);
      const knee = new THREE.Group(); knee.position.y = -0.46; upper.add(knee);
      const shin = cyl(0.065, 0.05, 0.42, skin); shin.position.y = -0.21; knee.add(shin);
      const sock = cyl(0.056, 0.052, 0.14, sockMat); sock.position.y = -0.36; knee.add(sock);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.28), shoeMat); shoe.position.set(0, -0.46, 0.05); shoe.castShadow = true; knee.add(shoe);
      return { upper, knee };
    }
    const legL = leg(-1), legR = leg(1);

    const torso = new THREE.Group(); hips.add(torso);
    const chest = cyl(0.26, 0.21, 0.62, jerseyMat, 16); chest.position.y = 0.38; chest.scale.z = 0.62; torso.add(chest);
    const neck = cyl(0.055, 0.06, 0.1, skin); neck.position.y = 0.73; torso.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); head.position.y = 0.87; head.scale.set(0.92, 1.05, 1); head.castShadow = true; torso.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.121, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat); hair.position.y = 0.885; hair.scale.set(0.92, 0.9, 1); torso.add(hair);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    [-1, 1].forEach((sd) => { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), eyeMat); eye.position.set(sd * 0.04, 0.885, 0.103); torso.add(eye); });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 5), skin); nose.position.set(0, 0.86, 0.115); nose.rotation.x = Math.PI / 2; torso.add(nose);
    const headband = cyl(0.118, 0.118, 0.025, trimMat, 16); headband.position.y = 0.9; headband.scale.set(0.92, 1, 1); torso.add(headband);

    function arm(side) {
      const sh = new THREE.Group(); sh.position.set(side * 0.29, 0.62, 0); torso.add(sh);
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), skin); sh.add(shoulder);
      const upperA = cyl(0.06, 0.05, 0.32, skin); upperA.position.y = -0.16; sh.add(upperA);
      const elbow = new THREE.Group(); elbow.position.y = -0.32; sh.add(elbow);
      const fore = cyl(0.048, 0.04, 0.29, skin); fore.position.y = -0.145; elbow.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skin); hand.position.y = -0.31; hand.scale.set(0.8, 1.1, 1); elbow.add(hand);
      const handAnchor = new THREE.Object3D(); handAnchor.position.y = -0.36; elbow.add(handAnchor);
      return { sh, elbow, hand: handAnchor };
    }
    const armL = arm(-1), armR = arm(1);

    // Selection ring (shown on controlled player)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.visible = false; root.add(ring);
    // Ground marker arrow for controlled player
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 3), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    arrow.rotation.x = Math.PI; arrow.position.y = (info.height || 2) + 0.45; arrow.visible = false; root.add(arrow);

    let phase = Math.random() * 6;
    const tmp = new THREE.Vector3();

    // pose: {speed (0..1), stance (0..1 defensive crouch), action: 'none'|'shoot'|'dunk'|'block'|'pass'|'dribble'|'celebrate', t (action progress 0..1), jump}
    function animate(dt, pose) {
      const sp = pose.speed || 0;
      phase += dt * (5 + sp * 9);
      const sw = Math.sin(phase) * (0.15 + sp * 0.75);
      const crouch = (pose.stance || 0) * 0.12 + sp * 0.03;
      hips.position.y = 1.0 - crouch + Math.abs(Math.cos(phase)) * sp * 0.05;
      torso.rotation.x = sp * 0.18 + (pose.stance || 0) * 0.2;
      // Legs
      legL.upper.rotation.x = sw - crouch * 2.2; legR.upper.rotation.x = -sw - crouch * 2.2;
      legL.knee.rotation.x = Math.max(0, -Math.sin(phase)) * sp * 1.2 + crouch * 3.2;
      legR.knee.rotation.x = Math.max(0, Math.sin(phase)) * sp * 1.2 + crouch * 3.2;
      legL.upper.rotation.z = -(pose.stance || 0) * 0.25; legR.upper.rotation.z = (pose.stance || 0) * 0.25;
      // Arms default swing
      armL.sh.rotation.set(-sw * 0.8, 0, -0.12 - (pose.stance || 0) * 0.9);
      armR.sh.rotation.set(sw * 0.8, 0, 0.12 + (pose.stance || 0) * 0.9);
      armL.elbow.rotation.x = -0.3 - sp * 0.6; armR.elbow.rotation.x = -0.3 - sp * 0.6;

      const a = pose.action, t = pose.t || 0;
      if (a === 'dribble') {
        armR.sh.rotation.set(-0.5 - Math.sin(pose.dribblePhase || 0) * 0.15, 0, 0.25);
        armR.elbow.rotation.x = -0.6 + Math.sin(pose.dribblePhase || 0) * 0.35;
      } else if (a === 'hold') {
        armR.sh.rotation.set(-0.9, 0, 0.35); armL.sh.rotation.set(-0.9, 0, -0.35);
        armR.elbow.rotation.x = -1.0; armL.elbow.rotation.x = -1.0;
      } else if (a === 'shoot') {
        const up = Math.min(1, t * 1.6);
        armR.sh.rotation.set(-1.2 - up * 1.75, 0, 0.1); armR.elbow.rotation.x = -1.6 + up * 1.5;
        armL.sh.rotation.set(-1.1 - up * 1.5, 0, -0.3); armL.elbow.rotation.x = -1.4 + up * 1.0;
        legL.upper.rotation.x = 0.1 * (1 - up); legR.upper.rotation.x = 0.1 * (1 - up);
        legL.knee.rotation.x = (1 - up) * 0.5; legR.knee.rotation.x = (1 - up) * 0.5;
        torso.rotation.x = 0;
      } else if (a === 'dunk') {
        armR.sh.rotation.set(-3.0 + Math.min(1, t) * 0.6, 0, 0.1); armR.elbow.rotation.x = -0.2;
        armL.sh.rotation.set(-0.5, 0, -0.6); legL.knee.rotation.x = 1.2; legR.knee.rotation.x = 0.4;
        legL.upper.rotation.x = -0.6; legR.upper.rotation.x = 0.2;
      } else if (a === 'block') {
        armR.sh.rotation.set(-3.0, 0, 0.15); armL.sh.rotation.set(-2.9, 0, -0.15);
        armR.elbow.rotation.x = -0.1; armL.elbow.rotation.x = -0.1;
        legL.knee.rotation.x = 0.4; legR.knee.rotation.x = 0.4;
      } else if (a === 'pass') {
        const p = Math.sin(Math.min(1, t) * Math.PI);
        armR.sh.rotation.set(-1.4 - p * 0.2, 0, 0.2); armL.sh.rotation.set(-1.4 - p * 0.2, 0, -0.2);
        armR.elbow.rotation.x = -1.2 + p * 1.1; armL.elbow.rotation.x = -1.2 + p * 1.1;
      } else if (a === 'celebrate') {
        const p = Math.abs(Math.sin(t * 8));
        armR.sh.rotation.set(-2.8 - p * 0.2, 0, 0.3); armL.sh.rotation.set(-2.8 - p * 0.2, 0, -0.3);
        armR.elbow.rotation.x = -0.2; armL.elbow.rotation.x = -0.2;
      } else if (a === 'steal') {
        armR.sh.rotation.set(-1.5, 0, -0.2); armR.elbow.rotation.x = -0.1; torso.rotation.x = 0.4;
      }
    }

    function handWorld(right, out) { (right ? armR.hand : armL.hand).getWorldPosition(out || tmp); return out || tmp; }

    return { root, animate, handWorld, ring, arrow, scale };
  }

  function ballTexture(cfg) {
    const col = '#' + new THREE.Color(cfg.color).getHexString();
    const seam = '#' + new THREE.Color(cfg.seam).getHexString();
    const alt = cfg.alt ? '#' + new THREE.Color(cfg.alt).getHexString() : null;
    return HL.World.canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      if (alt) { g.fillStyle = alt; g.fillRect(0, 0, w / 4, h); g.fillRect(w / 2, 0, w / 4, h); g.fillStyle = '#ffffff'; g.fillRect(w / 4, 0, w / 8, h); g.fillRect(w * 0.75, 0, w / 8, h); }
      if (cfg.id === 'galaxy') { for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
      // pebble grain
      for (let i = 0; i < 4000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = seam; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      [w * 0.25, w * 0.75].forEach((x) => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); });
      // curved seams
      [0, w / 2].forEach((x0) => {
        g.beginPath();
        for (let y = 0; y <= h; y += 4) { const xx = x0 + w * 0.25 + Math.sin((y / h) * Math.PI) * w * 0.17 - w * 0.25 + w * 0.08; g.lineTo(xx, y); }
        g.stroke();
      });
    });
  }

  function makeBall(cfg) {
    const mat = new THREE.MeshStandardMaterial({
      map: ballTexture(cfg), roughness: cfg.metal ? 0.25 : 0.65, metalness: cfg.metal || 0,
      emissive: cfg.emissive || 0x000000, emissiveIntensity: cfg.emissive ? 0.35 : 0,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), mat);
    m.castShadow = true;
    return m;
  }

  return { makePlayer, makeBall };
})();
