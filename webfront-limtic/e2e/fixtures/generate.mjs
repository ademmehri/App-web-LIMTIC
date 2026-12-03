// Génère le jeu de fichiers de test (fictifs) dans e2e/fixtures/out/ :
// - article-fr.pdf : 6 pages, le mot rare « zygomorphique » n'apparaît qu'en page 5 ;
// - article-en.pdf : article en anglais sur un thème proche (recherche par le sens) ;
// - these.pdf : « thèse » courte ;
// - doctorants.csv : import de doctorants fictifs, dont une ligne erronée (CIN de 7 chiffres) ;
// - photo.png : petite image pour les photos et la galerie.
// Usage : node e2e/fixtures/generate.mjs
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

export const MOT_RARE = 'zygomorphique';

async function pdf(file, meta, pages) {
  const doc = await PDFDocument.create();
  doc.setTitle(meta.titre);
  doc.setAuthor(meta.auteurs.join(', '));
  doc.setSubject(meta.resume);
  doc.setKeywords(meta.motsCles);
  doc.setCreationDate(new Date(`${meta.annee}-03-15T10:00:00Z`));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const [i, blocs] of pages.entries()) {
    const page = doc.addPage([595, 842]);
    let y = 790;
    const write = (text, f = font, size = 11) => {
      for (const line of wrap(text, f, size, 495)) {
        page.drawText(line, { x: 50, y, size, font: f, color: rgb(0, 0, 0) });
        y -= size * 1.5;
      }
      y -= 6;
    };
    for (const b of blocs) write(b.text, b.bold ? bold : font, b.size ?? 11);
    page.drawText(String(i + 1), { x: 290, y: 30, size: 9, font });
  }
  writeFileSync(join(out, file), await doc.save());
}

function wrap(text, font, size, width) {
  const lines = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > width && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const firstPage = m => [
  { text: m.titre, bold: true, size: 16 },
  { text: `Auteurs : ${m.auteurs.join(', ')}` },
  { text: `Année : ${m.annee}` },
  { text: `${m.labelResume} : ${m.resume}` },
  { text: `${m.labelMotsCles} : ${m.motsCles.join(', ')}` },
];

const frPara = n => ({
  text: `Section ${n}. Les réseaux de neurones convolutifs permettent de segmenter les images médicales `
    + `avec une précision élevée. Nous étudions l'apprentissage profond appliqué à l'imagerie par résonance `
    + `magnétique, la détection automatique des tumeurs et la quantification de l'incertitude. Les expériences `
    + `menées sur des données anonymisées montrent un gain significatif par rapport aux méthodes classiques. `
    + `Nous discutons enfin des limites liées au volume des données annotées et au coût de calcul.`,
});

const enPara = n => ({
  text: `Section ${n}. Convolutional neural networks achieve accurate segmentation of medical images. `
    + `We study deep learning for magnetic resonance imaging, automatic tumour detection and uncertainty `
    + `estimation. Experiments on anonymised datasets show a clear improvement over classical approaches. `
    + `We finally discuss the limits related to the amount of labelled data and computational cost.`,
});

export const ARTICLE_FR = {
  titre: 'Segmentation des images médicales par apprentissage profond',
  auteurs: ['Amel Testeur', 'Bilel Essai', 'Jean Externe'],
  annee: 2026,
  labelResume: 'Résumé',
  labelMotsCles: 'Mots-clés',
  resume: "Nous proposons une méthode de segmentation des images médicales fondée sur des réseaux de neurones "
    + "convolutifs, évaluée sur des examens d'IRM anonymisés.",
  motsCles: ['apprentissage profond', 'segmentation', 'imagerie médicale', 'IRM'],
};

export const ARTICLE_EN = {
  titre: 'Deep learning for medical image segmentation: an uncertainty-aware approach',
  auteurs: ['Bilel Essai', 'Jane External'],
  annee: 2025,
  labelResume: 'Abstract',
  labelMotsCles: 'Keywords',
  resume: 'We present an uncertainty-aware convolutional network for medical image segmentation, '
    + 'evaluated on anonymised MRI scans.',
  motsCles: ['deep learning', 'segmentation', 'medical imaging', 'MRI'],
};

export const THESE = {
  titre: 'Thèse de test : optimisation des réseaux de capteurs sans fil',
  auteurs: ['Chiraz Doctorante'],
  annee: 2026,
  labelResume: 'Résumé',
  labelMotsCles: 'Mots-clés',
  resume: "Cette thèse fictive étudie l'optimisation énergétique des réseaux de capteurs sans fil.",
  motsCles: ['réseaux de capteurs', 'optimisation', 'énergie'],
};

await pdf('article-fr.pdf', ARTICLE_FR, [
  [...firstPage(ARTICLE_FR), frPara(1)],
  [frPara(2), frPara(3)],
  [frPara(4), frPara(5)],
  [frPara(6), frPara(7)],
  [frPara(8), { text: `Remarque botanique : la symétrie ${MOT_RARE} des fleurs inspire notre schéma d'augmentation des données.` }, frPara(9)],
  [frPara(10), { text: 'Conclusion. Les résultats confirment l\'intérêt de la méthode.' }],
]);

await pdf('article-en.pdf', ARTICLE_EN, [
  [...firstPage(ARTICLE_EN), enPara(1)],
  [enPara(2), enPara(3)],
  [enPara(4), { text: 'Conclusion. Results confirm the benefit of the approach.' }],
]);

await pdf('these.pdf', THESE, [
  [...firstPage(THESE), { text: 'Introduction. Les capteurs sans fil sont contraints en énergie.' }],
  [{ text: 'Chapitre 1. Nous proposons un protocole de routage économe en énergie pour les réseaux de capteurs.' }],
]);

// CSV au format du modèle GET /api/import/doctorants/modele (séparateur « ; »).
// Le CIN de la ligne 4 n'a que 7 chiffres : la ligne doit être rejetée.
const csv = [
  'Prénom;Nom;E-mail;CIN;Sujet de thèse;Directeur(s) de thèse;Co-encadrants;Axe de recherche;Établissement d’inscription;Date de première inscription;Date de soutenance;Mention',
  'Rami;Importe;rami.importe@limtic.test;09900001;Vision embarquée pour drones;Leila Trabelsi;;;ISI, Université de Tunis El Manar;01/10/2025;;',
  'Sarra;Importee;sarra.importee@limtic.test;09900002;Traitement automatique de l’arabe dialectal;Leila Trabelsi;;;ISI, Université de Tunis El Manar;01/10/2025;;',
  'Yosr;Erronee;yosr.erronee@limtic.test;0990003;Ligne volontairement erronée;Leila Trabelsi;;;ISI, Université de Tunis El Manar;01/10/2025;;',
].join('\r\n');
writeFileSync(join(out, 'doctorants.csv'), '﻿' + csv + '\r\n', 'utf8');

// PNG 64×64 uni (photo de profil, galerie).
writeFileSync(join(out, 'photo.png'), png(64, 64, [30, 90, 160]));
writeFileSync(join(out, 'photo2.png'), png(64, 64, [200, 120, 40]));

function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = buf => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

console.log(`Fichiers de test générés dans ${out}`);
