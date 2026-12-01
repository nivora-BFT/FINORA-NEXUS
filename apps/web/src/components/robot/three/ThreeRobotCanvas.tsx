import { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildFinoraRobotRig } from "./buildFinoraRobotRig";
import type { RobotFaceMood } from "./robotFaceTexture";

export type RobotAnimationClip =
  | "appear"
  | "idle"
  | "walk"
  | "turn"
  | "wave"
  | "point"
  | "presenting"
  | "victory"
  | "thumbsUp"
  | "nod"
  | "thinking"
  | "explain"
  | "celebrate"
  | "hide";

export type TurntableMode = "off" | "auto" | 0 | 45 | 90 | 180;

interface ThreeRobotCanvasProps {
  clip: RobotAnimationClip;
  faceMood: RobotFaceMood;
  hologramMode?: boolean;
  turntable?: TurntableMode;
  className?: string;
  onWebGLUnavailable?: () => void;
}

export default function ThreeRobotCanvas({
  clip,
  faceMood,
  hologramMode = false,
  turntable = "off",
  className = "",
  onWebGLUnavailable,
}: ThreeRobotCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<RobotAnimationClip>(clip);
  const moodRef = useRef<RobotFaceMood>(faceMood);
  const hologramRef = useRef<boolean>(hologramMode);
  const turntableRef = useRef<TurntableMode>(turntable);
  const rigRef = useRef<ReturnType<typeof buildFinoraRobotRig> | null>(null);
  const clipStartRef = useRef<number>(0);
  const hoverRef = useRef<boolean>(false);

  useEffect(() => {
    if (clipRef.current !== clip) {
      clipRef.current = clip;
      clipStartRef.current = performance.now();
    }
  }, [clip]);

  useEffect(() => {
    moodRef.current = faceMood;
  }, [faceMood]);

  useEffect(() => {
    hologramRef.current = hologramMode;
    rigRef.current?.setHologramMode(hologramMode);
  }, [hologramMode]);

  useEffect(() => {
    turntableRef.current = turntable;
  }, [turntable]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      onWebGLUnavailable?.();
      return;
    }

    const getSize = () => ({
      w: container.clientWidth || 240,
      h: container.clientHeight || 320,
    });

    const initialSize = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialSize.w, initialSize.h);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      32,
      initialSize.w / initialSize.h,
      0.1,
      30,
    );
    camera.position.set(0, 1.38, 4.15);
    camera.lookAt(0, 1.12, 0);

    // Studio 3-point + hemisphere + cyan rim lighting for realistic ceramic reflections
    scene.add(new THREE.HemisphereLight(0x8deeff, 0x06112f, 0.85));
    scene.add(new THREE.AmbientLight(0xdceeff, 0.95));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    keyLight.position.set(2.4, 4.4, 3.6);
    scene.add(keyLight);

    const cyanRim = new THREE.PointLight(0x00c9f5, 2.6, 8);
    cyanRim.position.set(-2.1, 2.1, 1.5);
    scene.add(cyanRim);

    const blueFill = new THREE.PointLight(0x087bee, 1.6, 8);
    blueFill.position.set(2.1, 0.9, -1.2);
    scene.add(blueFill);

    const rig = buildFinoraRobotRig();
    rig.setHologramMode(hologramRef.current);
    rigRef.current = rig;
    scene.add(rig.root);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const handleResize = () => {
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    ro?.observe(container);
    window.addEventListener("resize", handleResize);

    const onEnter = () => {
      hoverRef.current = true;
    };
    const onLeave = () => {
      hoverRef.current = false;
    };
    container.addEventListener("pointerenter", onEnter);
    container.addEventListener("pointerleave", onLeave);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextBlinkAt = 3.8;
    let blinkUntil = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
      }

      const activeClip = clipRef.current;
      const clipAge = Math.max(0, (now - clipStartRef.current) / 1000);
      const d = (cur: number, target: number, lambda = 8) =>
        reducedMotion ? target : THREE.MathUtils.damp(cur, target, lambda, dt);

      // Variable natural blinking
      if (!reducedMotion && elapsed >= nextBlinkAt) {
        blinkUntil = elapsed + 0.16;
        // Occasional double blink
        const interval = Math.sin(elapsed * 13.7) > 0.65 ? 0.36 : 3.4 + ((elapsed * 1.7) % 3.2);
        nextBlinkAt = elapsed + interval;
      }
      const isBlinking = !reducedMotion && elapsed < blinkUntil;

      // Default idle targets (with natural pauses & weight shift)
      const breath = Math.sin(elapsed * 1.9);
      const weightShift = Math.sin(elapsed * 0.72) * 0.035;
      const glance = hoverRef.current
        ? 0
        : Math.sin(elapsed * 0.55) * Math.max(0, Math.cos(elapsed * 0.27));

      let rootY = 0;
      let rootZ = 0;
      let rootRotY = glance * 0.14;
      let hipsX = weightShift;
      let hipsY = 0.9 + breath * 0.012;
      let hipsRotZ = -weightShift * 0.45;
      let torsoRotX = breath * 0.025;
      let torsoRotY = 0;
      let torsoRotZ = 0;
      let headRotX = breath * 0.02 + (hoverRef.current ? -0.05 : 0);
      let headRotY = glance * 0.2;
      let headRotZ = hoverRef.current ? 0.06 : Math.sin(elapsed * 0.42) * 0.04;
      let lookX = glance * 0.65;
      let lookY = 0;

      // Arms
      let lShZ = 0.17 + breath * 0.025;
      let lShX = 0.04;
      let lElX = -0.24;
      let lWrZ = 0;
      let lIndexCurl = 0.25;
      let lOtherCurl = 0.35;
      let lThumbCurl = 0.15;

      let rShZ = -0.17 - breath * 0.025;
      let rShX = 0.04;
      let rElX = -0.24;
      let rWrZ = 0;
      let rIndexCurl = 0.25;
      let rOtherCurl = 0.35;
      let rThumbCurl = 0.15;

      // Legs (grounded when standing)
      let lHipX = 0;
      let lKneeX = Math.max(0, weightShift * 1.4);
      let lAnkleX = -lKneeX * 0.5;
      let rHipX = 0;
      let rKneeX = Math.max(0, -weightShift * 1.4);
      let rAnkleX = -rKneeX * 0.5;

      if (activeClip === "walk") {
        // Coordinated 4-phase gait with heel-to-toe ankle articulation & grounded stance
        const phase = elapsed * 5.2;
        const s = Math.sin(phase);
        const c = Math.cos(phase);
        hipsX = c * 0.025;
        hipsRotZ = c * 0.04;
        hipsY = 0.885 + Math.abs(c) * 0.032;
        torsoRotX = 0.07;
        torsoRotY = -s * 0.09;
        headRotY = s * 0.05;
        headRotX = -0.04;

        lHipX = s * 0.44;
        rHipX = -s * 0.44;
        lKneeX = Math.max(0.05, -s * 0.52 + (c > 0 ? 0.18 : 0));
        rKneeX = Math.max(0.05, s * 0.52 + (c < 0 ? 0.18 : 0));
        lAnkleX = -lHipX * 0.35 + c * 0.22;
        rAnkleX = -rHipX * 0.35 - c * 0.22;

        lShX = -s * 0.42;
        rShX = s * 0.42;
        lElX = -0.38 - Math.max(0, -s) * 0.2;
        rElX = -0.38 - Math.max(0, s) * 0.2;
      } else if (activeClip === "turn") {
        // Sequential turn: head first, then torso, then hips/feet
        const t = Math.min(1, clipAge / 0.8);
        const headLead = Math.sin(elapsed * 1.8) * 0.55;
        headRotY = headLead;
        torsoRotY = headLead * Math.min(1, t * 1.2) * 0.6;
        rootRotY = headLead * Math.max(0, t - 0.15) * 0.85;
        lHipX = Math.sin(elapsed * 3.6) * 0.12;
        rHipX = -lHipX;
      } else if (activeClip === "wave") {
        rShZ = -2.32;
        rShX = 0.28;
        rElX = -0.78 + Math.sin(elapsed * 7.2) * 0.34;
        rWrZ = Math.sin(elapsed * 7.2) * 0.22;
        rIndexCurl = 0.05;
        rOtherCurl = 0.05;
        headRotZ = -0.09;
        headRotY = 0.06;
      } else if (activeClip === "point") {
        // Turn toward dashboard charts on left & point with extended index finger
        rootRotY = -0.36;
        torsoRotY = -0.14;
        headRotY = -0.26;
        lookX = -0.75;
        lShZ = 1.28;
        lShX = 0.46;
        lElX = -0.06;
        lIndexCurl = 0.0;
        lOtherCurl = 1.35;
        lThumbCurl = 0.85;
      } else if (activeClip === "thumbsUp") {
        rShZ = -0.45;
        rShX = 0.95;
        rElX = -1.15;
        rWrZ = -0.4;
        rIndexCurl = 1.35;
        rOtherCurl = 1.35;
        rThumbCurl = -0.35;
        headRotX = Math.sin(elapsed * 5.0) * 0.08;
      } else if (activeClip === "nod") {
        headRotX = Math.sin(elapsed * 7.5) * 0.18;
        torsoRotX = Math.sin(elapsed * 7.5) * 0.04;
      } else if (activeClip === "thinking") {
        rShZ = -0.52;
        rShX = 1.08;
        rElX = -1.68;
        rIndexCurl = 0.6;
        rOtherCurl = 1.1;
        headRotZ = 0.14;
        headRotY = 0.14;
        lookX = 0.45;
        lookY = -0.35;
      } else if (activeClip === "explain") {
        lShZ = 0.44;
        lShX = 0.4 + Math.sin(elapsed * 3.8) * 0.18;
        lElX = -0.78 + Math.cos(elapsed * 3.8) * 0.15;
        lIndexCurl = 0.12;
        lOtherCurl = 0.15;
        rShZ = -0.44;
        rShX = 0.4 - Math.sin(elapsed * 3.8) * 0.18;
        rElX = -0.78 - Math.cos(elapsed * 3.8) * 0.15;
        rIndexCurl = 0.12;
        rOtherCurl = 0.15;
        headRotX = Math.sin(elapsed * 2.6) * 0.07;
        headRotY = Math.sin(elapsed * 1.3) * 0.1;
      } else if (activeClip === "presenting") {
        // Welcoming open-arms pose from Actions & Poses row
        lShZ = 1.15;
        lShX = 0.35;
        lElX = -0.35;
        lIndexCurl = 0.08;
        lOtherCurl = 0.08;
        rShZ = -1.15;
        rShX = 0.35;
        rElX = -0.35;
        rIndexCurl = 0.08;
        rOtherCurl = 0.08;
        torsoRotX = -0.04;
        headRotY = Math.sin(elapsed * 1.4) * 0.12;
      } else if (activeClip === "victory") {
        // V-pose with arms raised wide & proud stance
        lShZ = 2.35;
        rShZ = -2.35;
        lElX = -0.25;
        rElX = -0.25;
        lIndexCurl = 0.05;
        rIndexCurl = 0.05;
        headRotX = -0.1;
      } else if (activeClip === "celebrate") {
        const bounce = Math.abs(Math.sin(elapsed * 5.8));
        hipsY = 0.87 + bounce * 0.08;
        lKneeX = (1 - bounce) * 0.24;
        rKneeX = (1 - bounce) * 0.24;
        lAnkleX = -lKneeX * 0.5;
        rAnkleX = -rKneeX * 0.5;
        lShZ = 2.42;
        rShZ = -2.42;
        lElX = -0.32;
        rElX = -0.32;
        headRotX = -0.09;
      } else if (activeClip === "appear") {
        // Step forward from panel edge & wave
        const t = Math.min(1, clipAge / 0.65);
        rootZ = (1 - t) * -0.45;
        rootRotY = (1 - t) * 0.75;
        rShZ = -1.95;
        rShX = 0.22;
        rElX = -0.72 + Math.sin(elapsed * 6.5) * 0.25;
      } else if (activeClip === "hide") {
        // Turn toward edge, step back, reach to grab panel
        rootRotY = 1.05;
        rootZ = -0.25;
        torsoRotX = 0.12;
        lShX = 0.72;
        rShX = 0.72;
        lHipX = Math.sin(elapsed * 5) * 0.25;
        rHipX = -lHipX;
      }

      // Draw expressive face with gaze & variable blinking
      try {
        rig.face.draw(
          isBlinking ? "blink" : moodRef.current,
          elapsed * 3.5,
          lookX,
          lookY,
        );
      } catch {
        // Ignore transient canvas errors
      }

      // Apply smooth damped joint transforms & independent 360° turntable
      const tt = turntableRef.current;
      if (tt === "auto") {
        rootRotY = elapsed * 0.9;
      } else if (typeof tt === "number") {
        rootRotY = THREE.MathUtils.degToRad(tt);
      }

      // Hologram scanning ring & floating particles animation
      if (hologramRef.current && !reducedMotion) {
        rig.holoScanRing.position.y = 0.2 + ((elapsed * 0.65) % 1.9);
        rig.holoParticles.rotation.y = elapsed * 0.45;
      }
      rig.root.position.y = d(rig.root.position.y, rootY);
      rig.root.position.z = d(rig.root.position.z, rootZ, 6);
      rig.root.rotation.y = d(rig.root.rotation.y, rootRotY, 6);

      rig.hips.position.x = d(rig.hips.position.x, hipsX, 6);
      rig.hips.position.y = d(rig.hips.position.y, hipsY, 9);
      rig.hips.rotation.z = d(rig.hips.rotation.z, hipsRotZ, 6);

      rig.torso.rotation.x = d(rig.torso.rotation.x, torsoRotX);
      rig.torso.rotation.y = d(rig.torso.rotation.y, torsoRotY);
      rig.torso.rotation.z = d(rig.torso.rotation.z, torsoRotZ);

      rig.head.rotation.x = d(rig.head.rotation.x, headRotX, 9);
      rig.head.rotation.y = d(rig.head.rotation.y, headRotY, 9);
      rig.head.rotation.z = d(rig.head.rotation.z, headRotZ, 9);
      rig.antenna.rotation.z = -0.26 + Math.sin(elapsed * 3.1) * 0.06;

      // Left arm + fingers
      rig.leftArm.shoulder.rotation.z = d(rig.leftArm.shoulder.rotation.z, lShZ);
      rig.leftArm.shoulder.rotation.x = d(rig.leftArm.shoulder.rotation.x, lShX);
      rig.leftArm.elbow.rotation.x = d(rig.leftArm.elbow.rotation.x, lElX);
      rig.leftArm.wrist.rotation.z = d(rig.leftArm.wrist.rotation.z, lWrZ, 10);
      rig.leftArm.indexFinger.rotation.x = d(rig.leftArm.indexFinger.rotation.x, lIndexCurl, 12);
      rig.leftArm.otherFingers.rotation.x = d(rig.leftArm.otherFingers.rotation.x, lOtherCurl, 12);
      rig.leftArm.thumb.rotation.z = d(rig.leftArm.thumb.rotation.z, lThumbCurl, 12);

      // Right arm + fingers
      rig.rightArm.shoulder.rotation.z = d(rig.rightArm.shoulder.rotation.z, rShZ);
      rig.rightArm.shoulder.rotation.x = d(rig.rightArm.shoulder.rotation.x, rShX);
      rig.rightArm.elbow.rotation.x = d(rig.rightArm.elbow.rotation.x, rElX);
      rig.rightArm.wrist.rotation.z = d(rig.rightArm.wrist.rotation.z, rWrZ, 10);
      rig.rightArm.indexFinger.rotation.x = d(rig.rightArm.indexFinger.rotation.x, rIndexCurl, 12);
      rig.rightArm.otherFingers.rotation.x = d(rig.rightArm.otherFingers.rotation.x, rOtherCurl, 12);
      rig.rightArm.thumb.rotation.z = d(rig.rightArm.thumb.rotation.z, rThumbCurl, 12);

      // Legs + ankles
      rig.leftLeg.hip.rotation.x = d(rig.leftLeg.hip.rotation.x, lHipX, 9);
      rig.leftLeg.knee.rotation.x = d(rig.leftLeg.knee.rotation.x, lKneeX, 9);
      rig.leftLeg.ankle.rotation.x = d(rig.leftLeg.ankle.rotation.x, lAnkleX, 9);

      rig.rightLeg.hip.rotation.x = d(rig.rightLeg.hip.rotation.x, rHipX, 9);
      rig.rightLeg.knee.rotation.x = d(rig.rightLeg.knee.rotation.x, rKneeX, 9);
      rig.rightLeg.ankle.rotation.x = d(rig.rightLeg.ankle.rotation.x, rAnkleX, 9);

      // Subtle holographic ring rotation & contact shadow scaling
      rig.holoPad.rotation.y = elapsed * 0.55;
      const shadowScale = 1 - Math.max(0, hipsY - 0.9) * 1.4;
      rig.contactShadow.scale.set(shadowScale, shadowScale, 1);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("pointerenter", onEnter);
      container.removeEventListener("pointerleave", onLeave);
      rigRef.current = null;
      rig.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onWebGLUnavailable]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full ${className}`}
      aria-label="Finora 3D AI Robot Companion"
    />
  );
}
