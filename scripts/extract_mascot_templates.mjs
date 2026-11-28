import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const TPL_DIR = path.resolve('data/watermark_templates');
if (!fs.existsSync(TPL_DIR)) fs.mkdirSync(TPL_DIR, { recursive: true });

// 1. Download Santa hat example (INEPREVALIDA-2016-MPS-21817)
const hatUrl = 'https://bxedpdmgvgatjdfxgxij.supabase.co/storage/v1/object/public/questoes/revalida/2016/em-1993-a-tuberculose-passou-a-ser-reconhecida-pela-organiza-01.webp';
const hatDest = path.join(TPL_DIR, 'example_hat_21817.webp');

if (!fs.existsSync(hatDest)) {
  const res = await fetch(hatUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(hatDest, buf);
  console.log('Downloaded:', hatDest, buf.length, 'bytes');
}

// Measure R-B bounding box on example_hat_21817.webp (chart has colored lines too, so let's inspect center or subtle R-B)
const { data, info } = await sharp(hatDest).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('example_hat_21817 dimensions:', info.width, 'x', info.height);

// Save amplified (B - R) contrast visualization of both templates to verify!
async function saveContrastImage(srcPath, outPath, cropBox = null) {
  let img = sharp(srcPath).ensureAlpha();
  if (cropBox) img = img.extract(cropBox);
  const { data: px, info: meta } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(meta.width * meta.height);
  for (let i = 0, j = 0; i < px.length; i += meta.channels, j++) {
    // B - R amplified: 0 = strong R>B (cross/hat), 128 = neutral, 255 = strong B>R (brain)
    const br = px[i+2] - px[i];
    const val = Math.max(0, Math.min(255, Math.round(128 + br * 16)));
    out[j] = val;
  }
  await sharp(out, { raw: { width: meta.width, height: meta.height, channels: 1 } }).png().toFile(outPath);
  console.log('Saved contrast map:', outPath, meta.width, 'x', meta.height);
}

// Crop exact no-hat mascot from analise-a-imagem...webp (bbox x=240..403, y=160..287 -> 164x128)
await saveContrastImage(
  'public/images/questoes/ginecologia/analise-a-imagem-a-seguir-com-uma-tumoracao-com-essas-caract-01.webp',
  path.join(TPL_DIR, 'tpl_no_hat_contrast.png'),
  { left: 238, top: 158, width: 168, height: 132 }
);

// Save full contrast map of example_hat_21817.webp to see where the hat mascot sits
await saveContrastImage(hatDest, path.join(TPL_DIR, 'hat_21817_full_contrast.png'));
