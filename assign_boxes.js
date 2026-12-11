const fs = require('fs');

let code = fs.readFileSync('src/lib/seed.js', 'utf8');
const boxes = [
  "'/assets/images/box-50.jpg'",
  "'/assets/images/box-60.jpg'",
  "'/assets/images/box-74.jpg'",
  "'/assets/images/box-100.jpg'",
  "'/assets/images/box-200.jpg'"
];
let i = 0;

code = code.replace(/image: '\/assets\/images\/box-50\.jpg'/g, () => {
  const box = boxes[i % boxes.length];
  i++;
  return "image: " + box;
});

fs.writeFileSync('src/lib/seed.js', code);
