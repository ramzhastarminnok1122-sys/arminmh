const fs = require('fs');

let code = fs.readFileSync('src/pages/Track.jsx', 'utf8');

// We want to redesign the input box area (line 120-ish)
const oldWizCard = `          <div className="wiz-card">
            <div style={{ display: 'flex', gap: 10 }}>
              <input className="input" style={{ direction: 'ltr', textAlign: 'left', letterSpacing: 2, fontWeight: 700 }}
                value={q} onChange={(e) => setQ(e.target.value)} placeholder="CHB-123456"
                onKeyDown={(e) => e.key === 'Enter' && q.trim() && nav(\`/track/\${q.trim().toUpperCase()}\`)} />
              <Btn variant="dark" icon="search" onClick={() => q.trim() && nav(\`/track/\${q.trim().toUpperCase()}\`)}>پیگیری</Btn>
            </div>
            {code && !req && (
              <div className="note-box" style={{ marginTop: 16 }}>
                <Icon name="alert" size={17} /> درخواستی با کد <b>{toFa(code)}</b> پیدا نشد. کد را دوباره چک کنید یا با امداد تماس بگیرید.
              </div>
            )}
          </div>`;

const newWizCard = `          <div className="wiz-card track-receipt-card" style={{ padding: '34px', background: 'linear-gradient(145deg, #0f172a, #0a1226)', border: '1px solid #1e293b', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', gap: 10, flexDirection: 'column' }}>
              <label style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '8px' }}>لطفا کد پیگیری (مثل CHB-1234) را وارد کنید:</label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: 1, minWidth: '200px', direction: 'ltr', textAlign: 'left', letterSpacing: 2, fontWeight: 700, fontSize: '1.2rem', padding: '12px 16px', background: '#050b14', border: '1px solid #334155' }}
                  value={q} onChange={(e) => setQ(e.target.value)} placeholder="CHB-123456"
                  onKeyDown={(e) => e.key === 'Enter' && q.trim() && nav(\`/track/\${q.trim().toUpperCase()}\`)} />
                <button type="button" className="btn btn-brand" onClick={() => q.trim() && nav(\`/track/\${q.trim().toUpperCase()}\`)} style={{ padding: '0 32px', fontSize: '1rem' }}>
                  <Icon name="search" size={20} />
                  <span>رهگیری آنی</span>
                </button>
              </div>
            </div>
            {code && !req && (
              <div className="note-box" style={{ marginTop: 24, background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none' }}>
                <Icon name="alert" size={18} /> متاسفانه درخواستی با کد <b>{toFa(code)}</b> یافت نشد. لطفاً کد را با دقت بررسی کنید یا جهت پیگیری با واحد پشتیبانی تماس بگیرید.
              </div>
            )}
          </div>`;

code = code.replace(oldWizCard, newWizCard);
fs.writeFileSync('src/pages/Track.jsx', code);
