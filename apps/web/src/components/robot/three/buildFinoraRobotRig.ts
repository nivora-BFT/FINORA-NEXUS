import * as THREE from "three";
import {
  createChestChartTexture,
  createContactShadowTexture,
  createRobotFaceTexture,
} from "./robotFaceTexture";

export interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  thumb: THREE.Group;
  indexFinger: THREE.Group;
  otherFingers: THREE.Group;
}

export interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

export interface FinoraRobotRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  antenna: THREE.Group;
  leftArm: ArmRig;
  rightArm: ArmRig;
  leftLeg: LegRig;
  rightLeg: LegRig;
  holoPad: THREE.Group;
  holoScanRing: THREE.Mesh;
  holoParticles: THREE.Points;
  contactShadow: THREE.Mesh;
  face: ReturnType<typeof createRobotFaceTexture>;
  setHologramMode: (enabled: boolean) => void;
  dispose: () => void;
}

function createRoundedPanelGeometry(
  w: number,
  h: number,
  r: number,
  depth: number,
) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

export function buildFinoraRobotRig(): FinoraRobotRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Solid Ceramic & Metallic Blue Materials (matching 360° Finora reference)
  const whiteCeramic = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7faff,
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.78,
      clearcoatRoughness: 0.12,
    }),
  );
  const royalBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x0757c8,
      roughness: 0.22,
      metalness: 0.65,
    }),
  );
  const electricBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x087bee,
      roughness: 0.2,
      metalness: 0.6,
    }),
  );
  const darkJoint = track(
    new THREE.MeshStandardMaterial({
      color: 0x071535,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );
  const cyanGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0x00c9f5,
      emissive: 0x00c9f5,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    }),
  );

  // Hologram Mode Materials
  const holoWhite = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8deeff,
      emissive: 0x00c9f5,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.44,
      roughness: 0.15,
    }),
  );
  const holoBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x00c9f5,
      emissive: 0x087bee,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.62,
    }),
  );

  const face = createRobotFaceTexture();
  track(face.texture);
  const faceMat = track(new THREE.MeshBasicMaterial({ map: face.texture }));

  const chestTexture = createChestChartTexture();
  track(chestTexture);
  const chestMat = track(new THREE.MeshBasicMaterial({ map: chestTexture }));

  const shadowTexture = createContactShadowTexture();
  track(shadowTexture);

  // Track meshes by material role for clean Hologram Mode toggling
  const whiteMeshes: THREE.Mesh[] = [];
  const royalMeshes: THREE.Mesh[] = [];
  const electricMeshes: THREE.Mesh[] = [];
  const jointMeshes: THREE.Mesh[] = [];

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    role?: "white" | "royal" | "electric" | "joint",
  ) => {
    const m = new THREE.Mesh(track(geo), mat);
    parent.add(m);
    if (role === "white") whiteMeshes.push(m);
    else if (role === "royal") royalMeshes.push(m);
    else if (role === "electric") electricMeshes.push(m);
    else if (role === "joint") jointMeshes.push(m);
    return m;
  };

  const root = new THREE.Group();

  // Holographic cyan platform + soft contact shadow
  const holoPad = new THREE.Group();
  const outerRing = addMesh(
    holoPad,
    new THREE.RingGeometry(0.66, 0.76, 56),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x00c9f5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      }),
    ),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.015;

  const midRing = addMesh(
    holoPad,
    new THREE.RingGeometry(0.47, 0.51, 48),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x8deeff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      }),
    ),
  );
  midRing.rotation.x = -Math.PI / 2;
  midRing.position.y = 0.018;

  const innerDisc = addMesh(
    holoPad,
    new THREE.CircleGeometry(0.64, 48),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x087bee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.2,
      }),
    ),
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = 0.012;
  root.add(holoPad);

  const contactShadow = addMesh(
    root,
    new THREE.PlaneGeometry(1.16, 0.9),
    track(
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.022;

  // Holographic Scanning Ring & Floating Particles (visible in Hologram Mode)
  const holoScanRing = addMesh(
    root,
    new THREE.TorusGeometry(0.62, 0.012, 8, 48),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x8deeff,
        transparent: true,
        opacity: 0.72,
      }),
    ),
  );
  holoScanRing.rotation.x = Math.PI / 2;
  holoScanRing.position.y = 0.8;
  holoScanRing.visible = false;

  const particleCount = 36;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2;
    const radius = 0.42 + (i % 5) * 0.08;
    particlePositions[i * 3] = Math.cos(angle) * radius;
    particlePositions[i * 3 + 1] = 0.1 + (i / particleCount) * 2.1;
    particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const particleGeo = track(new THREE.BufferGeometry());
  particleGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(particlePositions, 3),
  );
  const holoParticles = new THREE.Points(
    particleGeo,
    track(
      new THREE.PointsMaterial({
        color: 0x8deeff,
        size: 0.036,
        transparent: true,
        opacity: 0.85,
      }),
    ),
  );
  holoParticles.visible = false;
  root.add(holoParticles);

  // Hips / Pelvis (feet rest cleanly at y = 0 when hips.y = 0.90)
  const hips = new THREE.Group();
  hips.position.y = 0.9;
  root.add(hips);

  const pelvis = addMesh(
    hips,
    new THREE.SphereGeometry(0.215, 28, 20),
    whiteCeramic,
    "white",
  );
  pelvis.scale.set(1.18, 0.72, 0.94);

  const pelvisBelt = addMesh(
    hips,
    new THREE.TorusGeometry(0.185, 0.022, 10, 28),
    royalBlue,
    "royal",
  );
  pelvisBelt.rotation.x = Math.PI / 2;
  pelvisBelt.position.y = 0.06;

  const waistCollar = addMesh(
    hips,
    new THREE.CylinderGeometry(0.15, 0.17, 0.11, 24),
    darkJoint,
    "joint",
  );
  waistCollar.position.y = 0.115;

  // Torso (Sculpted rounded chestplate + 360° side/back armor)
  const torso = new THREE.Group();
  torso.position.y = 0.155;
  hips.add(torso);

  const chestBody = addMesh(
    torso,
    new THREE.SphereGeometry(0.325, 32, 24),
    whiteCeramic,
    "white",
  );
  chestBody.scale.set(1.1, 1.04, 0.9);
  chestBody.position.y = 0.29;

  // Side torso blue armor accents (visible in 90° & 270° profile views)
  [-1, 1].forEach((side) => {
    const sideAccent = addMesh(
      torso,
      new THREE.SphereGeometry(0.12, 16, 14),
      electricBlue,
      "electric",
    );
    sideAccent.scale.set(0.45, 1.15, 0.85);
    sideAccent.position.set(side * 0.31, 0.27, 0);
  });

  const collarTrim = addMesh(
    torso,
    new THREE.TorusGeometry(0.175, 0.026, 12, 28),
    electricBlue,
    "electric",
  );
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 0.56;

  // Front Chest Display (Rounded bezel + glowing growth chart)
  const chestFrame = addMesh(
    torso,
    createRoundedPanelGeometry(0.37, 0.27, 0.055, 0.045),
    darkJoint,
    "joint",
  );
  chestFrame.position.set(0, 0.3, 0.262);

  const chestScreen = addMesh(
    torso,
    new THREE.PlaneGeometry(0.31, 0.21),
    chestMat,
  );
  chestScreen.position.set(0, 0.3, 0.301);

  // Back 180° Torso Display (Matching 135°, 180°, 225° views in reference sheet)
  const backFrame = addMesh(
    torso,
    createRoundedPanelGeometry(0.32, 0.24, 0.05, 0.04),
    darkJoint,
    "joint",
  );
  backFrame.position.set(0, 0.31, -0.258);

  const backScreen = addMesh(
    torso,
    new THREE.PlaneGeometry(0.26, 0.18),
    chestMat,
  );
  backScreen.rotation.y = Math.PI;
  backScreen.position.set(0, 0.31, -0.295);

  // Neck + Head
  const neck = addMesh(
    torso,
    new THREE.CylinderGeometry(0.095, 0.115, 0.11, 20),
    darkJoint,
    "joint",
  );
  neck.position.y = 0.62;

  const head = new THREE.Group();
  head.position.y = 0.945;
  torso.add(head);

  const headShell = addMesh(
    head,
    new THREE.SphereGeometry(0.47, 36, 28),
    whiteCeramic,
    "white",
  );
  headShell.scale.set(1.2, 0.92, 0.99);

  // Sleek royal-blue top helmet crest & cyan brow light strip (from Design Board)
  const helmetCrest = addMesh(
    head,
    new THREE.SphereGeometry(0.32, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
    royalBlue,
    "royal",
  );
  helmetCrest.scale.set(1.18, 0.56, 1.04);
  helmetCrest.position.set(0, 0.25, -0.02);

  const browStrip = addMesh(
    head,
    new THREE.TorusGeometry(0.39, 0.011, 8, 28, Math.PI * 0.65),
    cyanGlow,
  );
  browStrip.rotation.set(Math.PI / 2 - 0.35, 0, Math.PI * 0.175);
  browStrip.position.set(0, 0.23, 0.14);

  // Curved recessed visor bezel + curved digital face screen (looks sleek from 45° & 90°!)
  const visorBezel = addMesh(
    head,
    new THREE.SphereGeometry(0.41, 32, 24),
    darkJoint,
    "joint",
  );
  visorBezel.scale.set(1.12, 0.78, 0.66);
  visorBezel.position.set(0, -0.01, 0.22);

  // Curved cylindrical visor screen wrapping the front arc
  const curvedFaceGeo = new THREE.CylinderGeometry(
    0.455,
    0.455,
    0.34,
    28,
    1,
    true,
    -0.62,
    1.24,
  );
  // Flip UVs horizontally so texture reads left-to-right from camera
  const uv = curvedFaceGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1 - uv.getX(i));
  }
  const faceCurved = addMesh(head, curvedFaceGeo, faceMat);
  faceCurved.scale.set(1.06, 1, 0.95);
  faceCurved.position.set(0, -0.01, 0.055);

  // Dual-layer Royal & Electric Blue Side Headphones + Cyan Glow Ring
  [-1, 1].forEach((side) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.525, 0, 0);
    head.add(ear);

    const outerCup = addMesh(
      ear,
      new THREE.CylinderGeometry(0.155, 0.155, 0.095, 28),
      royalBlue,
      "royal",
    );
    outerCup.rotation.z = Math.PI / 2;

    const midCup = addMesh(
      ear,
      new THREE.CylinderGeometry(0.125, 0.125, 0.105, 28),
      electricBlue,
      "electric",
    );
    midCup.rotation.z = Math.PI / 2;

    const glowRing = addMesh(
      ear,
      new THREE.TorusGeometry(0.105, 0.018, 12, 28),
      cyanGlow,
    );
    glowRing.rotation.y = Math.PI / 2;
    glowRing.position.x = side * 0.054;

    const coreGlow = addMesh(
      ear,
      new THREE.SphereGeometry(0.032, 12, 12),
      cyanGlow,
    );
    coreGlow.position.x = side * 0.052;
  });

  // Antenna
  const antenna = new THREE.Group();
  antenna.position.set(0.25, 0.36, 0);
  antenna.rotation.z = -0.24;
  head.add(antenna);

  const stalk = addMesh(
    antenna,
    new THREE.CylinderGeometry(0.016, 0.022, 0.21, 12),
    electricBlue,
    "electric",
  );
  stalk.position.y = 0.105;

  const tip = addMesh(
    antenna,
    new THREE.SphereGeometry(0.054, 18, 18),
    cyanGlow,
  );
  tip.position.y = 0.225;

  // Articulated Arms
  const buildArm = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.4, 0.46, 0);
    torso.add(shoulder);

    addMesh(shoulder, new THREE.SphereGeometry(0.096, 20, 16), royalBlue, "royal");

    const upperArm = addMesh(
      shoulder,
      new THREE.CapsuleGeometry(0.074, 0.165, 10, 18),
      whiteCeramic,
      "white",
    );
    upperArm.position.y = -0.145;

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    addMesh(elbow, new THREE.SphereGeometry(0.068, 18, 14), darkJoint, "joint");

    const forearm = addMesh(
      elbow,
      new THREE.CapsuleGeometry(0.07, 0.16, 10, 18),
      whiteCeramic,
      "white",
    );
    forearm.position.y = -0.135;

    const wristBand = addMesh(
      elbow,
      new THREE.CylinderGeometry(0.066, 0.066, 0.044, 18),
      royalBlue,
      "royal",
    );
    wristBand.position.y = -0.245;

    const wrist = new THREE.Group();
    wrist.position.y = -0.28;
    elbow.add(wrist);

    const palm = addMesh(
      wrist,
      createRoundedPanelGeometry(0.09, 0.088, 0.025, 0.045),
      whiteCeramic,
      "white",
    );
    palm.position.y = -0.04;

    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.048, -0.025, 0.015);
    wrist.add(thumb);
    const thumbMesh = addMesh(
      thumb,
      new THREE.CapsuleGeometry(0.015, 0.036, 6, 10),
      whiteCeramic,
      "white",
    );
    thumbMesh.position.y = -0.022;

    const indexFinger = new THREE.Group();
    indexFinger.position.set(-side * 0.025, -0.082, 0.012);
    wrist.add(indexFinger);
    const indexMesh = addMesh(
      indexFinger,
      new THREE.CapsuleGeometry(0.014, 0.046, 6, 10),
      whiteCeramic,
      "white",
    );
    indexMesh.position.y = -0.028;

    const otherFingers = new THREE.Group();
    otherFingers.position.set(side * 0.012, -0.082, 0.008);
    wrist.add(otherFingers);
    [-0.014, 0.006, 0.026].forEach((fx, idx) => {
      const fMesh = addMesh(
        otherFingers,
        new THREE.CapsuleGeometry(0.013, 0.044 - idx * 0.005, 6, 10),
        whiteCeramic,
        "white",
      );
      fMesh.position.set(side * fx, -0.026, 0);
    });

    return { shoulder, elbow, wrist, thumb, indexFinger, otherFingers };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Legs with Flared Sci-Fi Boot Cuffs (360° profile accurate!)
  const shinProfile = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.084, -0.12),
    new THREE.Vector2(0.104, -0.28),
    new THREE.Vector2(0.095, -0.34),
    new THREE.Vector2(0.068, -0.36),
  ];

  const buildLeg = (side: -1 | 1): LegRig => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.168, -0.05, 0);
    hips.add(hip);

    addMesh(hip, new THREE.SphereGeometry(0.088, 18, 14), darkJoint, "joint");

    const thigh = addMesh(
      hip,
      new THREE.CapsuleGeometry(0.088, 0.21, 10, 18),
      whiteCeramic,
      "white",
    );
    thigh.position.y = -0.175;

    // Curved blue outer thigh trim (seen in 90° & 270° profiles)
    const thighTrim = addMesh(
      hip,
      new THREE.BoxGeometry(0.024, 0.14, 0.06),
      electricBlue,
      "electric",
    );
    thighTrim.position.set(side * 0.084, -0.175, 0);

    const knee = new THREE.Group();
    knee.position.y = -0.37;
    hip.add(knee);

    const kneeCap = addMesh(
      knee,
      new THREE.SphereGeometry(0.082, 18, 14),
      royalBlue,
      "royal",
    );
    kneeCap.position.z = 0.024;

    // Flared sci-fi boot cuff shin
    addMesh(knee, new THREE.LatheGeometry(shinProfile, 24), whiteCeramic, "white");

    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);

    const ankleTrim = addMesh(
      ankle,
      new THREE.CylinderGeometry(0.082, 0.088, 0.044, 22),
      electricBlue,
      "electric",
    );
    ankleTrim.position.y = -0.01;

    const bootUpper = addMesh(
      ankle,
      new THREE.SphereGeometry(0.13, 24, 16),
      whiteCeramic,
      "white",
    );
    bootUpper.scale.set(0.98, 0.56, 1.44);
    bootUpper.position.set(0, -0.052, 0.052);

    const sole = addMesh(
      ankle,
      new THREE.CylinderGeometry(0.118, 0.126, 0.036, 24),
      royalBlue,
      "royal",
    );
    sole.scale.set(0.98, 1, 1.4);
    sole.position.set(0, -0.092, 0.052);

    return { hip, knee, ankle };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const setHologramMode = (enabled: boolean) => {
    whiteMeshes.forEach((m) => {
      m.material = enabled ? holoWhite : whiteCeramic;
    });
    royalMeshes.forEach((m) => {
      m.material = enabled ? holoBlue : royalBlue;
    });
    electricMeshes.forEach((m) => {
      m.material = enabled ? holoBlue : electricBlue;
    });
    jointMeshes.forEach((m) => {
      m.material = enabled ? holoBlue : darkJoint;
    });
    holoScanRing.visible = enabled;
    holoParticles.visible = enabled;
  };

  return {
    root,
    hips,
    torso,
    head,
    antenna,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    holoPad,
    holoScanRing,
    holoParticles,
    contactShadow,
    face,
    setHologramMode,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
