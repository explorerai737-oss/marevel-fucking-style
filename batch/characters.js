/**
 * Pure-code stylized 3D chibi Marvel character builders (Three.js primitives).
 * Every cape opens cleanly at +Z (wraps behind -Z), every mask/visor sits proud
 * of helmets/hoods, and emissive/basic accents avoid ACES Filmic white blowout.
 */

export function buildCharacter(THREE, kind) {
  const stdMat = (color, metalness = 0.2, roughness = 0.5, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const glowMat = (color, intensity = 1.25, extra = {}) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color(color),
      emissiveIntensity: Math.min(intensity, 1.75),
      roughness: 0.28,
      metalness: 0.08,
      ...extra,
    });
  const basic = (color) => new THREE.MeshBasicMaterial({ color });

  const addRearCape = (g, topR, botR, h, color) => {
    const cape = new THREE.Mesh(
      new THREE.CylinderGeometry(topR, botR, h, 22, 1, true, Math.PI * 0.42, Math.PI * 1.16),
      stdMat(color, 0.12, 0.82, { side: THREE.DoubleSide })
    );
    cape.position.set(0, h * 0.51, -0.16);
    cape.castShadow = true;
    g.add(cape);
    return cape;
  };

  const addLegs = (g, legCol, bootCol, widthScale = 1) => {
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18 * widthScale, 0.4, 8, 14),
        stdMat(legCol, 0.55, 0.35)
      );
      leg.position.set(s * 0.24 * widthScale, 0.4, 0);
      g.add(leg);
      const boot = new THREE.Mesh(
        new THREE.BoxGeometry(0.32 * widthScale, 0.16, 0.44),
        stdMat(bootCol, 0.72, 0.28)
      );
      boot.position.set(s * 0.24 * widthScale, 0.08, 0.08);
      g.add(boot);
    }
  };

  const addArm = (g, x, y, limbCol, fistCol, rz, rx, up = false, scale = 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const limb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.145 * scale, 0.46 * scale, 8, 14),
      stdMat(limbCol, 0.55, 0.32)
    );
    limb.position.y = up ? 0.26 * scale : -0.3 * scale;
    pivot.add(limb);
    const fist = new THREE.Mesh(
      new THREE.SphereGeometry(0.16 * scale, 14, 12),
      stdMat(fistCol, 0.65, 0.28)
    );
    fist.position.y = up ? 0.58 * scale : -0.62 * scale;
    pivot.add(fist);
    pivot.rotation.z = rz;
    pivot.rotation.x = rx;
    g.add(pivot);
    return pivot;
  };

  const addInfinityStones = (arm, yBase = 0.68) => {
    const cols = ["#F59E0B", "#3B82F6", "#A855F7", "#EF4444", "#22C55E", "#FDE047"];
    cols.forEach((c, i) => {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), basic(c));
      if (i < 5) {
        const a = (i / 5) * Math.PI * 2;
        gem.position.set(Math.cos(a) * 0.2, yBase + Math.sin(a * 2) * 0.04, Math.sin(a) * 0.2);
      } else {
        gem.position.set(0, yBase + 0.24, 0.05);
        gem.scale.setScalar(1.3);
      }
      arm.add(gem);
    });
  };

  const g = new THREE.Group();
  let accentProp = null;

  if (kind === "ironman") {
    addLegs(g, "#C81D25", "#F6C445");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.43, 0.98, 20), stdMat("#C81D25", 0.82, 0.22));
    torso.position.y = 1.24; torso.scale.set(1.06, 1, 0.82); g.add(torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.16), stdMat("#F6C445", 0.92, 0.19));
    chest.position.set(0, 1.4, 0.36); g.add(chest);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 12, 24), stdMat("#272D38", 0.8, 0.35));
    bezel.position.set(0, 1.41, 0.46); g.add(bezel);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 24), basic("#7DD3FC"));
    core.rotation.x = Math.PI / 2; core.position.set(0, 1.41, 0.47); g.add(core);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), stdMat("#C81D25", 0.82, 0.22));
      sh.position.set(s * 0.64, 1.56, 0); g.add(sh);
    }
    addArm(g, -0.68, 1.48, "#C81D25", "#F6C445", -0.28, -0.18, false);
    const rArm = addArm(g, 0.68, 1.48, "#C81D25", "#F6C445", -0.32, -0.45, true);
    addInfinityStones(rArm, 0.66);
    const h = new THREE.Group(); h.position.set(0, 2.24, 0);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.56, 26, 22), stdMat("#C81D25", 0.82, 0.22));
    helm.scale.set(0.95, 1.04, 0.96); h.add(helm);
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.64, 24, 1, false, -Math.PI * 0.44, Math.PI * 0.88), stdMat("#F6C445", 0.92, 0.19));
    fp.position.set(0, -0.05, 0.27); h.add(fp);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.22), stdMat("#C81D25", 0.82, 0.22));
    brow.position.set(0, 0.25, 0.44); h.add(brow);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.06, 0.065), basic("#7DD3FC"));
      eye.position.set(s * 0.14, 0.06, 0.55); eye.rotation.z = s * -0.14; h.add(eye);
    }
    g.add(h);
  } else if (kind === "doom") {
    addRearCape(g, 0.5, 1.02, 1.98, "#0A4F30");
    addLegs(g, "#47515C", "#C8D2DC");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.44, 1.02, 20), stdMat("#47515C", 0.86, 0.3));
    torso.position.y = 1.25; torso.scale.set(1.06, 1, 0.84); g.add(torso);
    const tunic = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.14), stdMat("#0F7A4A", 0.12, 0.72));
    tunic.position.set(0, 0.96, 0.37); g.add(tunic);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.09), stdMat("#E6BC4C", 0.9, 0.22));
    buckle.position.set(0, 0.88, 0.44); g.add(buckle);
    for (const s of [-1, 1]) {
      const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 16), stdMat("#E6BC4C", 0.9, 0.22));
      cl.rotation.x = Math.PI / 2; cl.position.set(s * 0.42, 1.56, 0.41); g.add(cl);
      const pa = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), stdMat("#C8D2DC", 0.92, 0.2));
      pa.position.set(s * 0.64, 1.58, 0); g.add(pa);
    }
    addArm(g, -0.68, 1.48, "#47515C", "#C8D2DC", -0.26, 0, false);
    const rArm = addArm(g, 0.68, 1.48, "#47515C", "#C8D2DC", -0.18, -0.58, true);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), glowMat("#10F981", 1.35));
    orb.position.set(0, 0.88, 0.08); rArm.add(orb);
    accentProp = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 10, 32), basic("#39FF88"));
    accentProp.position.copy(orb.position); rArm.add(accentProp);
    const h = new THREE.Group(); h.position.set(0, 2.26, 0);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 20, Math.PI * 0.22, Math.PI * 1.56, 0, Math.PI * 0.82), stdMat("#0F7A4A", 0.12, 0.72, { side: THREE.DoubleSide }));
    hood.rotation.y = Math.PI * 0.5; hood.position.set(0, 0.06, -0.14); h.add(hood);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.11, 14, 28), stdMat("#0F7A4A", 0.12, 0.72));
    brim.position.set(0, 0.04, 0.12); brim.scale.set(0.96, 1.08, 0.8); h.add(brim);
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.29, 0.66, 22, 1, false, -Math.PI * 0.45, Math.PI * 0.9), stdMat("#C8D2DC", 0.92, 0.2));
    mask.position.set(0, -0.04, 0.22); h.add(mask);
    for (let i = -2; i <= 2; i++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.06), stdMat("#47515C", 0.85, 0.3));
      v.position.set(i * 0.075, -0.22, 0.54); h.add(v);
    }
    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.06), stdMat("#040706", 0.1, 0.9));
    sock.position.set(0, 0.08, 0.51); h.add(sock);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.068, 0.075), basic("#39FF88"));
      eye.position.set(s * 0.135, 0.08, 0.565); eye.rotation.z = s * -0.18; h.add(eye);
    }
    g.add(h);
  } else if (kind === "loki") {
    addRearCape(g, 0.46, 1.05, 1.88, "#0A4930");
    addLegs(g, "#14221C", "#F3C44E");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.4, 1.06, 18), stdMat("#0F6B43", 0.15, 0.72));
    torso.position.y = 1.2; g.add(torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.14), stdMat("#F3C44E", 0.92, 0.2));
    chest.position.set(0, 1.24, 0.43); g.add(chest);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.62, 8, 14), stdMat("#0F6B43", 0.15, 0.72));
      arm.position.set(s * 0.76, 1.66, 0.16); arm.rotation.z = s * -1.08; arm.rotation.x = -0.35; g.add(arm);
      const aura = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), basic("#39FF88"));
      aura.position.set(s * 1.12, 1.86, 0.28); g.add(aura);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 22, 18), stdMat("#E9C2A6", 0.05, 0.65));
    head.position.set(0, 2.2, 0); g.add(head);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 12, 26), stdMat("#F3C44E", 0.92, 0.2));
    crown.rotation.x = Math.PI / 2 + 0.08; crown.position.set(0, 2.48, 0.02); g.add(crown);
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.34, 2.52, 0.22),
        new THREE.Vector3(s * 0.74, 2.94, 0.36),
        new THREE.Vector3(s * 0.92, 3.52, 0.16),
        new THREE.Vector3(s * 0.56, 3.82, -0.18),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.08, 10, false), stdMat("#F3C44E", 0.92, 0.2)));
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), basic("#39FF88"));
      eye.position.set(s * 0.15, 2.18, 0.42); g.add(eye);
    }
  } else if (kind === "thanos") {
    addLegs(g, "#3B265E", "#D4AF37", 1.18);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.54, 1.12, 20), stdMat("#272B47", 0.78, 0.28));
    torso.position.y = 1.28; torso.scale.set(1.12, 1, 0.88); g.add(torso);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.48, 0.22), stdMat("#E5B83E", 0.9, 0.22));
    plate.position.set(0, 1.46, 0.39); g.add(plate);
    for (const s of [-1, 1]) {
      const pa = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), stdMat("#E5B83E", 0.9, 0.22));
      pa.position.set(s * 0.78, 1.66, 0); g.add(pa);
    }
    addArm(g, 0.82, 1.54, "#7C3AED", "#E5B83E", -0.25, -0.18, false, 1.15);
    const lArm = addArm(g, -0.82, 1.54, "#7C3AED", "#E5B83E", 0.28, -0.45, true, 1.22);
    addInfinityStones(lArm, 0.78);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 20), stdMat("#8B5CF6", 0.08, 0.62));
    head.position.set(0, 2.34, 0); g.add(head);
    const helm = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 12, 24), stdMat("#E5B83E", 0.92, 0.2));
    helm.rotation.x = Math.PI / 2; helm.position.set(0, 2.52, 0); g.add(helm);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.48), stdMat("#E5B83E", 0.92, 0.2));
    crest.position.set(0, 2.74, 0.18); g.add(crest);
    for (let i = -2; i <= 2; i++) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.08), stdMat("#5B21B6", 0.1, 0.7));
      r.position.set(i * 0.08, 2.02, 0.5); g.add(r);
    }
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), basic("#FDE047"));
      eye.position.set(s * 0.16, 2.34, 0.53); g.add(eye);
    }
  } else if (kind === "celestial") {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.56, 1.45, 8), stdMat("#991B1B", 0.85, 0.24));
    torso.position.y = 1.38; g.add(torso);
    addLegs(g, "#7F1D1D", "#F59E0B", 1.15);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.08, 12, 36), basic("#FACC15"));
    halo.position.set(0, 2.25, -0.5); g.add(halo);
    accentProp = halo;
    addArm(g, -0.9, 1.65, "#991B1B", "#F59E0B", -0.2, -0.2, false, 1.12);
    addArm(g, 0.9, 1.65, "#991B1B", "#F59E0B", 0.2, -0.35, true, 1.12);
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 0.96, 8), stdMat("#B91C1C", 0.88, 0.2));
    helm.position.set(0, 2.52, 0); g.add(helm);
    for (let r = 0; r < 3; r++) {
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), basic("#FEF08A"));
        eye.position.set(s * (0.12 + r * 0.05), 2.35 + r * 0.16, 0.51); g.add(eye);
      }
    }
  } else if (kind === "strange") {
    addRearCape(g, 0.52, 1.06, 2.02, "#B91C1C");
    addLegs(g, "#1E293B", "#451A03");
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.36, 18, 1, true, Math.PI * 0.45, Math.PI * 1.1), stdMat("#DC2626", 0.1, 0.72, { side: THREE.DoubleSide }));
    collar.position.set(0, 1.9, -0.08); g.add(collar);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 1.08, 18), stdMat("#1E3A8A", 0.15, 0.72));
    torso.position.y = 1.24; g.add(torso);
    const eyeAg = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), basic("#39FF88"));
    eyeAg.position.set(0, 1.5, 0.46); g.add(eyeAg);
    addArm(g, -0.66, 1.48, "#1E3A8A", "#E9C2A6", -0.25, -0.2, false);
    const rArm = addArm(g, 0.66, 1.48, "#1E3A8A", "#E9C2A6", -0.22, -0.58, true);
    accentProp = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.04, 10, 32), basic("#FB923C"));
    accentProp.position.set(0, 0.75, 0.16); rArm.add(accentProp);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.47, 22, 18), stdMat("#E9C2A6", 0.05, 0.65));
    head.position.set(0, 2.22, 0); g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.49, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), stdMat("#1F2937", 0.1, 0.8));
    hair.position.set(0, 2.3, -0.05); g.add(hair);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), basic("#38BDF8"));
      eye.position.set(s * 0.15, 2.2, 0.44); g.add(eye);
    }
  } else if (kind === "wanda") {
    addRearCape(g, 0.48, 0.98, 1.9, "#7F1D1D");
    addLegs(g, "#450A0A", "#DC2626");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 1.04, 18), stdMat("#B91C1C", 0.32, 0.48));
    torso.position.y = 1.24; g.add(torso);
    for (const s of [-1, 1]) {
      const arm = addArm(g, s * 0.62, 1.48, "#991B1B", "#E9C2A6", s * 0.25, -0.5, true);
      const hex = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), glowMat("#FF2E63", 1.5));
      hex.position.set(0, 0.78, 0.08); arm.add(hex);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.47, 22, 18), stdMat("#F1C9AE", 0.05, 0.65));
    head.position.set(0, 2.22, 0); g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 16, Math.PI * 0.2, Math.PI * 1.6, 0, Math.PI * 0.68), stdMat("#7C2D12", 0.1, 0.75, { side: THREE.DoubleSide }));
    hair.rotation.y = Math.PI * 0.5; hair.position.set(0, 2.26, -0.1); g.add(hair);
    // Iconic Scarlet Witch horned tiara
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 4), stdMat("#EF4444", 0.72, 0.25));
      fin.position.set(s * 0.2, 2.66, 0.28); fin.rotation.z = s * -0.22; g.add(fin);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), basic("#FF3B4E"));
      eye.position.set(s * 0.15, 2.2, 0.44); g.add(eye);
    }
  } else if (kind === "magneto") {
    addRearCape(g, 0.52, 1.06, 2.02, "#581C87");
    addLegs(g, "#6B21A8", "#B91C1C");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 1.04, 18), stdMat("#991B1B", 0.72, 0.26));
    torso.position.y = 1.24; g.add(torso);
    addArm(g, -0.68, 1.48, "#6B21A8", "#B91C1C", -0.25, -0.25, false);
    const rArm = addArm(g, 0.68, 1.48, "#6B21A8", "#B91C1C", -0.25, -0.5, true);
    accentProp = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 28), stdMat("#CBD5E1", 0.95, 0.15));
    accentProp.position.set(0, 0.75, 0.1); rArm.add(accentProp);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.54, 24, 20), stdMat("#991B1B", 0.78, 0.24));
    helm.position.set(0, 2.24, 0); g.add(helm);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.5, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8), stdMat("#18181B", 0.2, 0.8));
    face.position.set(0, 2.16, 0.22); g.add(face);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), basic("#E879F9"));
      eye.position.set(s * 0.14, 2.24, 0.52); g.add(eye);
    }
  } else if (kind === "deadpool") {
    addLegs(g, "#DC2626", "#18181B");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.42, 1.0, 18), stdMat("#DC2626", 0.25, 0.6));
    torso.position.y = 1.24; g.add(torso);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.48), stdMat("#18181B", 0.3, 0.7));
    band.position.y = 0.86; g.add(band);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), stdMat("#FACC15", 0.9, 0.22));
    buckle.position.set(0, 0.86, 0.44); g.add(buckle);
    // Twin crossed katanas behind back
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.04), stdMat("#E2E8F0", 0.95, 0.18));
      blade.position.set(0, 1.88, -0.45); blade.rotation.z = s * 0.52; g.add(blade);
    }
    addArm(g, -0.66, 1.48, "#DC2626", "#18181B", -0.25, -0.2, false);
    addArm(g, 0.66, 1.48, "#DC2626", "#18181B", -0.35, -0.4, true);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.54, 24, 20), stdMat("#DC2626", 0.25, 0.6));
    head.position.set(0, 2.24, 0); g.add(head);
    for (const s of [-1, 1]) {
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.06), stdMat("#09090B", 0.1, 0.85));
      patch.position.set(s * 0.17, 2.24, 0.49); patch.rotation.z = s * -0.18; g.add(patch);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.07), basic("#FFFFFF"));
      eye.position.set(s * 0.17, 2.24, 0.525); eye.rotation.z = s * -0.24; g.add(eye);
    }
  } else if (kind === "wolverine") {
    addLegs(g, "#FACC15", "#1D4ED8");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 1.0, 18), stdMat("#FACC15", 0.2, 0.6));
    torso.position.y = 1.24; g.add(torso);
    for (const s of [-1, 1]) {
      const arm = addArm(g, s * 0.68, 1.48, "#EAB308", "#1D4ED8", s * 0.26, -0.45, true);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.62, 0.025), stdMat("#E2E8F0", 0.96, 0.12));
        claw.position.set(c * 0.08, 0.86, 0.08); arm.add(claw);
      }
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.53, 24, 20), stdMat("#FACC15", 0.2, 0.6));
    head.position.set(0, 2.24, 0); g.add(head);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.54, 4), stdMat("#0F172A", 0.2, 0.7));
      wing.position.set(s * 0.48, 2.52, 0.1); wing.rotation.z = s * -0.58; g.add(wing);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.06), basic("#FFFFFF"));
      eye.position.set(s * 0.16, 2.26, 0.5); eye.rotation.z = s * -0.2; g.add(eye);
    }
  } else if (kind === "spidey") {
    addLegs(g, "#1D4ED8", "#DC2626");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 1.0, 18), stdMat("#DC2626", 0.2, 0.58));
    torso.position.y = 1.24; g.add(torso);
    const spLogo = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), stdMat("#09090B", 0.2, 0.7));
    spLogo.position.set(0, 1.4, 0.48); spLogo.scale.set(1.1, 1.4, 0.4); g.add(spLogo);
    addArm(g, -0.64, 1.48, "#1D4ED8", "#DC2626", -0.28, -0.2, false);
    const rArm = addArm(g, 0.64, 1.48, "#1D4ED8", "#DC2626", -0.35, -0.6, true);
    const web = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8), basic("#E2E8F0"));
    web.position.set(0, 1.15, 0.08); rArm.add(web);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.53, 24, 20), stdMat("#DC2626", 0.2, 0.58));
    head.position.set(0, 2.24, 0); g.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), basic("#FFFFFF"));
      eye.position.set(s * 0.17, 2.24, 0.49); eye.rotation.z = s * -0.26; g.add(eye);
    }
  } else if (kind === "venom") {
    addLegs(g, "#0F1218", "#0F1218", 1.16);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.5, 1.14, 20), stdMat("#0D1017", 0.5, 0.24));
    torso.position.y = 1.28; g.add(torso);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), basic("#F8FAFC"));
    emblem.position.set(0, 1.45, 0.58); emblem.scale.set(1.4, 1.0, 0.25); g.add(emblem);
    addArm(g, -0.82, 1.54, "#0D1017", "#1E293B", -0.28, -0.25, false, 1.15);
    addArm(g, 0.82, 1.54, "#0D1017", "#1E293B", -0.24, -0.5, true, 1.15);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.58, 24, 20), stdMat("#0D1017", 0.5, 0.22));
    head.position.set(0, 2.32, 0); g.add(head);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.22), basic("#FFFFFF"));
    jaw.position.set(0, 2.02, 0.46); g.add(jaw);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.07), basic("#FFFFFF"));
      eye.position.set(s * 0.2, 2.38, 0.52); eye.rotation.z = s * -0.32; g.add(eye);
    }
  } else if (kind === "ultron") {
    addLegs(g, "#94A3B8", "#334155");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 1.06, 16), stdMat("#CBD5E1", 0.94, 0.2));
    torso.position.y = 1.26; g.add(torso);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), basic("#FF3B4E"));
    core.position.set(0, 1.44, 0.52); g.add(core);
    addArm(g, -0.7, 1.5, "#CBD5E1", "#475569", -0.24, -0.2, false);
    const rArm = addArm(g, 0.7, 1.5, "#CBD5E1", "#475569", -0.22, -0.5, true);
    accentProp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), basic("#FF3B4E"));
    accentProp.position.set(0, 0.78, 0.08); rArm.add(accentProp);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.76, 16), stdMat("#CBD5E1", 0.94, 0.18));
    head.position.set(0, 2.26, 0); g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.12), basic("#FF3B4E"));
    visor.position.set(0, 2.3, 0.38); g.add(visor);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.1), basic("#FF3B4E"));
    mouth.position.set(0, 2.02, 0.36); g.add(mouth);
  } else if (kind === "hulk") {
    addLegs(g, "#6D28D9", "#22C55E", 1.25);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.58, 1.18, 18), stdMat("#16A34A", 0.08, 0.65));
    torso.position.y = 1.3; torso.scale.set(1.16, 1, 0.88); g.add(torso);
    addArm(g, -0.88, 1.58, "#16A34A", "#22C55E", -0.28, -0.22, false, 1.25);
    const rArm = addArm(g, 0.88, 1.58, "#16A34A", "#FACC15", -0.24, -0.5, true, 1.25);
    addInfinityStones(rArm, 0.82);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 18), stdMat("#16A34A", 0.08, 0.62));
    head.position.set(0, 2.38, 0); g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), stdMat("#09090B", 0.1, 0.85));
    hair.position.set(0, 2.46, -0.05); g.add(hair);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.06), basic("#86EFAC"));
      eye.position.set(s * 0.17, 2.36, 0.52); g.add(eye);
    }
  } else if (kind === "thor") {
    addRearCape(g, 0.5, 1.04, 1.98, "#B91C1C");
    addLegs(g, "#1E293B", "#475569");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 1.02, 18), stdMat("#1E3A5F", 0.72, 0.3));
    torso.position.y = 1.24; g.add(torso);
    for (let i = 0; i < 4; i++) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), stdMat("#E2E8F0", 0.9, 0.2));
      disc.rotation.x = Math.PI / 2; disc.position.set(i % 2 === 0 ? -0.18 : 0.18, i < 2 ? 1.5 : 1.18, 0.48); g.add(disc);
    }
    addArm(g, -0.68, 1.48, "#1E3A5F", "#E9C2A6", -0.25, -0.2, false);
    const rArm = addArm(g, 0.68, 1.48, "#1E3A5F", "#E9C2A6", -0.28, -0.42, true);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 8), stdMat("#78350F", 0.2, 0.75));
    handle.position.set(0, 0.95, 0.06); rArm.add(handle);
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.18), basic("#7DD3FC"));
    axeHead.position.set(0, 1.62, 0.06); rArm.add(axeHead);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 22, 18), stdMat("#E9C2A6", 0.05, 0.65));
    head.position.set(0, 2.22, 0); g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.53, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), stdMat("#FACC15", 0.2, 0.65));
    hair.position.set(0, 2.3, -0.06); g.add(hair);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), basic("#38BDF8"));
      eye.position.set(s * 0.15, 2.2, 0.46); g.add(eye);
    }
  } else if (kind === "surfer") {
    addLegs(g, "#E2E8F0", "#CBD5E1");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 1.02, 20), stdMat("#E2E8F0", 0.98, 0.12));
    torso.position.y = 1.24; g.add(torso);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 2.8), stdMat("#F1F5F9", 0.98, 0.08));
    board.position.set(0, 0.04, 0); board.rotation.y = 0.28; g.add(board);
    addArm(g, -0.64, 1.48, "#E2E8F0", "#FFFFFF", -0.35, -0.1, false);
    addArm(g, 0.64, 1.48, "#E2E8F0", "#FFFFFF", -0.35, -0.45, true);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 24, 20), stdMat("#E2E8F0", 0.98, 0.12));
    head.position.set(0, 2.22, 0); g.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), basic("#38BDF8"));
      eye.position.set(s * 0.15, 2.22, 0.46); g.add(eye);
    }
  } else {
    if (kind !== "cap") console.warn(`Unknown character kind "${kind}", falling back to "cap".`);
    // Captain America (default)
    addLegs(g, "#1E3A8A", "#7F1D1D");
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.42, 1.0, 20), stdMat("#1D4ED8", 0.3, 0.52));
    torso.position.y = 1.24; g.add(torso);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), basic("#FFFFFF"));
    star.position.set(0, 1.4, 0.49); star.scale.set(1, 1, 0.35); g.add(star);
    const lArm = addArm(g, -0.68, 1.48, "#1D4ED8", "#7F1D1D", -0.25, -0.35, false);
    const shieldRed = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 32), stdMat("#DC2626", 0.85, 0.2));
    shieldRed.rotation.z = Math.PI / 2; shieldRed.position.set(-0.22, -0.35, 0.14); lArm.add(shieldRed);
    const shieldW = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.095, 32), stdMat("#F8FAFC", 0.85, 0.2));
    shieldW.rotation.z = Math.PI / 2; shieldW.position.set(-0.22, -0.35, 0.14); lArm.add(shieldW);
    const shieldB = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 32), stdMat("#1D4ED8", 0.85, 0.2));
    shieldB.rotation.z = Math.PI / 2; shieldB.position.set(-0.22, -0.35, 0.14); lArm.add(shieldB);
    addArm(g, 0.68, 1.48, "#1D4ED8", "#7F1D1D", -0.3, -0.45, true);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.51, 24, 20), stdMat("#1D4ED8", 0.3, 0.5));
    head.position.set(0, 2.24, 0); g.add(head);
    const chin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.3, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9), stdMat("#E9C2A6", 0.05, 0.65));
    chin.position.set(0, 2.02, 0.24); g.add(chin);
    const aBadge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.06), basic("#FFFFFF"));
    aBadge.position.set(0, 2.52, 0.48); g.add(aBadge);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), basic("#FFFFFF"));
      eye.position.set(s * 0.14, 2.24, 0.48); g.add(eye);
    }
  }

  g.userData.accentProp = accentProp;
  return g;
}
