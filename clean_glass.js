const fs = require('fs');
let css = fs.readFileSync('src/styles.css', 'utf8');

css = css.replace(/background: rgba\(5, 13, 36, 0.84\);/g, 'background: transparent !important;');
css = css.replace(/background: rgba\(5, 13, 36, 0.56\);/g, 'background: transparent !important;');

fs.writeFileSync('src/styles.css', css);
