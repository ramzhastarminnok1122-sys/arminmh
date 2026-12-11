const fs = require('fs');

let css = fs.readFileSync('src/styles.css', 'utf8');

// Header thicker
css = css.replace(/height: 74px;/g, 'height: 90px;');
css = css.replace(/height: 70px;/g, 'height: 85px;');
css += `
.site-header { padding-top: 8px; padding-bottom: 8px; }
@media (max-width: 760px) {
  .site-header { padding-top: 4px; padding-bottom: 4px; }
  .hero-text-glass { padding-top: 100px !important; }
}

/* ZERO DELAY FOR MOBILE */
a, button, input, select, textarea, .btn, .icon-btn, .sd-btn {
  touch-action: manipulation !important;
  -webkit-tap-highlight-color: transparent;
}
`;

// Remove glass backgrounds and borders
css = css.replace(/background: rgba\(5, 13, 36, 0.56\);/g, 'background: transparent;');
css = css.replace(/background: rgba\(5, 13, 36, 0.84\);/g, 'background: transparent;');
css = css.replace(/backdrop-filter: blur\(6px\);/g, 'backdrop-filter: none;');
css = css.replace(/-webkit-backdrop-filter: blur\(6px\);/g, '-webkit-backdrop-filter: none;');
css = css.replace(/border: 1px solid rgba\(255, 255, 255, 0.14\);/g, 'border: none;');
css = css.replace(/box-shadow: 0 20px 50px rgba\(0, 0, 0, 0.38\);/g, 'box-shadow: none;');

css += `
.hero-text-glass h1, .hero-text-glass .hero-sub, .hero-text-glass .hero-badge {
  text-shadow: 0 2px 4px rgba(0,0,0,0.8), 0 4px 12px rgba(0,0,0,0.6);
}
`;
fs.writeFileSync('src/styles.css', css);

let home = fs.readFileSync('src/pages/Home.jsx', 'utf8');
home = home.replace(/import heroVan from '..\/assets\/images\/hero-van.webp';/g, "import heroVan from '../assets/images/hero-main-sign.webp';");
home = home.replace(/object-fit: contain;/g, `object-fit: cover;
              object-position: center;`);
fs.writeFileSync('src/pages/Home.jsx', home);
