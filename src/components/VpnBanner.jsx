import React, { useEffect, useState } from 'react';
import { Icon } from './ui';

const VPN_DISMISS_KEY = 'chb_vpn_notice_dismissed';

export default function VpnBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(VPN_DISMISS_KEY)) return;
    } catch {}

    let cancelled = false;
    const t0 = performance.now();

    fetch('/api/client-info')
      .then((r) => r.json())
      .then((info) => {
        if (cancelled) return;
        const rtt = performance.now() - t0;
        let nonIranTz = false;
        try {
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          if (tz && tz !== 'Asia/Tehran') nonIranTz = true;
        } catch {}

        // نمایش اعلان در صورت تشخیص IP خارجی، منطقه زمانی غیرایران یا تاخیر غیرعادی شبکه (پروکسی/VPN)
        if (info?.vpnLikely || rtt > 2200 || (info?.country === null && nonIranTz && rtt > 900)) {
          setVisible(true);
        }
      })
      .catch(() => {});

    return () => { cancelled = true; };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try { sessionStorage.setItem(VPN_DISMISS_KEY, '1'); } catch {}
  };

  return (
    <div className="vpn-banner" role="status">
      <div className="container vpn-banner-in">
        <span className="vpn-banner-text">
          <Icon name="globe" size={16} />
          <span>برای تجربه بهتر و روان‌تر (به‌ویژه هنگام اتصال به درگاه پرداخت) <b>VPN</b> را خاموش کنید.</span>
        </span>
        <button type="button" className="vpn-banner-close" onClick={dismiss} aria-label="بستن پیام">
          متوجه شدم ✕
        </button>
      </div>
    </div>
  );
}
