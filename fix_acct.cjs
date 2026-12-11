const fs = require('fs');

let code = fs.readFileSync('src/components/SiteLayout.jsx', 'utf8');

// The client mentioned "امدادگر رو از بالا پاک کردی". We need to add back the tech entry link if it was removed, or check where it was.
// The pristine version probably had it. Let's see if it's there.
