import sharp from 'sharp';
import path from 'path';

const files = [
  'public/images/questoes/ginecologia/qual-o-diagnostico-mais-provavel-ao-visualizar-a-imagem-abai-01.webp',
  'public/images/questoes/ginecologia/veja-a-imagem-abaixo-a-imagem-mostra-um-cisto-de-retencao-em-01.webp',
  'public/images/questoes/ginecologia/analise-a-imagem-a-seguir-com-uma-tumoracao-com-essas-caract-01.webp'
];

for (const f of files) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let minX = width, maxX = -1, minY = height, maxY = -1;
  let countPos = 0, countNeg = 0;

  // Check where |R - B| >= 3
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels;
      const r = data[idx], g = data[idx+1], b = data[idx+2];
      const rb = r - b;
      if (Math.abs(rb) >= 3) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (rb > 0) countPos++;
        else countNeg++;
      }
    }
  }
  console.log(`\n${path.basename(f)} (${width}x${height}):`);
  console.log(`  |R-B|>=3 bbox: x=[${minX}..${maxX}] (w=${maxX-minX+1}), y=[${minY}..${maxY}] (h=${maxY-minY+1})`);
  console.log(`  R-B >= 3 (warm/salmon/cross): ${countPos} px | B-R >= 3 (cool/blue/brain): ${countNeg} px`);
}
