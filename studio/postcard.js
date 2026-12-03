import { drawQrCode } from './qr.js';

/**
 * Compose a crisp Clean Photo, Vintage Museum Holiday Card (3:4 Portrait / 16:10 Wide),
 * or 9:16 Vertical Viral Story Poster (1080x1920 with progress hook, short code & QR code)
 * directly from the live 3D WebGL canvas.
 */
export function composePhotoCard(targetCanvas, sourceCanvas, options = {}) {
  const {
    style = 'card',     // 'clean' | 'card'
    ratio = 'portrait', // 'wide' | 'portrait' | 'story'
    greeting = '',
    title = 'Deco My Tree',
    dateText = '',
    // Optional viral Story Poster metadata
    ownerName = '',
    notesCount = 0,
    goalNotes = 10,
    shortCode = '',
    shareUrl = '',
    siteHost = 'decomytree.christmas',
    unlocked = false,
  } = options;

  const ctx = targetCanvas.getContext('2d');
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  if (style === 'clean') {
    targetCanvas.width = sw;
    targetCanvas.height = sh;
    ctx.drawImage(sourceCanvas, 0, 0, sw, sh);
    return;
  }

  // ---------------------------------------------------------------------------
  // 9:16 Vertical Story Viral Poster (1080 x 1920)
  // ---------------------------------------------------------------------------
  if (ratio === 'story') {
    const W = 1080;
    const H = 1920;
    targetCanvas.width = W;
    targetCanvas.height = H;

    // Rich festive emerald-to-wine atmospheric gradient
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.34, 60, W * 0.5, H * 0.5, H * 0.78);
    bg.addColorStop(0, '#234a3f');
    bg.addColorStop(0.48, '#17292a');
    bg.addColorStop(1, '#260d15');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle snow stardust backdrop
    ctx.save();
    for (let i = 0; i < 64; i++) {
      const sx0 = ((i * 197 + 53) % 1040) + 20;
      const sy0 = ((i * 331 + 91) % 1860) + 30;
      const sr = 1.6 + (i % 4) * 0.9;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(246, 215, 132, 0.55)' : 'rgba(255, 248, 236, 0.35)';
      ctx.beginPath();
      ctx.arc(sx0, sy0, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Antique gold border frame
    const pad = 40;
    ctx.strokeStyle = 'rgba(236, 199, 130, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.strokeStyle = 'rgba(236, 199, 130, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad + 12, pad + 12, W - (pad + 12) * 2, H - (pad + 12) * 2);

    const cx = W / 2;

    // Top eyebrow label
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2cc80';
    ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    const eyebrow = ownerName
      ? `✦ DECO MY TREE · ${ownerName.toUpperCase()} ✦`
      : '✦ DECO MY TREE · 3D ✦';
    ctx.fillText(eyebrow, cx, 118, W - 140);

    // Main bold viral headline
    ctx.fillStyle = '#fff8ea';
    ctx.font = '800 72px Georgia, "Times New Roman", serif';
    let headline = greeting.trim();
    if (shortCode || ownerName) {
      if (unlocked && notesCount > 0) {
        headline = `I got ${notesCount} holiday notes!`;
      } else {
        headline = 'Deco My Tree!';
      }
    } else if (!headline) {
      headline = 'Deco My Tree!';
    }
    ctx.fillText(headline, cx, 206, W - 140);

    // Dynamic progress pill
    const remaining = Math.max(0, goalNotes - notesCount);
    let subline = '';
    if (shortCode || ownerName) {
      if (notesCount >= goalNotes) {
        subline = `✨ ${notesCount} notes & glowing! Hang your 3D ornament`;
      } else {
        subline = `${notesCount} / ${goalNotes} notes so far · ${remaining} more to light it up!`;
      }
    } else {
      subline = [title, dateText].filter(Boolean).join('  ·  ');
    }

    ctx.save();
    ctx.fillStyle = 'rgba(242, 204, 128, 0.16)';
    ctx.strokeStyle = 'rgba(242, 204, 128, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(120, 266, W - 240, 64, 32);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffebc0';
    ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(subline, cx, 299, W - 280);
    ctx.restore();

    // Framed 3D Tree hero viewport (tall portrait crop)
    const frameX = 80;
    const frameY = 368;
    const frameW = W - 160;
    const frameH = 1110;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#101b19';
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 24);
    ctx.fill();
    ctx.restore();

    const srcAspect = sw / sh;
    const dstAspect = frameW / frameH;
    let sx = 0, sy = 0, cropW = sw, cropH = sh;
    if (srcAspect > dstAspect) {
      cropW = sh * dstAspect;
      sx = (sw - cropW) * 0.5;
    } else {
      cropH = sw / dstAspect;
      sy = (sh - cropH) * 0.5;
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 24);
    ctx.clip();
    ctx.drawImage(sourceCanvas, sx, sy, cropW, cropH, frameX, frameY, frameW, frameH);
    const vig = ctx.createRadialGradient(
      frameX + frameW / 2, frameY + frameH / 2, frameW * 0.34,
      frameX + frameW / 2, frameY + frameH / 2, frameH * 0.68
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12, 8, 12, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(frameX, frameY, frameW, frameH);
    ctx.restore();

    ctx.strokeStyle = 'rgba(240, 204, 140, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 24);
    ctx.stroke();

    // Footer viral CTA dock: QR code on left + Domain & Short Code on right
    const dockY = 1524;
    const dockH = 310;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 10, 15, 0.72)';
    ctx.strokeStyle = 'rgba(240, 204, 140, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(80, dockY, W - 160, dockH, 24);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const qrTarget = shareUrl || `https://${siteHost}/`;
    const qrSize = 236;
    drawQrCode(ctx, qrTarget, 114, dockY + 37, qrSize, '#221017', '#fff8eb');

    const textX = 392;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff5e0';
    ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      'Scan to hang a 3D ornament',
      textX,
      dockY + 76,
      W - textX - 110
    );

    ctx.fillStyle = '#e8c480';
    ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      shortCode
        ? `No link? Visit ${siteHost} & enter code:`
        : `Visit ${siteHost} to make yours`,
      textX,
      dockY + 136,
      W - textX - 110
    );

    if (shortCode) {
      ctx.save();
      ctx.fillStyle = '#9c2c3d';
      ctx.strokeStyle = '#f5d28a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(textX, dockY + 172, 330, 88, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9ec';
      ctx.textAlign = 'center';
      ctx.font = '800 50px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(shortCode, textX + 165, dockY + 219);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255, 240, 210, 0.76)';
      ctx.font = '500 28px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        'Notes unlock on Dec 25 · Free in browser 🎄',
        textX,
        dockY + 206,
        W - textX - 110
      );
    }

    return;
  }

  // ---------------------------------------------------------------------------
  // Vintage wine-and-gold museum holiday card layout (3:4 Portrait / 16:10 Wide)
  // ---------------------------------------------------------------------------
  const isPortrait = ratio === 'portrait';
  const W = isPortrait ? 1200 : 1600;
  const H = isPortrait ? 1600 : 1120;
  targetCanvas.width = W;
  targetCanvas.height = H;

  const bg = ctx.createRadialGradient(W * 0.5, H * 0.22, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  bg.addColorStop(0, '#6e2834');
  bg.addColorStop(0.55, '#4b1a24');
  bg.addColorStop(1, '#2b0e15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const pad = isPortrait ? 46 : 44;
  ctx.strokeStyle = 'rgba(232, 193, 126, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  ctx.strokeStyle = 'rgba(232, 193, 126, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad + 12, pad + 12, W - (pad + 12) * 2, H - (pad + 12) * 2);

  ctx.fillStyle = '#e9c382';
  ctx.font = '24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const corners = [
    [pad + 26, pad + 28],
    [W - pad - 26, pad + 28],
    [pad + 26, H - pad - 26],
    [W - pad - 26, H - pad - 26],
  ];
  for (const [cx, cy] of corners) ctx.fillText('✦', cx, cy);

  const frameX = pad + 42;
  const frameY = pad + 46;
  const frameW = W - (pad + 42) * 2;
  const frameH = isPortrait ? Math.round(H * 0.69) : Math.round(H * 0.70);

  ctx.save();
  ctx.shadowColor = 'rgba(12, 4, 8, 0.55)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#141d1b';
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.restore();

  const srcAspect = sw / sh;
  const dstAspect = frameW / frameH;
  let sx = 0, sy = 0, cropW = sw, cropH = sh;
  if (srcAspect > dstAspect) {
    cropW = sh * dstAspect;
    sx = (sw - cropW) * 0.5;
  } else {
    cropH = sw / dstAspect;
    sy = (sh - cropH) * 0.5;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(frameX, frameY, frameW, frameH);
  ctx.clip();
  ctx.drawImage(sourceCanvas, sx, sy, cropW, cropH, frameX, frameY, frameW, frameH);
  const vig = ctx.createRadialGradient(
    frameX + frameW / 2, frameY + frameH / 2, Math.min(frameW, frameH) * 0.36,
    frameX + frameW / 2, frameY + frameH / 2, Math.max(frameW, frameH) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(15,8,10,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.restore();

  ctx.strokeStyle = 'rgba(240, 204, 140, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(frameX, frameY, frameW, frameH);

  const footerTop = frameY + frameH;
  const footerH = H - pad - footerTop;
  const centerX = W / 2;

  const divY = footerTop + footerH * 0.22;
  ctx.strokeStyle = 'rgba(232, 193, 126, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(centerX - 180, divY);
  ctx.lineTo(centerX - 24, divY);
  ctx.moveTo(centerX + 24, divY);
  ctx.lineTo(centerX + 180, divY);
  ctx.stroke();
  ctx.fillStyle = '#e8c17e';
  ctx.font = '18px Georgia, serif';
  ctx.fillText('✦', centerX, divY);

  const message = (greeting || '').trim() || 'Merry Christmas';
  ctx.fillStyle = '#fff3d6';
  const fontSize = isPortrait
    ? (message.length > 20 ? 40 : 50)
    : (message.length > 26 ? 38 : 46);
  ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText(message, centerX, footerTop + footerH * 0.54, frameW - 40);

  const stamp = [title, dateText].filter(Boolean).join('  ·  ');
  ctx.fillStyle = 'rgba(242, 207, 152, 0.76)';
  ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
  ctx.fillText(stamp, centerX, footerTop + footerH * 0.80);
}
