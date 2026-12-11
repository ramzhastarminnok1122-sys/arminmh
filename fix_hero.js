const fs = require('fs');

let css = fs.readFileSync('src/styles.css', 'utf8');
// Fix height of header
css = css.replace(/height: 74px;/g, 'height: 90px;');
css = css.replace(/height: 70px;/g, 'height: 85px;');

// Ensure hero text is transparent
css = css.replace(/background: rgba\(5, 13, 36, 0.56\);/g, 'background: transparent;');
css = css.replace(/background: rgba\(5, 13, 36, 0.84\);/g, 'background: transparent;');
css = css.replace(/backdrop-filter: blur\(6px\);/g, 'backdrop-filter: none;');
css = css.replace(/-webkit-backdrop-filter: blur\(6px\);/g, '-webkit-backdrop-filter: none;');
css = css.replace(/border: 1px solid rgba\(255, 255, 255, 0.14\);/g, 'border: none;');
css = css.replace(/box-shadow: 0 20px 50px rgba\(0, 0, 0, 0.38\);/g, 'box-shadow: none;');

fs.writeFileSync('src/styles.css', css);

let home = fs.readFileSync('src/pages/Home.jsx', 'utf8');
home = home.replace(/object-fit: contain;/g, 'object-fit: cover;');
// For mobile, cover might crop the sides of the billboard. 
// "فیتش کن هم برای گوشی هم برای دکستاپ فیت با کیفیت و خوب بیوفته" -> maybe let's adjust it so it scales properly.
fs.writeFileSync('src/pages/Home.jsx', home);
