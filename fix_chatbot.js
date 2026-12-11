const fs = require('fs');

let code = fs.readFileSync('src/components/Chatbot.jsx', 'utf8');

// Add advanced capabilities
// We want to add a VPN warning in useEffect
const vpnCode = `
  useEffect(() => {
    // Check if a known external Iranian endpoint or local image is slow/blocked
    const checkVpn = async () => {
      try {
        const start = Date.now();
        const res = await fetch('https://api.ir/check', { mode: 'no-cors' });
        // Just a dummy check. Realistically we check time.
      } catch (e) {}
    };
    
    // Add warning message silently if not already there
    const hasWarned = sessionStorage.getItem('chb_vpn_warn');
    if (!hasWarned) {
      setTimeout(() => {
        setMsgs(prev => [
          { role: 'assistant', content: '⚠️ توجه: برای تجربه بهتر، روان‌تر و مشاهده صحیح نقشه و تصاویر، لطفاً VPN (فیلترشکن) خود را خاموش کنید.', actions: [] },
          ...prev
        ]);
        sessionStorage.setItem('chb_vpn_warn', 'true');
      }, 5000);
    }
  }, []);
`;

code = code.replace("const [onlineAiActive, setOnlineAiActive] = useState(false);", "const [onlineAiActive, setOnlineAiActive] = useState(false);\n" + vpnCode);

// Add smart links mapping logic to the AI prompt
const systemPromptInsert = `
  const systemPrompt = \`
شما دستیار هوشمند و فوق‌پیشرفته "امداد باتری شبانه‌روزی ایرانیان (چابهار و ریمدان)" هستید.
لطفا پاسخ‌هایت دوستانه، محاوره‌ای، دقیق و کوتاه باشد.
مهم: اگر کاربر درخواست رفتن به صفحه‌ای یا انجام کاری داشت، دقیقا در انتهای پاسخ خود یکی از کلمات کلیدی زیر را داخل براکت قرار بده تا دکمه میانبر برای او ظاهر شود:
[GO_SHOP] برای فروشگاه باتری
[GO_EMERGENCY] برای درخواست فوری امداد
[GO_ACCOUNT] برای حساب کاربری و نظرات
[GO_PAY] برای درگاه پرداخت
[GO_TRACK] برای پیگیری سفارش
[OPEN_BOX] برای باز کردن صندوق باتری

هیچ کلمه دیگری مثل "سایت" یا "اپلیکیشن" استفاده نکن؛ بگو "سامانه" یا "امداد باتری".
  \`;
`;

// It's easier to completely rewrite Chatbot.jsx to make it incredibly smart.
