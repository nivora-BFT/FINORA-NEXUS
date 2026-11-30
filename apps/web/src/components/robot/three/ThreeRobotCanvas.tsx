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
  | "thinking"
  | "explain"
  | "celebrate"
  | "hide";

interface ThreeRobotCanvasProps {
  clip: RobotAnimationClip;
  faceMood: RobotFaceMood;
  className?: string;
  onWebGLUnavailable?: () => void;
}

export default function ThreeRobotCanvas({
  clip,
  faceMood,
  className = "",
  onWebGLUnavailable,
}: ThreeRobotCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<RobotAnimationClip>(clip);
  const moodRef = useRef<RobotFaceMood>(faceMood);

  useEffect(() => {
    clipRef.current = clip;
  }, [clip]);

  useEffect(() => {
    moodRef.current = faceMood;
  }, [faceMood]);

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

    const width = container.clientWidth || 220;
    const height = container.clientHeight || 280;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 1.38, 4.15);
    camera.lookAt(0, 1.12, 0);

    // Lighting matching Finora futuristic blue/cyan/white studio
    scene.add(new THREE.AmbientLight(0xd8ecff, 1.35));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(2.5, 4.2, 3.5);
    scene.add(keyLight);

    const cyanRim = new THREE.PointLight(0x00c9f5, 2.4, 8);
    cyanRim.position.set(-2.0, 2.0, 1.4);
    scene.add(cyanRim);

    const blueFill = new THREE.PointLight(0x087bee, 1.5, 8);
    blueFill.position.set(2.0, 0.8, -1.2);
    scene.add(blueFill);

    const rig = buildFinoraRobotRig();
    scene.add(rig.root);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 220;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
      }

      const activeClip = clipRef.current;
      const d = (cur: number, target: number, lambda = 7) =>
        reducedMotion ? target : THREE.MathUtils.damp(cur, target, lambda, dt);

      // Periodic natural eye blink every ~5.5s during calm states
      const blinkWindow = elapsed % 5.5;
      const autoBlink =
        !reducedMotion &&
        (activeClip === "idle" || activeClip === "explain" || activeClip === "appear") &&
        blinkWindow > 5.28;
      try {
        rig.face.draw(autoBlink ? "blink" : moodRef.current, elapsed * 3.5);
      } catch {
        // Ignore transient canvas drawing errors
      }

      // Default neutral targets
      let rootY = 0;
      let rootRotY = Math.sin(elapsed * 0.6) * 0.08;
      let hipsY = 0.92 + Math.sin(elapsed * 2.1) * 0.015;
      let torsoRotX = 0;
      let torsoRotZ = 0;
      let headRotY = Math.sin(elapsed * 0.9) * 0.1;
      let headRotX = Math.sin(elapsed * 1.4) * 0.04;
      let headRotZ = 0;
      let lShZ = 0.16 + Math.sin(elapsed * 2.0) * 0.04;
      let lShX = 0;
      let lElX = -0.22;
      let rShZ = -0.16 - Math.sin(elapsed * 2.0) * 0.04;
      let rShX = 0;
      let rElX = -0.22;
      let lHipX = 0;
      let lKneeX = 0;
      let rHipX = 0;
      let rKneeX = 0;

      if (activeClip === "walk") {
        const stride = Math.sin(elapsed * 5.8);
        hipsY = 0.92 + Math.abs(Math.cos(elapsed * 5.8)) * 0.045;
        torsoRotX = 0.08;
        lHipX = stride * 0.45;
        rHipX = -stride * 0.45;
        lKneeX = Math.max(0, -stride * 0.55);
        rKneeX = Math.max(0, stride * 0.55);
        lShX = -stride * 0.42;
        rShX = stride * 0.42;
        lElX = -0.35;
        rElX = -0.35;
      } else if (activeClip === "wave") {
        rShZ = -2.35;
        rShX = 0.25;
        rElX = -0.75 + Math.sin(elapsed * 8.0) * 0.35;
        headRotZ = -0.08;
      } else if (activeClip === "point") {
        rootRotY = -0.32;
        lShZ = 1.28;
        lShX = 0.45;
        lElX = -0.08;
        headRotY = -0.28;
      } else if (activeClip === "thinking") {
        rShZ = -0.55;
        rShX = 1.05;
        rElX = -1.65;
        headRotZ = 0.14;
        headRotY = 0.12;
        lShZ = 0.22;
      } else if (activeClip === "explain") {
        lShZ = 0.42;
        lShX = 0.38 + Math.sin(elapsed * 4.2) * 0.18;
        lElX = -0.75 + Math.cos(elapsed * 4.2) * 0.15;
        rShZ = -0.42;
        rShX = 0.38 - Math.sin(elapsed * 4.2) * 0.18;
        rElX = -0.75 - Math.cos(elapsed * 4.2) * 0.15;
        headRotX = Math.sin(elapsed * 2.8) * 0.07;
      } else if (activeClip === "celebrate") {
        hipsY = 0.94 + Math.abs(Math.sin(elapsed * 6.5)) * 0.09;
        lShZ = 2.45;
        rShZ = -2.45;
        lElX = -0.35;
        rElX = -0.35;
        headRotX = -0.1;
      } else if (activeClip === "turn") {
        rootRotY = Math.sin(elapsed * 1.8) * 0.75;
      } else if (activeClip === "hide") {
        rootRotY = 1.1;
        torsoRotX = 0.12;
        lShX = 0.65;
        rShX = 0.65;
      } else if (activeClip === "appear") {
        rootY = Math.sin(elapsed * 3.0) * 0.02;
        lShZ = 0.28;
        rShZ = -0.75;
        rElX = -0.55;
      }

      rig.root.position.y = d(rig.root.position.y, rootY);
      rig.root.rotation.y = d(rig.root.rotation.y, rootRotY);
      rig.hips.position.y = d(rig.hips.position.y, hipsY);
      rig.torso.rotation.x = d(rig.torso.rotation.x, torsoRotX);
      rig.torso.rotation.z = d(rig.torso.rotation.z, torsoRotZ);
      rig.head.rotation.y = d(rig.head.rotation.y, headRotY);
      rig.head.rotation.x = d(rig.head.rotation.x, headRotX);
      rig.head.rotation.z = d(rig.head.rotation.z, headRotZ);
      rig.antenna.rotation.z = -0.26 + Math.sin(elapsed * 3.2) * 0.06;

      rig.leftShoulder.rotation.z = d(rig.leftShoulder.rotation.z, lShZ);
      rig.leftShoulder.rotation.x = d(rig.leftShoulder.rotation.x, lShX);
      rig.leftElbow.rotation.x = d(rig.leftElbow.rotation.x, lElX);
      rig.rightShoulder.rotation.z = d(rig.rightShoulder.rotation.z, rShZ);
      rig.rightShoulder.rotation.x = d(rig.rightShoulder.rotation.x, rShX);
      rig.rightElbow.rotation.x = d(rig.rightElbow.rotation.x, rElX);

      rig.leftHip.rotation.x = d(rig.leftHip.rotation.x, lHipX);
      rig.leftKnee.rotation.x = d(rig.leftKnee.rotation.x, lKneeX);
      rig.rightHip.rotation.x = d(rig.rightHip.rotation.x, rHipX);
      rig.rightKnee.rotation.x = d(rig.rightKnee.rotation.x, rKneeX);

      rig.holoPad.rotation.y = elapsed * 0.7;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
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
