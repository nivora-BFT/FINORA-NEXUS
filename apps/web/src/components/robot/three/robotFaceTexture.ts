import * as THREE from "three";

export type RobotFaceMood =
  | "happy"
  | "excited"
  | "thinking"
  | "surprised"
  | "winking"
  | "listening"
  | "speaking"
  | "confused"
  | "sad"
  | "angry"
  | "sleepy"
  | "heart-eyes"
  | "star-eyes"
  | "celebrating"
  | "concerned"
  | "blink";

export function createRobotFaceTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let lastKey = "";

  function draw(
    mood: RobotFaceMood,
    speakPhase = 0,
    lookX = 0,
    lookY = 0,
  ) {
    const mouthStep =
      mood === "speaking" ? Math.abs(Math.round(speakPhase * 4)) % 4 : 0;
    const gx = Math.round(THREE.MathUtils.clamp(lookX, -1, 1) * 6);
    const gy = Math.round(THREE.MathUtils.clamp(lookY, -1, 1) * 4);
    const key = `${mood}:${mouthStep}:${gx}:${gy}`;
    if (key === lastKey) return;
    lastKey = key;

    // Deep navy curved visor background
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, "#020A1E");
    grad.addColorStop(0.55, "#051438");
    grad.addColorStop(1, "#071B49");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);

    // Subtle visor glass highlight
    ctx.fillStyle = "rgba(141, 238, 255, 0.08)";
    ctx.beginPath();
    ctx.ellipse(128, 24, 114, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#00E5FF";
    ctx.fillStyle = "#00E5FF";
    ctx.shadowColor = "#00C9F5";
    ctx.shadowBlur = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const lx = 84 + gx;
    const rx = 172 + gx;
    const ey = 68 + gy;

    const drawHappyArc = (cx: number, cy: number, r = 22) => {
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    };

    const drawSadArc = (cx: number, cy: number, r = 20) => {
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, r, Math.PI * 0.15, Math.PI * 0.85);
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

    const drawCircleEye = (cx: number, cy: number, r = 18, pupilR = 5) => {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + gx * 0.35, cy + gy * 0.35, pupilR, 0, Math.PI * 2);
      ctx.fill();
    };

    if (mood === "blink") {
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(lx - 20, ey + 4);
      ctx.lineTo(lx + 20, ey + 4);
      ctx.moveTo(rx - 20, ey + 4);
      ctx.lineTo(rx + 20, ey + 4);
      ctx.stroke();
    } else if (mood === "excited" || mood === "celebrating") {
      drawChevronEye(lx, ey, 1);
      drawChevronEye(rx, ey, -1);
      if (mood === "celebrating") {
        ctx.fillStyle = "#FFD86B";
        ctx.shadowColor = "#F5B928";
        ctx.beginPath();
        ctx.arc(40, 44, 4, 0, Math.PI * 2);
        ctx.arc(216, 44, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#00E5FF";
        ctx.shadowColor = "#00C9F5";
      }
    } else if (mood === "surprised") {
      drawCircleEye(lx, ey, 19, 6);
      drawCircleEye(rx, ey, 19, 6);
    } else if (mood === "listening") {
      // Attentive alert eyes matching the Finora design board
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(lx, ey - 16);
      ctx.lineTo(lx, ey + 10);
      ctx.moveTo(rx, ey - 16);
      ctx.lineTo(rx, ey + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx, ey + 20, 4, 0, Math.PI * 2);
      ctx.arc(rx, ey + 20, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === "winking") {
      drawHappyArc(lx, ey, 22);
      drawChevronEye(rx, ey, -1);
    } else if (mood === "thinking") {
      // Oval thinking eyes looking upward/sideways as in reference sheet
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(lx, ey, 14, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rx, ey, 14, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx + 3, ey - 4, 5, 0, Math.PI * 2);
      ctx.arc(rx + 3, ey - 4, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === "confused") {
      drawCircleEye(lx, ey + 2, 13, 4);
      drawSadArc(rx, ey + 2, 16);
      ctx.font = "bold 24px sans-serif";
      ctx.fillText("?", 206, 44);
    } else if (mood === "sad" || mood === "concerned") {
      drawSadArc(lx, ey + 4, 18);
      drawSadArc(rx, ey + 4, 18);
    } else if (mood === "angry") {
      // Angled furrowed cyan eyes + glowing brow slash as in reference sheet
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(lx - 18, ey - 14);
      ctx.lineTo(lx + 18, ey - 2);
      ctx.moveTo(rx + 18, ey - 14);
      ctx.lineTo(rx - 18, ey - 2);
      ctx.stroke();
      drawCircleEye(lx, ey + 6, 12, 4);
      drawCircleEye(rx, ey + 6, 12, 4);
    } else {
      // Happy & speaking
      drawHappyArc(lx, ey, 22);
      drawHappyArc(rx, ey, 22);
    }

    // Mouth
    ctx.lineWidth = 6;
    const mx = 128 + Math.round(gx * 0.4);
    const my = 112 + Math.round(gy * 0.3);
    if (mood === "speaking") {
      const openH = Math.max(3, 3 + (mouthStep % 3) * 4);
      ctx.beginPath();
      ctx.ellipse(mx, my + 2, 15, openH, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (mood === "thinking") {
      ctx.beginPath();
      ctx.moveTo(mx - 10, my + 4);
      ctx.lineTo(mx + 12, my + 1);
      ctx.stroke();
    } else if (mood === "confused") {
      ctx.beginPath();
      ctx.moveTo(mx - 14, my + 4);
      ctx.quadraticCurveTo(mx, my - 2, mx + 14, my + 5);
      ctx.stroke();
    } else if (mood === "sad" || mood === "angry" || mood === "concerned") {
      ctx.beginPath();
      ctx.arc(mx, my + 14, 14, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    } else if (mood === "surprised") {
      ctx.beginPath();
      ctx.arc(mx, my + 4, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (mood === "excited" || mood === "celebrating") {
      ctx.beginPath();
      ctx.arc(mx, my - 2, 18, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(mx, my - 4, 16, Math.PI * 0.2, Math.PI * 0.8);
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

  ctx.fillStyle = "#030D26";
  ctx.fillRect(0, 0, 192, 144);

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

export function createContactShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, "rgba(2, 8, 24, 0.72)");
  grad.addColorStop(0.55, "rgba(2, 8, 24, 0.32)");
  grad.addColorStop(1, "rgba(2, 8, 24, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
