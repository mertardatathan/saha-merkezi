import { getOvrFormDelta } from '../components/ui/Primitives';

const imageCache = new Map();

function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);

  const p = new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

  if (!src.startsWith('data:')) {
    imageCache.set(src, p);
  }
  return p;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCountryFlag(ctx, code, x, y, w, h) {
  const c = String(code || 'TR').toUpperCase();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, Math.max(1.5, h * 0.1));
  ctx.clip();

  if (c === 'BR') {
    ctx.fillStyle = '#009c3b';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffdf00';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + h * 0.1);
    ctx.lineTo(x + w * 0.9, y + h * 0.5);
    ctx.lineTo(x + w * 0.5, y + h * 0.9);
    ctx.lineTo(x + w * 0.1, y + h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#002776';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (c === 'AR') {
    ctx.fillStyle = '#75aadb';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y + h * 0.33, w, h * 0.34);
    ctx.fillStyle = '#f6b40e';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.115, 0, Math.PI * 2);
    ctx.fill();
  } else if (c === 'DE') {
    ctx.fillStyle = '#111111';
    ctx.fillRect(x, y, w, h / 3);
    ctx.fillStyle = '#dd0000';
    ctx.fillRect(x, y + h / 3, w, h / 3);
    ctx.fillStyle = '#ffce00';
    ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
  } else if (c === 'FR') {
    ctx.fillStyle = '#0055a4';
    ctx.fillRect(x, y, w / 3, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + w / 3, y, w / 3, h);
    ctx.fillStyle = '#ef4135';
    ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
  } else if (c === 'ES') {
    ctx.fillStyle = '#aa151b';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#f1bf00';
    ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
  } else if (c === 'PT') {
    ctx.fillStyle = '#006600';
    ctx.fillRect(x, y, w * 0.4, h);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(x + w * 0.4, y, w * 0.6, h);
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(x + w * 0.4, y + h * 0.5, h * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (c === 'IT') {
    ctx.fillStyle = '#009246';
    ctx.fillRect(x, y, w / 3, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + w / 3, y, w / 3, h);
    ctx.fillStyle = '#ce2b37';
    ctx.fillRect(x + (w * 2) / 3, y, w / 3, h);
  } else if (c === 'NL') {
    ctx.fillStyle = '#ae1c28';
    ctx.fillRect(x, y, w, h / 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y + h / 3, w, h / 3);
    ctx.fillStyle = '#21468b';
    ctx.fillRect(x, y + (h * 2) / 3, w, h / 3);
  } else if (c === 'GB') {
    ctx.fillStyle = '#012169';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = h * 0.16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
    ctx.strokeStyle = '#c8102e';
    ctx.lineWidth = h * 0.08;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + w * 0.41, y, w * 0.18, h);
    ctx.fillRect(x, y + h * 0.37, w, h * 0.26);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(x + w * 0.445, y, w * 0.11, h);
    ctx.fillRect(x, y + h * 0.42, w, h * 0.16);
  } else {
    // Türkiye
    ctx.fillStyle = '#e30a17';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w * 0.383, y + h * 0.5, h * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e30a17';
    ctx.beginPath();
    ctx.arc(x + w * 0.423, y + h * 0.5, h * 0.1925, 0, Math.PI * 2);
    ctx.fill();

    // Star
    ctx.fillStyle = '#ffffff';
    const sx = x + w * 0.61;
    const sy = y + h * 0.5;
    const outerR = h * 0.165;
    const innerR = outerR * 0.39;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI / 5) * i - Math.PI / 2 - 0.21;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = sx + Math.cos(angle) * r;
      const py = sy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawClubCrest(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  const sx = w / 36;
  const sy = h / 40;
  ctx.scale(sx, sy);

  ctx.beginPath();
  ctx.moveTo(18, 2);
  ctx.lineTo(32, 7);
  ctx.lineTo(32, 19);
  ctx.bezierCurveTo(32, 28, 24, 35, 18, 38);
  ctx.bezierCurveTo(12, 35, 4, 28, 4, 19);
  ctx.lineTo(4, 7);
  ctx.closePath();
  ctx.fillStyle = '#1f6f43';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#8d7a36';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(18, 5);
  ctx.lineTo(28, 8.8);
  ctx.lineTo(28, 18.5);
  ctx.bezierCurveTo(28, 25.5, 22, 31.2, 18, 33.8);
  ctx.bezierCurveTo(14, 31.2, 8, 25.5, 8, 18.5);
  ctx.lineTo(8, 8.8);
  ctx.closePath();
  ctx.fillStyle = '#175231';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(18, 18.5, 6.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#8d7a36';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(18, 14.5);
  ctx.lineTo(21, 16.8);
  ctx.lineTo(19.8, 20.3);
  ctx.lineTo(16.2, 20.3);
  ctx.lineTo(15, 16.8);
  ctx.closePath();
  ctx.fillStyle = '#1f2328';
  ctx.fill();

  ctx.restore();
}

function drawFadedPortrait(ctx, portraitImg, dx, dy, dw, dh, zoom, offsetX, offsetY) {
  const offW = Math.max(1, Math.round(dw));
  const offH = Math.max(1, Math.round(dh));
  const off = document.createElement('canvas');
  off.width = offW;
  off.height = offH;
  const octx = off.getContext('2d');
  if (!octx) return;

  if (portraitImg && portraitImg.naturalWidth > 0) {
    // Match object-fit: cover; object-position: top center; transform: translate(ox%, oy%) scale(zoom);
    const imgRatio = portraitImg.naturalWidth / portraitImg.naturalHeight;
    const boxRatio = offW / offH;
    let drawW;
    let drawH;
    if (imgRatio > boxRatio) {
      drawH = offH;
      drawW = offH * imgRatio;
    } else {
      drawW = offW;
      drawH = offW / imgRatio;
    }
    const baseX = (offW - drawW) / 2;
    const baseY = 0; // top center

    octx.save();
    octx.translate(offW / 2 + (offsetX / 100) * offW, offH / 2 + (offsetY / 100) * offH);
    octx.scale(zoom, zoom);
    octx.translate(-offW / 2, -offH / 2);
    octx.drawImage(portraitImg, baseX, baseY, drawW, drawH);
    octx.restore();
  } else {
    // Placeholder silhouette
    octx.save();
    octx.fillStyle = 'rgba(92, 83, 27, 0.22)';
    octx.beginPath();
    octx.arc(offW * 0.5, offH * 0.36, offW * 0.18, 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = 'rgba(92, 83, 27, 0.18)';
    octx.beginPath();
    octx.moveTo(offW * 0.2, offH * 0.96);
    octx.bezierCurveTo(offW * 0.22, offH * 0.66, offW * 0.34, offH * 0.58, offW * 0.5, offH * 0.58);
    octx.bezierCurveTo(offW * 0.66, offH * 0.58, offW * 0.78, offH * 0.66, offW * 0.8, offH * 0.96);
    octx.closePath();
    octx.fill();
    octx.restore();
  }

  // 4-Edge Soft Alpha Feather (matches CSS 2-axis intersecting mask-image)
  octx.globalCompositeOperation = 'destination-in';

  const vGrad = octx.createLinearGradient(0, 0, 0, offH);
  vGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  vGrad.addColorStop(0.14, 'rgba(0,0,0,1)');
  vGrad.addColorStop(0.82, 'rgba(0,0,0,1)');
  vGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  octx.fillStyle = vGrad;
  octx.fillRect(0, 0, offW, offH);

  const hGrad = octx.createLinearGradient(0, 0, offW, 0);
  hGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  hGrad.addColorStop(0.13, 'rgba(0,0,0,1)');
  hGrad.addColorStop(0.87, 'rgba(0,0,0,1)');
  hGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  octx.fillStyle = hGrad;
  octx.fillRect(0, 0, offW, offH);

  octx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, dx, dy, dw, dh);
}

async function drawFutCardOnCanvas(ctx, x, y, w, h, player, templateImg) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = w * 0.06;
  ctx.shadowOffsetY = w * 0.025;
  if (templateImg) {
    ctx.drawImage(templateImg, x, y, w, h);
  }
  ctx.restore();

  // Portrait with 4-edge fade (zero oval clipping)
  const avatarImg = player?.avatarUrl ? await loadImage(player.avatarUrl) : null;
  const px = x + w * 0.392;
  const py = y + h * 0.152;
  const pw = w * 0.442;
  const ph = h * 0.402;
  drawFadedPortrait(
    ctx,
    avatarImg,
    px,
    py,
    pw,
    ph,
    Number(player?.avatarZoom ?? 1),
    Number(player?.avatarOffsetX ?? 0),
    Number(player?.avatarOffsetY ?? 0)
  );

  const pace = Number(player?.paceRating ?? 70);
  const shooting = Number(player?.shootingRating ?? 70);
  const passing = Number(player?.passingRating ?? 70);
  const dribbling = Number(player?.dribblingRating ?? 70);
  const defending = Number(player?.defendingRating ?? 70);
  const physical = Number(player?.physicalRating ?? 70);
  const computedOvr = Math.min(
    99,
    Math.max(1, Math.round((pace + shooting + passing + dribbling + defending + physical) / 6))
  );
  const ovr = player?.overallRating ?? computedOvr;
  const ovrDelta = getOvrFormDelta(player);

  const rawName = String(player?.cardName || player?.fullName || 'OYUNCU').trim().toUpperCase();
  const displayName = rawName.length > 22 ? rawName.slice(0, 22) : rawName;
  const isLongName = displayName.length > 12;
  const position = String(player?.cardPosition || player?.preferredPosition || 'MID')
    .trim()
    .toUpperCase();

  ctx.save();
  ctx.fillStyle = '#5c531b';

  // OVR
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${w * 0.132}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  const ovrCenterX = x + w * 0.286;
  const ovrY = y + h * 0.136;
  ctx.fillText(String(ovr), ovrCenterX, ovrY);

  if (ovrDelta !== 0 && w >= 120) {
    const label = ovrDelta > 0 ? `+${ovrDelta}` : String(ovrDelta);
    const dFont = w * 0.044;
    ctx.font = `800 ${dFont}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    const dw = ctx.measureText(label).width + dFont * 0.55;
    const dh = dFont * 1.25;
    const dx = ovrCenterX + w * 0.088;
    const dy = ovrY + h * 0.01;
    roundRectPath(ctx, dx, dy, dw, dh, 3);
    ctx.fillStyle = ovrDelta > 0 ? 'rgba(22, 163, 74, 0.22)' : 'rgba(220, 38, 38, 0.22)';
    ctx.fill();
    ctx.fillStyle = ovrDelta > 0 ? '#15803d' : '#dc2626';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, dx + dw / 2, dy + dh / 2);
    ctx.fillStyle = '#5c531b';
  }

  // Position
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${w * 0.052}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText(position, x + w * 0.286, y + h * 0.244);

  // Flag & Crest
  drawCountryFlag(
    ctx,
    player?.nationality || 'TR',
    x + w * 0.286 - w * 0.053,
    y + h * 0.326,
    w * 0.106,
    w * 0.07
  );
  drawClubCrest(
    ctx,
    x + w * 0.286 - w * 0.053,
    y + h * 0.418,
    w * 0.106,
    w * 0.114
  );

  // Player Name
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${w * (isLongName ? 0.048 : 0.06)}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText(displayName, x + w * 0.5, y + h * 0.595, w * 0.72);

  // 6 Stats
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${w * 0.057}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText(String(pace), x + w * 0.308, y + h * 0.686);
  ctx.fillText(String(shooting), x + w * 0.308, y + h * 0.755);
  ctx.fillText(String(passing), x + w * 0.308, y + h * 0.825);
  ctx.fillText(String(dribbling), x + w * 0.672, y + h * 0.686);
  ctx.fillText(String(defending), x + w * 0.672, y + h * 0.755);
  ctx.fillText(String(physical), x + w * 0.672, y + h * 0.825);

  ctx.restore();
}

function drawStoryBackdrop(ctx, w, h, bgImg) {
  ctx.fillStyle = '#0d1114';
  ctx.fillRect(0, 0, w, h);

  if (bgImg && bgImg.naturalWidth > 0) {
    const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
    const boxRatio = w / h;
    let dw = w;
    let dh = h;
    let dx = 0;
    let dy = 0;
    if (imgRatio > boxRatio) {
      dw = h * imgRatio;
      dx = (w - dw) / 2;
    } else {
      dh = w / imgRatio;
      dy = (h - dh) / 2;
    }
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(bgImg, dx, dy, dw, dh);
    ctx.restore();
  }

  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0, 'rgba(10, 14, 18, 0.76)');
  vig.addColorStop(0.5, 'rgba(12, 16, 20, 0.64)');
  vig.addColorStop(1, 'rgba(9, 12, 15, 0.94)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.44, 40, w / 2, h * 0.44, 620);
  glow.addColorStop(0, 'rgba(35, 116, 71, 0.28)');
  glow.addColorStop(1, 'rgba(35, 116, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function triggerCanvasDownload(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Görsel dosyası oluşturulamadı.'));
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve(filename);
      },
      'image/png'
    );
  });
}

function safeSlug(val, fallback = 'oyuncu') {
  const s = String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || fallback;
}

export async function exportPlayerCardStoryPng(player, lang = 'tr') {
  const isEn = lang === 'en';
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const [templateImg, bgImg] = await Promise.all([
    loadImage('/fifa-card-template.png'),
    loadImage('/halisaha-bg.jpg'),
  ]);

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(isEn ? 'Canvas 2D is not supported.' : 'Canvas 2D desteği bulunamadı.');

  drawStoryBackdrop(ctx, W, H, bgImg);

  // Header Badge
  const badgeText = isEn ? 'SAHA MERKEZI  •  PLAYER CARD' : 'SAHA MERKEZİ  •  OYUNCU KARTI';
  ctx.font = '700 28px "Barlow Condensed", "Outfit", sans-serif';
  const bw = ctx.measureText(badgeText).width + 64;
  roundRectPath(ctx, (W - bw) / 2, 130, bw, 58, 999);
  ctx.fillStyle = 'rgba(35, 116, 71, 0.25)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(86, 179, 127, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#a7f3c8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, W / 2, 159);

  // Handle & District Subtitle
  const subParts = [];
  if (player?.username) subParts.push(`@${player.username}`);
  if (player?.district) subParts.push(player.district);
  if (subParts.length > 0) {
    ctx.font = '600 32px "Outfit", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(subParts.join('  •  '), W / 2, 248);
  }

  // Main FUT Card (exact 736 x 981 native resolution)
  await drawFutCardOnCanvas(ctx, (W - 736) / 2, 340, 736, 981, player, templateImg);

  // Bottom Stats Pills
  const pills = [
    { label: isEn ? 'RELIABILITY' : 'GÜVENİLİRLİK', value: isEn ? `${player?.reliabilityScore ?? 100}%` : `%${player?.reliabilityScore ?? 100}` },
    { label: isEn ? 'MATCHES' : 'MAÇ', value: String(player?.matchesPlayed ?? 0) },
    { label: isEn ? 'GOALS / ASSISTS' : 'GOL / ASİST', value: `${player?.totalGoals ?? 0} / ${player?.totalAssists ?? 0}` },
  ];
  const pillW = 276;
  const pillGap = 24;
  const startX = (W - (pillW * 3 + pillGap * 2)) / 2;
  pills.forEach((p, idx) => {
    const px = startX + idx * (pillW + pillGap);
    const py = 1430;
    roundRectPath(ctx, px, py, pillW, 134, 22);
    ctx.fillStyle = 'rgba(27, 29, 34, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "Barlow Condensed", "Outfit", sans-serif';
    ctx.fillStyle = '#9198a1';
    ctx.fillText(p.label, px + pillW / 2, py + 44);

    ctx.font = '800 48px "Outfit", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.value, px + pillW / 2, py + 94);
  });

  // Footer
  ctx.font = '700 34px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#e6edf3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isEn ? 'Claim your spot on Saha Merkezi' : "Saha Merkezi'nde sen de yerini al", W / 2, 1745);

  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#56b37f';
  ctx.fillText('sahamerkezi.doasp.net', W / 2, 1795);

  const fileSlug = safeSlug(player?.username || player?.cardName || player?.fullName);
  return triggerCanvasDownload(canvas, `saha-merkezi-kart-${fileSlug}.png`);
}

function drawVerticalPitch(ctx, x, y, w, h) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 26);
  ctx.clip();

  // Turf Gradient + alternating horizontal stripes
  const turfGrad = ctx.createLinearGradient(x, y, x, y + h);
  turfGrad.addColorStop(0, '#175432');
  turfGrad.addColorStop(0.5, '#1f6f43');
  turfGrad.addColorStop(1, '#175432');
  ctx.fillStyle = turfGrad;
  ctx.fillRect(x, y, w, h);

  const stripeCount = 12;
  const sh = h / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y + i * sh, w, sh);
  }

  // Pitch markings
  const pad = 28;
  const fx = x + pad;
  const fy = y + pad;
  const fw = w - pad * 2;
  const fh = h - pad * 2;

  ctx.strokeStyle = 'rgba(255,255,255,0.56)';
  ctx.lineWidth = 4;
  ctx.strokeRect(fx, fy, fw, fh);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(fx, fy + fh / 2);
  ctx.lineTo(fx + fw, fy + fh / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(fx + fw / 2, fy + fh / 2, fw * 0.145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(fx + fw / 2, fy + fh / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  // Top Penalty Box
  const penW = fw * 0.56;
  const penH = fh * 0.145;
  ctx.strokeRect(fx + (fw - penW) / 2, fy, penW, penH);
  const goalBoxW = fw * 0.28;
  const goalBoxH = fh * 0.055;
  ctx.strokeRect(fx + (fw - goalBoxW) / 2, fy, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(fx + fw / 2, fy + penH - fh * 0.03, fw * 0.11, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  // Bottom Penalty Box
  ctx.strokeRect(fx + (fw - penW) / 2, fy + fh - penH, penW, penH);
  ctx.strokeRect(fx + (fw - goalBoxW) / 2, fy + fh - goalBoxH, goalBoxW, goalBoxH);
  ctx.beginPath();
  ctx.arc(fx + fw / 2, fy + fh - penH + fh * 0.03, fw * 0.11, 1.22 * Math.PI, 1.78 * Math.PI);
  ctx.stroke();

  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawShortNameTag(ctx, cx, cy, label, isEmpty = false) {
  const txt = String(label || '').trim().toUpperCase().slice(0, 14);
  if (!txt) return;
  ctx.save();
  ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const tw = ctx.measureText(txt).width + 22;
  roundRectPath(ctx, cx - tw / 2, cy, tw, 28, 999);
  ctx.fillStyle = isEmpty ? 'rgba(15, 23, 42, 0.56)' : 'rgba(12, 16, 20, 0.86)';
  ctx.fill();
  ctx.strokeStyle = isEmpty ? 'rgba(255,255,255,0.24)' : 'rgba(86, 179, 127, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = isEmpty ? '#cbd5e1' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, cx, cy + 14.5);
  ctx.restore();
}

async function drawCompactPlayerToken(ctx, cx, cy, r, occupant, side) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = occupant
    ? side === 'A'
      ? '#164e31'
      : '#1e3a5f'
    : 'rgba(15, 23, 42, 0.45)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = occupant
    ? side === 'A'
      ? '#56b37f'
      : '#60a5fa'
    : 'rgba(255,255,255,0.38)';
  ctx.stroke();

  if (occupant?.avatarUrl) {
    const img = await loadImage(occupant.avatarUrl);
    if (img && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
      ctx.clip();
      const s = Math.max((r * 2) / img.naturalWidth, (r * 2) / img.naturalHeight);
      const dw = img.naturalWidth * s;
      const dh = img.naturalHeight * s;
      ctx.drawImage(img, cx - dw / 2, cy - r, dw, dh);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#e6edf3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(r * 0.72)}px "Barlow Condensed", "Outfit", sans-serif`;
    ctx.fillText(occupant ? String(occupant.overallRating ?? 70) : '+', cx, cy + 1);
  }

  if (occupant) {
    // Small OVR badge corner
    const ovr = String(occupant.overallRating ?? 70);
    roundRectPath(ctx, cx + r * 0.36, cy - r * 0.96, 36, 24, 999);
    ctx.fillStyle = '#f8f5dc';
    ctx.fill();
    ctx.strokeStyle = '#8d7a36';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#5c531b';
    ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ovr, cx + r * 0.36 + 18, cy - r * 0.96 + 12.5);
  }

  const label = occupant
    ? (occupant.cardName || occupant.fullName || 'OYUNCU').split(' ')[0]
    : 'BOŞ';
  drawShortNameTag(ctx, cx, cy + r + 5, label, !occupant);
  ctx.restore();
}

export async function exportMatchSquadStoryPng({
  summary,
  teamA,
  teamB,
  viewMode = 'both',
  effectiveTeamSize = 7,
  universalGrid = [],
  getEffectiveSlotY,
  lang = 'tr',
}) {
  const isEn = lang === 'en';
  const locale = isEn ? 'en-US' : 'tr-TR';
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const [templateImg, emptyImg, bgImg] = await Promise.all([
    loadImage('/fifa-card-template.png'),
    loadImage('/fifa-card-empty.png'),
    loadImage('/halisaha-bg.jpg'),
  ]);

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(isEn ? 'Canvas 2D is not supported.' : 'Canvas 2D desteği bulunamadı.');

  drawStoryBackdrop(ctx, W, H, bgImg);

  // Scoreboard Header
  const teamAName = String(summary?.teamAName || (isEn ? 'HOME' : 'EV SAHİBİ')).toLocaleUpperCase(locale);
  const teamBName = String(summary?.teamBName || (isEn ? 'AWAY' : 'DEPLASMAN')).toLocaleUpperCase(locale);
  const isCompleted = summary?.matchStatus === 'Completed';

  ctx.textAlign = 'left';
  ctx.font = '700 20px "Barlow Condensed", "Outfit", sans-serif';
  ctx.fillStyle = '#56b37f';
  ctx.fillText(`${isEn ? 'HOME' : 'EV SAHİBİ'}  •  ${teamA.formation}`, 66, 108);
  ctx.font = '800 44px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(teamAName, 66, 158, 370);
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`${Number(summary?.teamAAvgRating ?? 70).toFixed(1)} OVR`, 66, 202);

  ctx.textAlign = 'right';
  ctx.font = '700 20px "Barlow Condensed", "Outfit", sans-serif';
  ctx.fillStyle = '#60a5fa';
  ctx.fillText(`${teamB.formation}  •  ${isEn ? 'AWAY' : 'DEPLASMAN'}`, W - 66, 108);
  ctx.font = '800 44px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(teamBName, W - 66, 158, 370);
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`${Number(summary?.teamBAvgRating ?? 70).toFixed(1)} OVR`, W - 66, 202);

  // Center VS or Final Score
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  roundRectPath(ctx, W / 2 - 90, 106, 180, 96, 20);
  ctx.fillStyle = 'rgba(20, 24, 28, 0.9)';
  ctx.fill();
  ctx.strokeStyle = isCompleted ? 'rgba(86, 179, 127, 0.65)' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (isCompleted) {
    ctx.font = '700 66px "Barlow Condensed", "Outfit", sans-serif';
    ctx.fillStyle = '#a7f3c8';
    ctx.fillText(`${summary?.teamAScore ?? 0} : ${summary?.teamBScore ?? 0}`, W / 2, 156);
  } else {
    ctx.font = '700 58px "Barlow Condensed", "Outfit", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText('VS', W / 2, 156);
  }

  if (isCompleted && summary?.mvpName) {
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(
      isEn
        ? `★ MATCH MVP: ${summary.mvpName.toLocaleUpperCase(locale)}`
        : `★ MAÇIN MVP'Sİ: ${summary.mvpName.toLocaleUpperCase('tr-TR')}`,
      W / 2,
      242
    );
  } else {
    const modeLabel =
      viewMode === 'A'
        ? isEn
          ? `${teamAName} LINEUP (${effectiveTeamSize}v${effectiveTeamSize})`
          : `${teamAName} KADROSU (${effectiveTeamSize}v${effectiveTeamSize})`
        : viewMode === 'B'
        ? isEn
          ? `${teamBName} LINEUP (${effectiveTeamSize}v${effectiveTeamSize})`
          : `${teamBName} KADROSU (${effectiveTeamSize}v${effectiveTeamSize})`
        : isEn
        ? `${effectiveTeamSize}v${effectiveTeamSize} MATCH LINEUPS`
        : `${effectiveTeamSize}v${effectiveTeamSize} MAÇ KADROLARI`;
    ctx.font = '700 22px "Barlow Condensed", "Outfit", sans-serif';
    ctx.fillStyle = '#9198a1';
    ctx.fillText(modeLabel, W / 2, 242);
  }

  // Vertical Pitch
  const pitchX = 54;
  const pitchY = 278;
  const pitchW = 972;
  const pitchH = 1468;
  drawVerticalPitch(ctx, pitchX, pitchY, pitchW, pitchH);

  const innerX = pitchX + 36;
  const innerY = pitchY + 46;
  const innerW = pitchW - 72;
  const innerH = pitchH - 92;

  let openSlots = 0;

  const renderTeam = async (team, halfMode) => {
    const activeSet = team.activeSet;
    const slotMap = team.slotMap;
    const activeFwdCount =
      (activeSet.has('FWD_LC') ? 1 : 0) + (activeSet.has('FWD_RC') ? 1 : 0);

    const cardW =
      halfMode === 'full'
        ? effectiveTeamSize <= 6
          ? 156
          : effectiveTeamSize <= 8
          ? 138
          : 118
        : effectiveTeamSize <= 7
        ? 110
        : 96;
    const cardH = Math.round(cardW * (981 / 736));
    const useTokens = halfMode !== 'full' && effectiveTeamSize >= 9;

    for (const slot of universalGrid) {
      if (!activeSet.has(slot.id)) continue;
      const fullKey = `${team.side}_${slot.id}`;
      const occupant = slotMap.get(fullKey) || null;
      if (!occupant) openSlots += 1;

      const effY = getEffectiveSlotY ? getEffectiveSlotY(slot, true, activeFwdCount) : slot.y;
      let cx;
      let cy;

      if (halfMode === 'full') {
        // GK at bottom (slot.x small -> high cy), FWD at top (slot.x large -> low cy)
        cx = innerX + (effY / 100) * innerW;
        cy = innerY + (1 - slot.x / 100) * innerH;
      } else if (halfMode === 'top') {
        // Team A on top half attacking downward
        cx = innerX + (effY / 100) * innerW;
        cy = innerY + (slot.x / 100) * (innerH * 0.47);
      } else {
        // Team B on bottom half attacking upward
        cx = innerX + ((100 - effY) / 100) * innerW;
        cy = innerY + innerH - (slot.x / 100) * (innerH * 0.47);
      }

      if (useTokens) {
        await drawCompactPlayerToken(ctx, cx, cy, 34, occupant, team.side);
      } else {
        const dx = cx - cardW / 2;
        const dy = cy - cardH / 2;
        if (occupant) {
          await drawFutCardOnCanvas(ctx, dx, dy, cardW, cardH, occupant, templateImg);
          const shortName = (occupant.cardName || occupant.fullName || 'OYUNCU').split(' ')[0];
          drawShortNameTag(ctx, cx, dy + cardH - 6, shortName, false);
        } else {
          if (emptyImg) {
            ctx.drawImage(emptyImg, dx, dy, cardW, cardH);
          }
          drawShortNameTag(ctx, cx, dy + cardH - 6, isEn ? 'OPEN' : 'BOŞ', true);
        }
      }
    }
  };

  if (viewMode === 'A') {
    await renderTeam(teamA, 'full');
  } else if (viewMode === 'B') {
    await renderTeam(teamB, 'full');
  } else {
    await renderTeam(teamA, 'top');
    await renderTeam(teamB, 'bottom');
  }

  // Footer CTA
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 32px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#e6edf3';
  ctx.fillText(isEn ? 'Claim your spot on Saha Merkezi' : "Saha Merkezi'nde sen de yerini al", W / 2, 1806);

  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#56b37f';
  ctx.fillText('sahamerkezi.doasp.net', W / 2, 1854);

  const matchTag = summary?.matchId ? String(summary.matchId) : safeSlug(teamAName, 'mac');
  return triggerCanvasDownload(canvas, `saha-merkezi-kadro-${matchTag}.png`);
}
