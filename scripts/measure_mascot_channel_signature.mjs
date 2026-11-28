import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const testFiles = [
  'data/imagens_banco_geral/c58d6492_homem-de-85-anos-hipertenso-ha-longa-data-e-revascularizado--01.webp',
  'public/images/questoes/ginecologia/paciente-de-60-anos-de-idade-chega-ao-consultorio-com-queixa-01.webp',
  'public/images/questoes/ginecologia/qual-o-diagnostico-mais-provavel-ao-visualizar-a-imagem-abai-01.webp',
  'public/images/questoes/ginecologia/analise-abaixo-os-graficos-que-apresentam-respectivamente-a--01.webp',
  'public/images/questoes/ginecologia/mulher-51-anos-comparece-a-consulta-ginecologica-na-unidade--01.webp',
  'public/images/questoes/ginecologia/paciente-de-57-anos-assintomatica-sem-historia-familiar-de-c-01.webp',
  'public/images/questoes/ginecologia/veja-a-imagem-abaixo-a-imagem-mostra-um-cisto-de-retencao-em-01.webp',
  'public/images/questoes/ginecologia/analise-a-imagem-a-seguir-com-uma-tumoracao-com-essas-caract-01.webp'
];

for (const f of testFiles) {
  if (!fs.existsSync(f)) {
    console.log(`MISSING: ${f}`);
    continue;
  }
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let posRB = 0, negRB = 0, maxRB = -999, minRB = 999;
  let subtleRB = 0; // 2 <= |R - B| <= 20
  let sumR_B = 0;

  for (let i = 0; i < data.length; i += channels) {
    const r = data[i], g = data[i+1], b = data[i+2];
    const rb = r - b;
    sumR_B += rb;
    if (rb > maxRB) maxRB = rb;
    if (rb < minRB) minRB = rb;
    if (rb >= 2 && rb <= 20) subtleRB++;
    if (rb > 0) posRB++;
    else if (rb < 0) negRB++;
  }
  const totalPx = width * height;
  console.log(`${path.basename(f)} (${width}x${height}): subtle(R-B in 2..20)=${((subtleRB/totalPx)*100).toFixed(2)}%, pos=${((posRB/totalPx)*100).toFixed(1)}%, neg=${((negRB/totalPx)*100).toFixed(1)}%, range=[${minRB}, ${maxRB}]`);
}
