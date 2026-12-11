const fs = require('fs');

let code = fs.readFileSync('src/components/Chatbot.jsx', 'utf8');

const vpnCode = `
  useEffect(() => {
    if (open && !sessionStorage.getItem('chb_vpn_warn')) {
      setTimeout(() => {
        setMsgs(prev => [
          ...prev,
          { role: 'assistant', content: '⚠️ کاربر گرامی، برای تجربه بهتر، روان‌تر، بارگذاری کامل تصاویر و عملکرد صحیح نقشه هوشمند، لطفا VPN (فیلترشکن) خود را خاموش کنید.', actions: [] }
        ]);
        sessionStorage.setItem('chb_vpn_warn', '1');
      }, 1000);
    }
  }, [open]);
`;

code = code.replace("const endRef = useRef(null);", "const endRef = useRef(null);\n" + vpnCode);

fs.writeFileSync('src/components/Chatbot.jsx', code);
