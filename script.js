

import {
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const video = document.getElementById("camera");
const canvas = document.getElementById("effects");
const ctx = canvas.getContext("2d");

const statusText = document.getElementById("status");
const startButton = document.getElementById("startCamera");
const music = document.getElementById("music");

let handLandmarker;
let imageSegmenter;
let cameraStarted = false;
let lastVideoTime = -1;

let currentEffect = "none";
let hearts = [];
let rain = [];
let discoParticles = [];

const backgroundCanvas = document.createElement("canvas");
const backgroundCtx = backgroundCanvas.getContext("2d");

const personCanvas = document.createElement("canvas");
const personCtx = personCanvas.getContext("2d");

const maskCanvas = document.createElement("canvas");
const maskCtx = maskCanvas.getContext("2d");

// ===============================
// PENGATURAN UKURAN
// ===============================

function resizeCanvas() {
  const w = video.videoWidth || 640;
  const h = video.videoHeight || 480;

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;

    backgroundCanvas.width = w;
    backgroundCanvas.height = h;

    personCanvas.width = w;
    personCanvas.height = h;
  }
}

// ===============================
// DETEKSI GESTUR
// ===============================

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function fingerUp(hand, tip, pip) {
  return hand[tip].y < hand[pip].y;
}

function fingerCurled(hand, tip, pip) {
  const wrist = hand[0];

  return (
    distance(hand[tip], wrist) <
    distance(hand[pip], wrist) * 1.05
  );
}

// Dua tangan dengan jempol mengarah ke bawah
function isThumbDown(hand) {
  const thumbPointsDown =
    hand[4].y > hand[3].y + 0.025;

  const curledFingers = [
    fingerCurled(hand, 8, 6),
    fingerCurled(hand, 12, 10),
    fingerCurled(hand, 16, 14),
    fingerCurled(hand, 20, 18)
  ].filter(Boolean).length;

  return thumbPointsDown && curledFingers >= 3;
}

// Bentuk hati menggunakan kedua tangan
function isHandHeart(hands) {
  if (hands.length !== 2) return false;

  const a = hands[0];
  const b = hands[1];

  const indexDistance = distance(a[8], b[8]);
  const thumbDistance = distance(a[4], b[4]);

  const centerIndex = {
    x: (a[8].x + b[8].x) / 2,
    y: (a[8].y + b[8].y) / 2
  };

  const centerThumb = {
    x: (a[4].x + b[4].x) / 2,
    y: (a[4].y + b[4].y) / 2
  };

  const heartHeight = distance(centerIndex, centerThumb);

  return (
    indexDistance < 0.17 &&
    thumbDistance < 0.17 &&
    heartHeight > 0.045 &&
    heartHeight < 0.30
  );
}

// Finger heart satu tangan
function isFingerHeart(hand) {
  return distance(hand[4], hand[8]) < 0.045;
}

// Gestur disko: telunjuk dan kelingking terbuka
function isDiscoGesture(hand) {
  return (
    fingerUp(hand, 8, 6) &&
    fingerUp(hand, 20, 18) &&
    fingerCurled(hand, 12, 10) &&
    fingerCurled(hand, 16, 14)
  );
}

function startEffect(name) {
  if (currentEffect === name) return;

  currentEffect = name;

  if (name === "rain") {
    rain = [];
    hearts = [];
  }

  if (name === "heart" || name === "floating-hearts") {
    hearts = [];
    rain = [];
  }

  if (name === "disco") {
    rain = [];
    hearts = [];
    discoParticles = [];
  }
}

// ===============================
// MEMUAT MEDIAPIPE
// ===============================

async function setupDetector() {
  statusText.textContent = "Memuat efek...";

  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );

  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numHands: 2
  });

  try {
    imageSegmenter = await ImageSegmenter.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      outputCategoryMask: true
    });
  } catch (error) {
    console.warn("Segmentasi gagal dimuat:", error);
  }

  statusText.textContent = "Efek siap!";
}

async function startCamera() {
  try {
    if (cameraStarted) return;

    await setupDetector();

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: 1280,
        height: 720
      },
      audio: false
    });

    video.srcObject = stream;
    await video.play();

    cameraStarted = true;
    statusText.textContent = "Kamera aktif!";

    requestAnimationFrame(loop);
  } catch (error) {
    console.error(error);
    statusText.textContent =
      "Kamera gagal dibuka. Periksa izin kamera.";
  }
}

// ===============================
// EFEK LOVE
// ===============================

function addHeart(x, y, amount = 1) {
  for (let i = 0; i < amount; i++) {
    hearts.push({
      x: x + (Math.random() - 0.5) * 55,
      y: y + (Math.random() - 0.5) * 35,
      size: 20 + Math.random() * 35,
      speed: 0.7 + Math.random() * 1.6,
      drift: (Math.random() - 0.5) * 1.5,
      alpha: 1
    });
  }
}

function drawHearts() {
  for (let i = hearts.length - 1; i >= 0; i--) {
    const heart = hearts[i];

    ctx.save();
    ctx.globalAlpha = heart.alpha;
    ctx.textAlign = "center";
    ctx.shadowColor = "#ff1744";
    ctx.shadowBlur = 20;
    ctx.font = `${heart.size}px Arial`;
    ctx.fillText("❤️", heart.x, heart.y);
    ctx.restore();

    heart.y -= heart.speed;
    heart.x += heart.drift;
    heart.alpha -= 0.006;

    if (heart.alpha <= 0) {
      hearts.splice(i, 1);
    }
  }
}

// ===============================
// AWAN PUTIH
// ===============================

function drawCloud() {
  const w = canvas.width;
  const h = canvas.height;

  const x = w * 0.5;
  const y = h * 0.075;
  const s = w * 0.105;

  ctx.save();

  ctx.shadowColor = "rgba(255,255,255,0.8)";
  ctx.shadowBlur = 25;

  const cloudGradient = ctx.createLinearGradient(
    x, y - s, x, y + s * 0.5
  );

  cloudGradient.addColorStop(0, "#ffffff");
  cloudGradient.addColorStop(0.65, "#eeeeF2");
  cloudGradient.addColorStop(1, "#dfe2e9");

  ctx.fillStyle = cloudGradient;

  ctx.beginPath();

  // Bentuk awan bulat dan menyatu
  ctx.arc(x - s * 0.85, y + s * 0.05, s * 0.48, 0, Math.PI * 2);
  ctx.arc(x - s * 0.55, y - s * 0.25, s * 0.62, 0, Math.PI * 2);
  ctx.arc(x - s * 0.15, y - s * 0.43, s * 0.73, 0, Math.PI * 2);
  ctx.arc(x + s * 0.30, y - s * 0.38, s * 0.72, 0, Math.PI * 2);
  ctx.arc(x + s * 0.75, y - s * 0.10, s * 0.57, 0, Math.PI * 2);
  ctx.arc(x + s * 0.95, y + s * 0.08, s * 0.40, 0, Math.PI * 2);

  ctx.fill();

  ctx.fillRect(
    x - s * 1.15,
    y,
    s * 2.3,
    s * 0.32
  );

  ctx.restore();
}

// ===============================
// HUJAN
// ===============================

function createRain() {
  const w = canvas.width;
  const h = canvas.height;

  const cloudCenter = w * 0.5;
  const cloudWidth = w * 0.25;

  rain.push({
    x: cloudCenter + (Math.random() - 0.5) * cloudWidth * 2,
    y: h * 0.12,
    speed: 7 + Math.random() * 8,
    length: 15 + Math.random() * 22,
    alpha: 0.25 + Math.random() * 0.45
  });
}

function drawRain() {
  const h = canvas.height;

  if (Math.random() < 0.95) {
    createRain();
  }

  for (let i = rain.length - 1; i >= 0; i--) {
    const r = rain[i];

    ctx.save();

    ctx.strokeStyle = `rgba(225,235,255,${r.alpha})`;
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - 3, r.y + r.length);
    ctx.stroke();

    ctx.restore();

    r.y += r.speed;

    if (r.y > h + 30) {
      rain.splice(i, 1);
    }
  }
}

// ===============================
// DISKO: LATAR DAN LASER
// ===============================

function drawLaser(x1, y1, x2, y2, color, width = 3) {
  backgroundCtx.save();

  backgroundCtx.globalAlpha = 0.9;
  backgroundCtx.strokeStyle = color;
  backgroundCtx.lineWidth = width;
  backgroundCtx.shadowColor = color;
  backgroundCtx.shadowBlur = 24;

  backgroundCtx.beginPath();
  backgroundCtx.moveTo(x1, y1);
  backgroundCtx.lineTo(x2, y2);
  backgroundCtx.stroke();

  backgroundCtx.restore();
}

function drawDiscoBackground(now) {
  const w = canvas.width;
  const h = canvas.height;
  const t = now / 1000;

  // Latar gelap
  backgroundCtx.fillStyle = "#08070b";
  backgroundCtx.fillRect(0, 0, w, h);

  // Pergantian warna merah dan hijau
  const greenPhase = Math.floor(t / 1.5) % 2 === 1;

  const mainColor = greenPhase ? "#8aff45" : "#ff2828";
  const secondColor = greenPhase ? "#d1ff78" : "#ff7a35";

  // Cahaya bulat terang di belakang bagian dada
  const cx = w * 0.5;
  const cy = h * 0.70;

  const glow = backgroundCtx.createRadialGradient(
    cx, cy, 1,
    cx, cy, w * 0.24
  );

  glow.addColorStop(0, greenPhase
    ? "rgba(225,255,180,0.95)"
    : "rgba(255,220,190,0.95)");

  glow.addColorStop(0.12, greenPhase
    ? "rgba(120,255,55,0.5)"
    : "rgba(255,50,35,0.55)");

  glow.addColorStop(1, "rgba(0,0,0,0)");

  backgroundCtx.fillStyle = glow;
  backgroundCtx.fillRect(0, 0, w, h);

  // Laser utama menyebar dari belakang tubuh
  for (let i = 0; i < 20; i++) {
    const angle =
      (i / 20) * Math.PI * 2 +
      Math.sin(t * 0.7) * 0.12;

    const length = Math.max(w, h) * 1.2;

    const x2 = cx + Math.cos(angle) * length;
    const y2 = cy + Math.sin(angle) * length;

    drawLaser(
      cx,
      cy,
      x2,
      y2,
      i % 2 === 0 ? mainColor : secondColor,
      i % 3 === 0 ? 4 : 2
    );
  }

  // Laser tambahan bergerak
  for (let i = 0; i < 8; i++) {
    const angle = t * 0.8 + i * Math.PI / 4;

    drawLaser(
      cx,
      cy,
      cx + Math.cos(angle) * w,
      cy + Math.sin(angle) * h,
      mainColor,
      2.5
    );
  }

  // Partikel cahaya
  if (Math.random() < 0.4) {
    discoParticles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      size: 2 + Math.random() * 5,
      alpha: 1,
      color: Math.random() > 0.5 ? mainColor : secondColor
    });
  }

  for (let i = discoParticles.length - 1; i >= 0; i--) {
    const p = discoParticles[i];

    backgroundCtx.save();
    backgroundCtx.globalAlpha = p.alpha;
    backgroundCtx.fillStyle = p.color;
    backgroundCtx.shadowColor = p.color;
    backgroundCtx.shadowBlur = 18;

    backgroundCtx.beginPath();
    backgroundCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    backgroundCtx.fill();

    backgroundCtx.restore();

    p.alpha -= 0.012;

    if (p.alpha <= 0) {
      discoParticles.splice(i, 1);
    }
  }
}

// ===============================
// MEMISAHKAN ORANG DARI LATAR
// ===============================

function drawPersonOnTop(now) {
  const w = canvas.width;
  const h = canvas.height;

  // Jika segmentasi gagal, tampilkan video asli
  // agar tubuh tidak ikut gelap
  if (!imageSegmenter) {
    ctx.drawImage(video, 0, 0, w, h);
    return;
  }

  try {
    const result = imageSegmenter.segmentForVideo(video, now);
    const mask = result.categoryMask;

    if (!mask) {
      ctx.drawImage(video, 0, 0, w, h);
      return;
    }

    const mw = mask.width;
    const mh = mask.height;

    maskCanvas.width = mw;
    maskCanvas.height = mh;

    const maskData = mask.getAsUint8Array();
    const imageData = maskCtx.createImageData(mw, mh);

    for (let i = 0; i < maskData.length; i++) {
      const p = i * 4;

      imageData.data[p] = 255;
      imageData.data[p + 1] = 255;
      imageData.data[p + 2] = 255;

      // Kategori 1 adalah orang
      imageData.data[p + 3] = maskData[i] === 1 ? 255 : 0;
    }

    maskCtx.putImageData(imageData, 0, 0);

    personCtx.clearRect(0, 0, w, h);

    // Video asli tetap terang
    personCtx.drawImage(video, 0, 0, w, h);

    personCtx.globalCompositeOperation = "destination-in";

    // Sedikit blur pada pinggir mask agar potongan lebih lembut
    personCtx.filter = "blur(2px)";
    personCtx.drawImage(maskCanvas, 0, 0, w, h);
    personCtx.filter = "none";

    personCtx.globalCompositeOperation = "source-over";

    // Orang digambar di atas laser
    ctx.drawImage(personCanvas, 0, 0, w, h);

  } catch (error) {
    console.warn("Segmentasi orang gagal:", error);

    // Jangan gelapkan orang jika segmentasi gagal
    ctx.drawImage(video, 0, 0, w, h);
  }
}

function drawDisco(now) {
  const w = canvas.width;
  const h = canvas.height;

  // Latar dan laser terlebih dahulu
  drawDiscoBackground(now);
  ctx.drawImage(backgroundCanvas, 0, 0, w, h);

  // Orang digambar paling akhir agar tetap terang
  drawPersonOnTop(now);
}

// ===============================
// ANIMASI UTAMA
// ===============================

function loop(now) {
  if (!cameraStarted) return;

  requestAnimationFrame(loop);

  if (
    video.readyState < 2 ||
    video.currentTime === lastVideoTime
  ) {
    return;
  }

  lastVideoTime = video.currentTime;

  resizeCanvas();

  const w = canvas.width;
  const h = canvas.height;

  const result = handLandmarker.detectForVideo(video, now);
  const hands = result.landmarks || [];

  // Deteksi semua gestur
  const heartGesture = isHandHeart(hands);

  const rainGesture =
    hands.length === 2 &&
    hands.every(isThumbDown);

  const discoGesture =
    hands.some(isDiscoGesture);

  const fingerHeartGesture =
    hands.some(isFingerHeart);

  // PRIORITAS: love lebih dahulu agar tidak salah jadi hujan
  if (heartGesture) {
    startEffect("heart");
  } else if (rainGesture) {
    startEffect("rain");
  } else if (discoGesture) {
    startEffect("disco");
  } else if (fingerHeartGesture) {
    startEffect("floating-hearts");
  } else {
    startEffect("none");
  }

  // Gambar efek utama
  if (currentEffect === "disco") {
    drawDisco(now);
  } else {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(video, 0, 0, w, h);
  }

  // Hujan
  if (currentEffect === "rain") {
    drawCloud();
    drawRain();
  }

  // Hati dari dua tangan
  if (currentEffect === "heart" && hands.length === 2) {
    const x =
      ((hands[0][8].x + hands[1][8].x) / 2) * w;

    const y =
      ((hands[0][8].y + hands[1][8].y) / 2) * h;

    if (Math.random() < 0.8) {
      addHeart(x, y, 2);
    }
  }

  // Hati melayang dari satu tangan
  if (currentEffect === "floating-hearts") {
    for (const hand of hands) {
      if (Math.random() < 0.35) {
        addHeart(
          hand[8].x * w,
          hand[8].y * h,
          1
        );
      }
    }
  }

  drawHearts();
}

// ===============================
// TOMBOL
// ===============================

startButton?.addEventListener("click", startCamera);

document.getElementById("playMusic")?.addEventListener("click", () => {
  music?.play();
});

document.getElementById("pauseMusic")?.addEventListener("click", () => {
  music?.pause();
});
