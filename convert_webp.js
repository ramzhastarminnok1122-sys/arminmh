const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const dir = 'src/assets/images/';
const files = fs.readdirSync(dir);

async function run() {
  for (const file of files) {
    if (file.match(/\.(jpg|jpeg|png)$/i) && !file.includes('speed-dial')) {
      const ext = path.extname(file);
      const base = path.basename(file, ext);
      const inPath = path.join(dir, file);
      const outPath = path.join(dir, base + '.webp');
      
      try {
        await sharp(inPath)
          .webp({ quality: 80, effort: 6 })
          .toFile(outPath);
        
        // Remove the original to save space, but only if webp succeeded
        fs.unlinkSync(inPath);
        console.log('Converted', file, '->', base + '.webp');
      } catch (err) {
        console.error('Failed to convert', file, err);
      }
    }
  }
}
run();
