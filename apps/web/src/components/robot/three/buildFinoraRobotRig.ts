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
  contactShadow: THREE.Mesh;
  face: ReturnType<typeof createRobotFaceTexture>;
  dispose: () => void;
}

export function buildFinoraRobotRig(): FinoraRobotRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Glossy white ceramic + metallic blue materials matching the Finora 360° reference sheet
  const whiteCeramic = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7faff,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.7,
      clearcoatRoughness: 0.14,
    }),
  );
  const royalBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x0757c8,
      roughness: 0.24,
      metalness: 0.62,
    }),
  );
  const electricBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x087bee,
      roughness: 0.22,
      metalness: 0.58,
    }),
  );
  const darkJoint = track(
    new THREE.MeshStandardMaterial({
      color: 0x081534,
      roughness: 0.38,
      metalness: 0.62,
    }),
  );
  const cyanGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0x00c9f5,
      emissive: 0x00c9f5,
      emissiveIntensity: 1.45,
      roughness: 0.18,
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

  const root = new THREE.Group();

  // Holographic cyan platform + soft contact shadow
  const holoPad = new THREE.Group();
  const outerRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.64, 0.74, 56)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x00c9f5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      }),
    ),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.015;
  holoPad.add(outerRing);

  const midRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.46, 0.5, 48)),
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
  holoPad.add(midRing);

  const innerDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.62, 48)),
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
  holoPad.add(innerDisc);
  root.add(holoPad);

  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.15, 0.88)),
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
  root.add(contactShadow);

  // Hips / Pelvis (feet rest cleanly at y=0 when hips.y = 0.90)
  const hips = new THREE.Group();
  hips.position.y = 0.9;
  root.add(hips);

  const pelvis = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.21, 24, 18)),
    whiteCeramic,
  );
  pelvis.scale.set(1.14, 0.72, 0.92);
  hips.add(pelvis);

  const waistCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.15, 0.17, 0.11, 24)),
    darkJoint,
  );
  waistCollar.position.y = 0.11;
  hips.add(waistCollar);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.15;
  hips.add(torso);

  const chestBody = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.32, 32, 24)),
    whiteCeramic,
  );
  chestBody.scale.set(1.08, 1.05, 0.88);
  chestBody.position.y = 0.29;
  torso.add(chestBody);

  // Blue shoulder collar accents
  const collarTrim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.17, 0.026, 12, 28)),
    electricBlue,
  );
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 0.56;
  torso.add(collarTrim);

  // Chest financial growth display
  const chestFrame = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.37, 0.28, 0.06)),
    darkJoint,
  );
  chestFrame.position.set(0, 0.3, 0.255);
  torso.add(chestFrame);

  const chestScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.32, 0.22)),
    chestMat,
  );
  chestScreen.position.set(0, 0.3, 0.287);
  torso.add(chestScreen);

  // Back Core Display (visible in 180° back view from reference sheet)
  const backCoreFrame = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 24)),
    darkJoint,
  );
  backCoreFrame.rotation.x = Math.PI / 2;
  backCoreFrame.position.set(0, 0.32, -0.265);
  torso.add(backCoreFrame);

  const backCoreRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.08, 0.018, 12, 24)),
    cyanGlow,
  );
  backCoreRing.position.set(0, 0.32, -0.286);
  torso.add(backCoreRing);

  // Neck + Head (large friendly proportions matching Finora mascot)
  const neck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.095, 0.115, 0.11, 20)),
    darkJoint,
  );
  neck.position.y = 0.62;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.94;
  torso.add(head);

  const headShell = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.45, 36, 28)),
    whiteCeramic,
  );
  headShell.scale.set(1.14, 0.92, 0.96);
  head.add(headShell);

  const visorBezel = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.39, 32, 24)),
    darkJoint,
  );
  visorBezel.scale.set(1.06, 0.79, 0.52);
  visorBezel.position.set(0, 0, 0.26);
  head.add(visorBezel);

  const facePlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.59, 0.37)),
    faceMat,
  );
  facePlane.position.set(0, 0, 0.466);
  head.add(facePlane);

  // Blue Side Headphones with cyan glow ring
  const makeEarCup = (side: -1 | 1) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.51, 0, 0);
    const outer = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.15, 0.15, 0.095, 24)),
      royalBlue,
    );
    outer.rotation.z = Math.PI / 2;
    ear.add(outer);

    const trim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.125, 0.125, 0.102, 24)),
      electricBlue,
    );
    trim.rotation.z = Math.PI / 2;
    ear.add(trim);

    const glowRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.105, 0.018, 12, 28)),
      cyanGlow,
    );
    glowRing.rotation.y = Math.PI / 2;
    glowRing.position.x = side * 0.052;
    ear.add(glowRing);
    return ear;
  };
  head.add(makeEarCup(-1));
  head.add(makeEarCup(1));

  // Antenna
  const antenna = new THREE.Group();
  antenna.position.set(0.25, 0.36, 0);
  antenna.rotation.z = -0.26;
  head.add(antenna);

  const stalk = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.022, 0.2, 12)),
    electricBlue,
  );
  stalk.position.y = 0.1;
  antenna.add(stalk);

  const tip = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.052, 18, 18)),
    cyanGlow,
  );
  tip.position.y = 0.22;
  antenna.add(tip);

  // Articulated Arms with Wrist + Thumb + Index + Other Fingers
  const buildArm = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.39, 0.46, 0);
    torso.add(shoulder);

    const shoulderJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.095, 20, 16)),
      royalBlue,
    );
    shoulder.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.072, 0.17, 10, 18)),
      whiteCeramic,
    );
    upperArm.position.y = -0.145;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.068, 18, 14)),
      darkJoint,
    );
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.068, 0.16, 10, 18)),
      whiteCeramic,
    );
    forearm.position.y = -0.135;
    elbow.add(forearm);

    const wristBand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.064, 0.064, 0.042, 18)),
      electricBlue,
    );
    wristBand.position.y = -0.245;
    elbow.add(wristBand);

    const wrist = new THREE.Group();
    wrist.position.y = -0.28;
    elbow.add(wrist);

    const palm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.088, 0.088, 0.056)),
      whiteCeramic,
    );
    palm.position.y = -0.04;
    wrist.add(palm);

    // Thumb
    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.048, -0.025, 0.015);
    wrist.add(thumb);
    const thumbMesh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.015, 0.036, 6, 10)),
      whiteCeramic,
    );
    thumbMesh.position.y = -0.022;
    thumb.add(thumbMesh);

    // Index finger (independent for pointing)
    const indexFinger = new THREE.Group();
    indexFinger.position.set(-side * 0.025, -0.082, 0.012);
    wrist.add(indexFinger);
    const indexMesh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.014, 0.046, 6, 10)),
      whiteCeramic,
    );
    indexMesh.position.y = -0.028;
    indexFinger.add(indexMesh);

    // Middle / Ring / Pinky group (curls cleanly for fist, point, thumbs-up)
    const otherFingers = new THREE.Group();
    otherFingers.position.set(side * 0.012, -0.082, 0.008);
    wrist.add(otherFingers);
    [-0.014, 0.006, 0.026].forEach((fx, idx) => {
      const fMesh = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.013, 0.044 - idx * 0.005, 6, 10)),
        whiteCeramic,
      );
      fMesh.position.set(side * fx, -0.026, 0);
      otherFingers.add(fMesh);
    });

    return { shoulder, elbow, wrist, thumb, indexFinger, otherFingers };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Legs with Ankle & Sculpted Boots (sole bottom at y = 0 when hips.y = 0.90)
  const buildLeg = (side: -1 | 1): LegRig => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.165, -0.05, 0);
    hips.add(hip);

    const hipJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.086, 18, 14)),
      darkJoint,
    );
    hip.add(hipJoint);

    const thigh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.086, 0.21, 10, 18)),
      whiteCeramic,
    );
    thigh.position.y = -0.175;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.37;
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.076, 18, 14)),
      royalBlue,
    );
    kneeCap.position.z = 0.032;
    knee.add(kneeCap);

    const shin = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.082, 0.21, 10, 18)),
      whiteCeramic,
    );
    shin.position.y = -0.18;
    knee.add(shin);

    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);

    const ankleTrim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.078, 0.084, 0.045, 20)),
      electricBlue,
    );
    ankleTrim.position.y = -0.01;
    ankle.add(ankleTrim);

    const bootUpper = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.128, 22, 16)),
      whiteCeramic,
    );
    bootUpper.scale.set(0.96, 0.56, 1.42);
    bootUpper.position.set(0, -0.052, 0.052);
    ankle.add(bootUpper);

    const sole = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.116, 0.124, 0.036, 22)),
      royalBlue,
    );
    sole.scale.set(0.96, 1, 1.38);
    sole.position.set(0, -0.092, 0.052);
    ankle.add(sole);

    return { hip, knee, ankle };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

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
    contactShadow,
    face,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
