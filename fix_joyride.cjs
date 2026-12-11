const fs = require('fs');
let code = fs.readFileSync('src/components/TourGuide.jsx', 'utf8');

code = code.replace(
  "import Joyride, { STATUS } from 'react-joyride';",
  "import * as JoyrideModule from 'react-joyride';\nconst Joyride = JoyrideModule.default ? JoyrideModule.default : (JoyrideModule.Joyride || JoyrideModule);\nconst STATUS = JoyrideModule.STATUS;"
);

fs.writeFileSync('src/components/TourGuide.jsx', code);
