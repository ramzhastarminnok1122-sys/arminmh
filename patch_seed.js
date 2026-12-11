const fs = require('fs');

let code = fs.readFileSync('src/lib/seed.js', 'utf8');

// Replace constants
code = code.replace(/const IMG_HERO_MAIN_SIGN = .*/, "const IMG_HERO_MAIN_SIGN = '/assets/images/hero-van.jpg';");
code = code.replace(/const IMG_SLIDE_AZAR_CARPILE = .*/, "const IMG_SLIDE_AZAR_CARPILE = '/assets/images/banner-sale.jpg';");
code = code.replace(/const IMG_SLIDE_GERAN = .*/, "const IMG_SLIDE_GERAN = '/assets/images/banner-install.jpg';");
code = code.replace(/const IMG_OFFER_BANNER_WIDE = .*/, "const IMG_OFFER_BANNER_WIDE = '/assets/images/banner-sale.jpg';");
code = code.replace(/const IMG_OFFER_INSTALL = .*/, "const IMG_OFFER_INSTALL = '/assets/images/offer-1.jpg';");
code = code.replace(/const IMG_OFFER_BOXES = .*/, "const IMG_OFFER_BOXES = '/assets/images/box-60.jpg';");
code = code.replace(/const IMG_OFFER_HEAVY = .*/, "const IMG_OFFER_HEAVY = '/assets/images/box-200.jpg';");
code = code.replace(/const IMG_GAL_STOREFRONT = .*/, "const IMG_GAL_STOREFRONT = '/assets/images/gallery-storefront.jpg';");
code = code.replace(/const IMG_GAL_STACKS = .*/, "const IMG_GAL_STACKS = '/assets/images/gallery-inventory.jpg';");
code = code.replace(/const IMG_GAL_COUNTER = .*/, "const IMG_GAL_COUNTER = '/assets/images/gallery-service.jpg';");
code = code.replace(/const IMG_GAL_HEAVY_BOXES = .*/, "const IMG_GAL_HEAVY_BOXES = '/assets/images/box-100.jpg';");

// Use the distinct boxes for batteries based on amp
code = code.replace(/image: '\/assets\/battery-product\.jpg'/g, (match, offset, str) => {
  // Simple rotation or we just replace them linearly later. We can just randomize them.
  return "image: '/assets/images/box-50.jpg'";
});

fs.writeFileSync('src/lib/seed.js', code);
