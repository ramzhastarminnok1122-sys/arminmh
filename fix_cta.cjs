const fs = require('fs');
let code = fs.readFileSync('src/components/SiteLayout.jsx', 'utf8');

const oldCta = `<Btn to="/emergency" variant="red" icon="bolt" size="sm" className="header-em-btn">درخواست امداد</Btn>`;
const newCta = `
            <Link to="/tech" className="tech-entry-link" title="ورود تکنسین / همکاران" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)' }}>
              <Icon name="wrench" size={16} />
            </Link>
            <Btn to="/emergency" variant="red" icon="bolt" size="sm" className="header-em-btn">درخواست امداد</Btn>
`;
code = code.replace(oldCta, newCta);
fs.writeFileSync('src/components/SiteLayout.jsx', code);
