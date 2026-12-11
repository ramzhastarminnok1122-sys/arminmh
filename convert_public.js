const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const dir = 'public/assets/';
if(fs.existsSync(dir)) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file.match(/\.(jpg|jpeg|png)$/i) && !file.includes('speed-dial')) {
      const ext = path.extname(file);
      const base = path.basename(file, ext);
      const inPath = path.join(dir, file);
      const outPath = path.join(dir, base + '.webp');
      
      try {
        sharp(inPath)
          .webp({ quality: 80, effort: 6 })
          .toFile(outPath)
          .then(() => fs.unlinkSync(inPath));
      } catch (err) {}
    }
  }
}
