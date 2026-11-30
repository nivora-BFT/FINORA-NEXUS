import * as THREE from "three";
import {
  createChestChartTexture,
  createRobotFaceTexture,
} from "./robotFaceTexture";

export interface FinoraRobotRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  antenna: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  holoPad: THREE.Group;
  face: ReturnType<typeof createRobotFaceTexture>;
  dispose: () => void;
}

export function buildFinoraRobotRig(): FinoraRobotRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Official Finora Mascot Materials
  const whiteCeramic = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6f9ff,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const royalBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x0757c8,
      roughness: 0.28,
      metalness: 0.45,
    }),
  );
  const electricBlue = track(
    new THREE.MeshStandardMaterial({
      color: 0x087bee,
      roughness: 0.24,
      metalness: 0.48,
    }),
  );
  const darkJoint = track(
    new THREE.MeshStandardMaterial({
      color: 0x09193c,
      roughness: 0.42,
      metalness: 0.55,
    }),
  );
  const cyanGlow = track(
    new THREE.MeshStandardMaterial({
      color: 0x00c9f5,
      emissive: 0x00c9f5,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );

  const face = createRobotFaceTexture();
  track(face.texture);
  const faceMat = track(
    new THREE.MeshBasicMaterial({ map: face.texture }),
  );

  const chestTexture = createChestChartTexture();
  track(chestTexture);
  const chestMat = track(
    new THREE.MeshBasicMaterial({ map: chestTexture }),
  );

  const root = new THREE.Group();

  // Holographic cyan pad at feet
  const holoPad = new THREE.Group();
  const outerRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.62, 0.72, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x00c9f5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      }),
    ),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.02;
  holoPad.add(outerRing);

  const innerDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.56, 48)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x087bee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22,
      }),
    ),
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = 0.015;
  holoPad.add(innerDisc);
  root.add(holoPad);

  // Hips (center of mass ~ y=0.92)
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const pelvis = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.22, 24, 18)),
    whiteCeramic,
  );
  pelvis.scale.set(1.15, 0.75, 0.9);
  hips.add(pelvis);

  const waistRing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16, 0.18, 0.1, 24)),
    darkJoint,
  );
  waistRing.position.y = 0.12;
  hips.add(waistRing);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.16;
  hips.add(torso);

  const chestBody = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.32, 28, 22)),
    whiteCeramic,
  );
  chestBody.scale.set(1.06, 1.04, 0.86);
  chestBody.position.y = 0.28;
  torso.add(chestBody);

  // Chest financial growth display
  const chestFrame = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.36, 0.27, 0.06)),
    darkJoint,
  );
  chestFrame.position.set(0, 0.29, 0.25);
  torso.add(chestFrame);

  const chestScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.31, 0.22)),
    chestMat,
  );
  chestScreen.position.set(0, 0.29, 0.282);
  torso.add(chestScreen);

  // Neck + Head
  const neck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.09, 0.11, 0.1, 20)),
    darkJoint,
  );
  neck.position.y = 0.62;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.92;
  torso.add(head);

  const headShell = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.42, 32, 24)),
    whiteCeramic,
  );
  headShell.scale.set(1.12, 0.92, 0.95);
  head.add(headShell);

  // Visor bezel + digital face screen
  const visorBezel = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.37, 28, 22)),
    darkJoint,
  );
  visorBezel.scale.set(1.04, 0.78, 0.52);
  visorBezel.position.set(0, 0.0, 0.24);
  head.add(visorBezel);

  const facePlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.56, 0.35)),
    faceMat,
  );
  facePlane.position.set(0, 0.0, 0.435);
  head.add(facePlane);

  // Blue Side Headphones
  const makeEarCup = (side: -1 | 1) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.47, 0.0, 0);
    const outer = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 24)),
      royalBlue,
    );
    outer.rotation.z = Math.PI / 2;
    ear.add(outer);

    const glowRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.11, 0.018, 12, 28)),
      cyanGlow,
    );
    glowRing.rotation.y = Math.PI / 2;
    glowRing.position.x = side * 0.048;
    ear.add(glowRing);
    return ear;
  };
  head.add(makeEarCup(-1));
  head.add(makeEarCup(1));

  // Antenna
  const antenna = new THREE.Group();
  antenna.position.set(0.24, 0.34, 0);
  antenna.rotation.z = -0.26;
  head.add(antenna);

  const stalk = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.02, 0.18, 12)),
    electricBlue,
  );
  stalk.position.y = 0.09;
  antenna.add(stalk);

  const tip = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.048, 16, 16)),
    cyanGlow,
  );
  tip.position.y = 0.2;
  antenna.add(tip);

  // Arms builder
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.38, 0.45, 0);
    torso.add(shoulder);

    const shoulderJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.09, 18, 16)),
      royalBlue,
    );
    shoulder.add(shoulderJoint);

    const upperArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.072, 0.18, 8, 16)),
      whiteCeramic,
    );
    upperArm.position.y = -0.15;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.068, 16, 14)),
      darkJoint,
    );
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.068, 0.17, 8, 16)),
      whiteCeramic,
    );
    forearm.position.y = -0.14;
    elbow.add(forearm);

    const wristBand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 16)),
      electricBlue,
    );
    wristBand.position.y = -0.26;
    elbow.add(wristBand);

    const hand = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.078, 16, 14)),
      whiteCeramic,
    );
    hand.scale.set(0.95, 1.1, 0.85);
    hand.position.y = -0.33;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs builder
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.16, -0.05, 0);
    hips.add(hip);

    const hipJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.085, 16, 14)),
      darkJoint,
    );
    hip.add(hipJoint);

    const thigh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.085, 0.22, 8, 16)),
      whiteCeramic,
    );
    thigh.position.y = -0.18;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.38;
    hip.add(knee);

    const kneeCap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.075, 16, 14)),
      royalBlue,
    );
    kneeCap.position.z = 0.03;
    knee.add(kneeCap);

    const shin = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.082, 0.22, 8, 16)),
      whiteCeramic,
    );
    shin.position.y = -0.19;
    knee.add(shin);

    const boot = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.125, 20, 16)),
      whiteCeramic,
    );
    boot.scale.set(0.95, 0.58, 1.38);
    boot.position.set(0, -0.39, 0.05);
    knee.add(boot);

    const sole = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.12, 0.04, 20)),
      royalBlue,
    );
    sole.scale.set(0.95, 1, 1.32);
    sole.position.set(0, -0.45, 0.05);
    knee.add(sole);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    hips,
    torso,
    head,
    antenna,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    holoPad,
    face,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
