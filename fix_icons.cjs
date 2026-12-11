const fs = require('fs');
let code = fs.readFileSync('src/components/ui.jsx', 'utf8');

const newIcon = `
  'arrow-up': <path d="M12 19V5m0 0l-6 6m6-6l6 6" />,
  'arrow-right':`;

code = code.replace("'arrow-right':", newIcon);
fs.writeFileSync('src/components/ui.jsx', code);
