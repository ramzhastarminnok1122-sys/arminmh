const sharp = require('sharp');
const fs = require('fs');

async function processImages() {
  const inDir = '/tmp/arena-coding-uploads/';
  const outDir = 'src/assets/images/';

  // Hero - needs to be responsive desktop/mobile but user wants one big one. Let's make it 1600x900 (landscape-ish but tall enough for mobile crop).
  if (fs.existsSync(inDir + 'IMG_20261209_034758_603.jpg')) {
    await sharp(inDir + 'IMG_20261209_034758_603.jpg')
      .resize(1600, 900, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 85 })
      .toFile(outDir + 'hero-van.jpg');
    console.log('Processed Hero');
  }

  // Banner 1 - Carpile / Azar
  if (fs.existsSync(inDir + 'IMG_20261209_034410_247.jpg')) {
    await sharp(inDir + 'IMG_20261209_034410_247.jpg')
      .resize(1200, 630, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 85 })
      .toFile(outDir + 'banner-sale.jpg');
    console.log('Processed Banner Sale');
  }

  // Banner 2 - Geran Nakhrid
  if (fs.existsSync(inDir + 'IMG_20261209_034410_122.jpg')) {
    await sharp(inDir + 'IMG_20261209_034410_122.jpg')
      .resize(1200, 630, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 85 })
      .toFile(outDir + 'banner-install.jpg');
    console.log('Processed Banner Install');
  }
}
processImages().catch(console.error);
