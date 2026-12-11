const fs = require('fs');
let code = fs.readFileSync('src/pages/Home.jsx', 'utf8');

code = code.replace(/object-fit: cover;/g, `object-fit: cover;
              object-position: center;`);

fs.writeFileSync('src/pages/Home.jsx', code);
