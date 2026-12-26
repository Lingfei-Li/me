// From the repo root run npm install --no-save --package-lock=false sharp@0.35.6
// then node scripts/previews.cjs. Commit previews alongside the HTML.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const sharp = require('sharp');

const folder = 'assets/photography/previews';
const gallerySizes = '(max-width: 480px) 88vw, (max-width: 760px) calc(44vw - 8px), min(331px, calc((88vw - 48px) / 3))';
const featuredSizes = '(max-width: 560px) calc(44vw - 3px), (max-width: 760px) calc((88vw - 12px) / 3), min(222px, calc((59.84vw - 44px) / 3))';

async function preview(file, width, square) {
  const { data, info } = await sharp(file).autoOrient()
    .resize(width, square ? width : null, { withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 16);
  const path = folder + '/' + hash + '.webp';
  fs.writeFileSync(path, data);
  return { path, width: info.width, height: info.height };
}

async function update(page, square) {
  const html = fs.readFileSync(page, 'utf8');
  // The anchor always points to the unmodified source, including on subsequent runs.
  const photos = /(<a href="(assets\/photography\/photos\/[^"]+\.jpg)">)<img [^>]*?alt="([^"]*)">/g;
  let output = '', offset = 0;
  for (const match of html.matchAll(photos)) {
    const [, link, source, alt] = match;
    const file = decodeURIComponent(source);
    const [small, large] = await Promise.all((square ? [248, 448] : [384, 704])
      .map(width => preview(file, width, square)));
    const sizes = square ? featuredSizes : gallerySizes;
    const priority = !square && !offset ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    const candidates = small.width === large.width ? '' :
      ` srcset="${small.path} ${small.width}w, ${large.path} ${large.width}w" sizes="${sizes}"`;
    output += html.slice(offset, match.index) + link +
      `<img src="${small.path}"${candidates} width="${large.width}" height="${large.height}" ${priority} decoding="async" alt="${alt}">`;
    offset = match.index + match[0].length;
  }
  if (!offset) throw new Error('No photos found in ' + page);
  fs.writeFileSync(page, output + html.slice(offset));
}

(async () => {
  fs.mkdirSync(folder, { recursive: true });
  await update('index.html', true);
  await update('photography.html', false);
})();
