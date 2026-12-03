/**
 * 复古酒红鎏金圣诞贺卡 & 纯净原图合成器（适配抖音小游戏离屏 Canvas）。
 */
function composePhotoCard(targetCanvas, sourceCanvas, options = {}) {
  const {
    style = 'card', // 'clean' | 'card'
    greeting = '圣诞快乐 · 岁岁平安',
    title = '雪夜圣诞树 3D',
    dateText = '',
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

  // 竖版 3:4 节日海报贺卡（非常适合发抖音/微信朋友圈）
  const W = 1080;
  const H = 1440;
  targetCanvas.width = W;
  targetCanvas.height = H;

  const bg = ctx.createRadialGradient(W * 0.5, H * 0.22, 36, W * 0.5, H * 0.5, H * 0.78);
  bg.addColorStop(0, '#6e2834');
  bg.addColorStop(0.55, '#4b1a24');
  bg.addColorStop(1, '#2b0e15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const pad = 42;
  ctx.strokeStyle = 'rgba(232, 193, 126, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  ctx.strokeStyle = 'rgba(232, 193, 126, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(pad + 11, pad + 11, W - (pad + 11) * 2, H - (pad + 11) * 2);

  ctx.fillStyle = '#e9c382';
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const corners = [
    [pad + 24, pad + 26],
    [W - pad - 24, pad + 26],
    [pad + 24, H - pad - 24],
    [W - pad - 24, H - pad - 24],
  ];
  for (const [cx, cy] of corners) ctx.fillText('✦', cx, cy);

  const frameX = pad + 38;
  const frameY = pad + 42;
  const frameW = W - (pad + 38) * 2;
  const frameH = Math.round(H * 0.69);

  ctx.save();
  ctx.shadowColor = 'rgba(12, 4, 8, 0.55)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#141d1b';
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.restore();

  const srcAspect = sw / Math.max(1, sh);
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
  ctx.moveTo(centerX - 160, divY);
  ctx.lineTo(centerX - 22, divY);
  ctx.moveTo(centerX + 22, divY);
  ctx.lineTo(centerX + 160, divY);
  ctx.stroke();
  ctx.fillStyle = '#e8c17e';
  ctx.font = '18px sans-serif';
  ctx.fillText('✦', centerX, divY);

  const message = (greeting || '').trim() || '圣诞快乐 · 岁岁平安';
  ctx.fillStyle = '#fff3d6';
  const fontSize = message.length > 16 ? 38 : 46;
  ctx.font = `bold ${fontSize}px serif`;
  ctx.fillText(message, centerX, footerTop + footerH * 0.54, frameW - 36);

  const stamp = [title, dateText].filter(Boolean).join('  ·  ');
  ctx.fillStyle = 'rgba(242, 207, 152, 0.76)';
  ctx.font = '20px sans-serif';
  ctx.fillText(stamp, centerX, footerTop + footerH * 0.80);
}

module.exports = { composePhotoCard };
