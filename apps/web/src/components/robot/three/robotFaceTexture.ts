import * as THREE from "three";

export type RobotFaceMood =
  | "happy"
  | "excited"
  | "thinking"
  | "surprised"
  | "winking"
  | "speaking"
  | "listening"
  | "blink";

export function createRobotFaceTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastKey = "";

  function draw(mood: RobotFaceMood, speakPhase = 0) {
    const mouthStep = mood === "speaking" ? Math.round(speakPhase * 4) : 0;
    const key = `${mood}:${mouthStep}`;
    if (key === lastKey) return;
    lastKey = key;

    // Deep navy visor background
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, "#030D26");
    grad.addColorStop(1, "#071B49");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);

    // Subtle visor sheen
    ctx.fillStyle = "rgba(0, 201, 245, 0.06)";
    ctx.beginPath();
    ctx.ellipse(128, 28, 108, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#00E5FF";
    ctx.fillStyle = "#00E5FF";
    ctx.shadowColor = "#00C9F5";
    ctx.shadowBlur = 12;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawHappyArc = (cx: number, cy: number, r = 22) => {
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    };

    const drawChevronEye = (cx: number, cy: number, dir: 1 | -1) => {
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx - dir * 16, cy - 12);
      ctx.lineTo(cx + dir * 14, cy);
      ctx.lineTo(cx - dir * 16, cy + 12);
      ctx.stroke();
    };

    const drawCircleEye = (cx: number, cy: number, r = 18) => {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    };

    // Eyes
    if (mood === "blink") {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, 72);
      ctx.lineTo(104, 72);
      ctx.moveTo(152, 72);
      ctx.lineTo(192, 72);
      ctx.stroke();
    } else if (mood === "excited") {
      drawChevronEye(84, 68, 1);
      drawChevronEye(172, 68, -1);
    } else if (mood === "surprised") {
      drawCircleEye(84, 68, 19);
      drawCircleEye(172, 68, 19);
    } else if (mood === "listening") {
      drawCircleEye(84, 68, 16);
      drawCircleEye(172, 68, 16);
    } else if (mood === "winking") {
      drawHappyArc(84, 68, 22);
      drawChevronEye(172, 68, -1);
    } else if (mood === "thinking") {
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(84, 70, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(150, 68);
      ctx.lineTo(192, 64);
      ctx.stroke();
    } else {
      drawHappyArc(84, 68, 22);
      drawHappyArc(172, 68, 22);
    }

    // Mouth
    ctx.lineWidth = 6;
    if (mood === "speaking") {
      const openH = Math.max(3, 4 + (Math.abs(mouthStep) % 3) * 4);
      ctx.beginPath();
      ctx.ellipse(128, 114, 16, openH, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (mood === "thinking") {
      ctx.beginPath();
      ctx.moveTo(116, 116);
      ctx.lineTo(142, 112);
      ctx.stroke();
    } else if (mood === "surprised") {
      ctx.beginPath();
      ctx.arc(128, 116, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(128, 108, 16, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }

    texture.needsUpdate = true;
  }

  draw("happy");
  return { texture, draw };
}

export function createChestChartTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 144;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#04102E";
  ctx.fillRect(0, 0, 192, 144);

  // Glowing growth bars
  ctx.shadowColor = "#00C9F5";
  ctx.shadowBlur = 10;
  const bars = [26, 42, 36, 58, 76];
  bars.forEach((h, i) => {
    const grad = ctx.createLinearGradient(0, 116 - h, 0, 116);
    grad.addColorStop(0, "#8DEEFF");
    grad.addColorStop(1, "#087BEE");
    ctx.fillStyle = grad;
    ctx.fillRect(28 + i * 28, 116 - h, 18, h);
  });

  // Upward trend arrow
  ctx.strokeStyle = "#00E5FF";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(26, 86);
  ctx.lineTo(74, 62);
  ctx.lineTo(106, 70);
  ctx.lineTo(156, 30);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(138, 28);
  ctx.lineTo(158, 28);
  ctx.lineTo(154, 48);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
