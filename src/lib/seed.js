// داده‌های اولیه کسب‌وکار — همه از پنل مدیریت قابل ویرایش هستند
const H = 3600 * 1000, D = 24 * H;
const now = Date.now();

const IMG_HERO_SHOP = '/assets/hero-shop.jpg';
const IMG_HERO_MOBILE = '/assets/hero-mobile.webp';
const IMG_BANNER_SALE = '/assets/banner-sale.webp';
const IMG_BANNER_INSTALL = '/assets/banner-install.webp';
const IMG_BAT_LIGHT = '/assets/battery-ai-1.jpg';
const IMG_BAT_HEAVY = '/assets/battery-ai-2.jpg';
const IMG_BAT_MEDIUM = '/assets/battery-ai-3.jpg';
const IMG_TEAM = '/assets/about-team-ZTtwgqZC.jpg';
const IMG_SHOP = '/assets/shop-BQdUX--m.jpg';
const IMG_SPEED_DIAL = '/assets/speed-dial-icon.png';

export const ICON_CHOICES = [
  'bolt', 'battery', 'wrench', 'gauge', 'truck', 'anchor', 'search', 'pin',
  'clock', 'shield', 'phone', 'star', 'car', 'tag', 'check'
];

export function seed() {
  return {
    __v: 4,
    // ---------- تنظیمات کسب‌وکار ----------
    settings: {
      brandName: 'امداد باطری شبانه‌روزی چابهار',
      brandShort: 'امداد باتری چابهار',
      tagline: 'شبانه‌روزی، ارسال و نصب رایگان در محل',
      emergencyPhone: '0937 833 0096',
      whatsapp: '0937 833 0096',
      officePhone: '0937 833 0096',
      instagram: 'emdad_battery_iranian',
      telegram: 'chabahar_battery24',
      address: 'چابهار، کمربندی به سمت منطقه آزاد، بریدگی دوم',
      hours: 'شبانه‌روزی، ۷ روز هفته — حتی تعطیلات',
      status: 'active', // active | limited | offline
      statusMessage: 'به دلیل حجم بالای درخواست‌ها، زمان اعزام ممکن است کمی بیشتر شود.',
      adminPassword: '123654',
      ownerPw: '123654',
      speedDialIcon: IMG_SPEED_DIAL,
      notify: { ntfyTopic: '', ownerPhone: '', smsEnabled: false },
      payCard: { number: '6037 9917 4421 0583', holder: 'امداد باتری چابهار', bank: 'بانک ملی ایران' },
      limits: { maxActive: 3, maxDaily: 5 },
      deposit: {
        enabled: true,
        amount: 80000,
        note: 'اگر امدادگر به محل شما برسد و کسی حضور نداشته باشد، بیعانه به‌عنوان هزینه وقت تلف‌شده امدادگر برقرار می‌ماند. در غیر این صورت، کامل بابت حق سرویس و ایاب‌وذهاب محاسبه می‌شود.'
      },
      aboutShort: 'امداد باتری شبانه‌روزی ایرانیان (چابهار) همراه همیشگی رانندگان خودروهای سواری، سنگین و شناورها در چابهار، کنارک و حومه است؛ با ارسال و نصب رایگان و گارانتی معتبر شرکتی.'
    },

    // ---------- محتوای صفحه اصلی ----------
    homeContent: {
      hero: {
        badge: 'پاسخگویی ۲۴ ساعته در چابهار، کنارک و حومه',
        title: 'باتری خوابیده؟ ما راه می‌افتیم. ⚡',
        subtitle: 'امداد باتری شبانه‌روزی در چابهار؛ اعزام فوری تکنسین، ارسال و نصب رایگان، تست دیجیتال دینام و عرضه مستقیم باتری‌های کارپیل (اشجع) و آذر با گارانتی معتبر.',
        cta1: 'درخواست امداد فوری',
        cta2: 'مشاهده لیست قیمت باتری‌ها',
        bgDesktop: IMG_HERO_SHOP,
        bgMobile: IMG_HERO_MOBILE,
        overlayColor: '#0a1226',
        overlayOpacity: 78,
        overlayBlur: 0
      },
      stats: {
        enabled: true,
        items: [
          { n: '۳٬۸۰۰+', l: 'سرویس موفق' },
          { n: '۴٫۹', l: 'امتیاز رضایت مشتری' },
          { n: '۲۴/۷', l: 'شبانه‌روزی واقعی' },
          { n: '۵۰ تا ۲۲۵', l: 'آمپر سبک و سنگین' }
        ]
      },
      trust: {
        enabled: true,
        items: [
          { icon: 'clock', title: 'ارسال و نصب رایگان', desc: 'در سراسر چابهار و حومه حتی درب منزل شما' },
          { icon: 'shield', title: 'گارانتی معتبر شرکتی', desc: 'باتری‌های آکبند کارپیل (اشجع) و آذر با ضمانت رسمی' },
          { icon: 'phone', title: 'پاسخ مستقیم', desc: 'بدون واسطه؛ ارتباط مستقیم با امدادگر (حمید)' },
          { icon: 'truck', title: 'امداد سنگین تا ۱۵۰ کیلومتر', desc: 'پوشش کامل خودروهای سواری، کامیون، تریلی و شناور' }
        ]
      },
      services: { enabled: true, title: 'خدمات تخصصی ما', desc: 'هر مشکلی که پای باتری و برق خودرو در میان باشد، ما راه‌حلش را داریم — سرپایی، در محل شما.' },
      offers: { enabled: true, title: 'خدمات ویژه و مزایای خرید', desc: 'قبل از خرید باتری، قیمت روز و خدمات رایگان ما را بررسی کنید.' },
      reviews: { enabled: true, title: 'مشتریان چه می‌گویند', desc: 'نظرهای واقعی رانندگانی که نیمه‌شب در جاده یا شهر همراهشان بودیم.' },
      cta: {
        enabled: true,
        title: 'همین حالا امداد بخواهید',
        desc: 'یک تماس یا ثبت فرم آنلاین کافی است؛ بقیه‌اش با ما. واحد سیار امداد بلافاصله راه می‌افتد.',
        btn: 'ثبت درخواست امداد'
      }
    },

    // ---------- خدمات ----------
    services: [
      { id: 'sv1', icon: 'bolt', title: 'راه‌اندازی باتری خوابیده', desc: 'با کابل و دستگاه راه‌اندازی استاندارد، خودروی شما را همان‌جا روشن می‌کنیم — بدون آسیب به ECU و بدون نیاز به یدک‌کش.', priceFrom: 150000, duration: '۱۰ تا ۲۰ دقیقه', order: 1, active: true },
      { id: 'sv2', icon: 'battery', title: 'تعویض و نصب رایگان باتری در محل', desc: 'باتری نو کارپیل (اشجع) و آذر با گارانتی معتبر، نصب سرپایی و تحویل باتری فرسوده؛ همه در محل شما با ارسال و نصب رایگان.', priceFrom: 0, duration: '۱۵ تا ۳۰ دقیقه', order: 2, active: true },
      { id: 'sv3', icon: 'gauge', title: 'تست سلامت باتری و دینام', desc: 'با دستگاه تستر دیجیتال، وضعیت باتری، دینام و سیستم شارژ را دقیق می‌سنجیم.', priceFrom: 0, duration: '۱۰ دقیقه', order: 3, active: true },
      { id: 'sv4', icon: 'truck', title: 'باتری خودروهای سنگین و تریلی', desc: 'کامیون، تریلی، اتوبوس و ماشین‌آلات سنگین؛ باتری‌های ۹۰ تا ۲۲۵ آمپر با ارسال تا شعاع ۱۵۰ کیلومتری.', priceFrom: 0, duration: '۳۰ تا ۴۵ دقیقه', order: 4, active: true },
      { id: 'sv5', icon: 'anchor', title: 'باتری شناور و لنج', desc: 'خدمات تخصصی باتری لنج، قایق و شناورهای صیادی و تجاری اسکله‌های چابهار و کنارک.', priceFrom: 0, duration: 'هماهنگی تلفنی', order: 5, active: true },
      { id: 'sv6', icon: 'search', title: 'چکاپ رایگان پیش از سفر', desc: 'قبل از سفر جاده‌ای، باتری و سیستم برق خودرویتان را رایگان چک می‌کنیم.', priceFrom: 0, duration: '۱۰ دقیقه', order: 6, active: true },
      { id: 'sv7', icon: 'pin', title: 'ارسال فوری درب منزل یا محل کار', desc: 'باتری مورد نیاز خود را بدون الزام به ثبت مشخصات پیچیده سفارش دهید تا فوری برایتان ارسال و نصب کنیم.', priceFrom: 0, duration: 'طبق هماهنگی', order: 7, active: true }
    ],

    // ---------- طرح‌های خدماتی ویژه (بدون کد تخفیف جعلی) ----------
    offers: [
      {
        id: 'of1',
        title: 'ارسال و نصب سرپایی کاملاً رایگان در محل',
        desc: 'با خرید هر باتری نو از فروشگاه (سبک یا سنگین)، هزینه ارسال، نصب تخصصی و تست دیجیتال دینام در چابهار و حومه رایگان است.',
        code: '',
        discountPercent: 0,
        image: IMG_BANNER_SALE,
        oldPrice: null,
        newPrice: 0,
        start: now - 2 * D,
        end: now + 30 * D,
        expiresAt: new Date(now + 30 * D).toISOString(),
        active: true
      },
      {
        id: 'of2',
        title: 'فروش مستقیم باتری‌های کارپیل (اشجع) و آذر به قیمت روز',
        desc: 'عرضه مستقیم باتری‌های ۵۰ تا ۲۲۵ آمپر تاریخ روز کارخانه با گارانتی معتبر شرکتی و تحویل داغی.',
        code: '',
        discountPercent: 0,
        image: IMG_BANNER_INSTALL,
        oldPrice: null,
        newPrice: 5350000,
        start: now - 1 * D,
        end: now + 30 * D,
        expiresAt: new Date(now + 30 * D).toISOString(),
        active: true
      },
      {
        id: 'of3',
        title: 'ارسال باتری سنگین و تریلی تا شعاع ۱۵۰ کیلومتری',
        desc: 'پشتیبانی ویژه ناوگان سنگین، کامیون، تریلی و ماشین‌آلات راه‌سازی در محورهای چابهار، کنارک و جاده‌های اطراف.',
        code: '',
        discountPercent: 0,
        image: IMG_BAT_HEAVY,
        oldPrice: null,
        newPrice: null,
        start: now - 6 * H,
        end: now + 30 * D,
        expiresAt: new Date(now + 30 * D).toISOString(),
        active: true
      }
    ],

    // ---------- بنرهای تبلیغاتی ----------
    banners: [
      {
        id: 'bn1',
        title: 'باتری را گران نخرید — فروش ویژه باتری سواری و تریلی',
        subtitle: 'با خدمات نصب و ارسال رایگان در چابهار و حومه حتی درب منزل + ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری',
        discount: 'ارسال و نصب رایگان',
        imageDesktop: IMG_BANNER_SALE,
        imageMobile: IMG_BANNER_SALE,
        link: '/batteries',
        order: 1,
        active: true
      },
      {
        id: 'bn2',
        title: 'لیست قیمت روز باتری‌های کارپیل (اشجع) و آذر',
        subtitle: 'موجودی کامل از ۵۰ تا ۲۲۵ آمپر با گارانتی معتبر شرکتی — کمربندی به سمت منطقه آزاد، بریدگی دوم',
        discount: '۵۰ تا ۲۲۵ آمپر',
        imageDesktop: IMG_BANNER_INSTALL,
        imageMobile: IMG_BANNER_INSTALL,
        link: '/batteries',
        order: 2,
        active: true
      }
    ],

    // ---------- فروشگاه باتری: لیست دقیق باتری‌های آذر و کارپیل (اشجع) از ۵۰ تا ۲۲۵ آمپر ----------
    batteries: [
      // === برند آذر (AZAR) — ۵۰ تا ۱۵۰ آمپر ===
      { id: 'bt-azar-50', brand: 'آذر باتری', model: 'AZAR ۵۰ آمپر سیلد', capacity: 50, cca: 450, type: 'سیلد (MF)', warranty: 14, price: 5350000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰، ماتیز', image: IMG_BAT_LIGHT, order: 1, active: true },
      { id: 'bt-azar-55', brand: 'آذر باتری', model: 'AZAR ۵۵ آمپر سیلد', capacity: 55, cca: 480, type: 'سیلد (MF)', warranty: 14, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، پژو ۲۰۶، ۲۰۷، رانا', image: IMG_BAT_LIGHT, order: 2, active: true },
      { id: 'bt-azar-60', brand: 'آذر باتری', model: 'AZAR ۶۰ آمپر سیلد', capacity: 60, cca: 540, type: 'سیلد (MF)', warranty: 14, price: 6450000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، جک J4، ام‌وی‌ام', image: IMG_BAT_LIGHT, order: 3, active: true },
      { id: 'bt-azar-66', brand: 'آذر باتری', model: 'AZAR ۶۶ آمپر سیلد', capacity: 66, cca: 590, type: 'سیلد (MF)', warranty: 14, price: 7050000, oldPrice: null, stock: 'in', suitable: 'پژو ۴۰۵، پارس، سمند، سورن، دنا، شاهین، تارا', image: IMG_BAT_MEDIUM, order: 4, active: true },
      { id: 'bt-azar-70', brand: 'آذر باتری', model: 'AZAR ۷۰ آمپر سیلد', capacity: 70, cca: 630, type: 'سیلد (MF)', warranty: 14, price: 7500000, oldPrice: null, stock: 'in', suitable: 'سمند EF7، دنا پلاس، نیسان وانت، هیوندای، کیا، جک S5', image: IMG_BAT_MEDIUM, order: 5, active: true },
      { id: 'bt-azar-74', brand: 'آذر باتری', model: 'AZAR ۷۴ آمپر سیلد', capacity: 74, cca: 680, type: 'سیلد (MF)', warranty: 14, price: 7900000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، زانتیا، شاسی‌بلندها، تویوتا، مزدا', image: IMG_BAT_MEDIUM, order: 6, active: true },
      { id: 'bt-azar-90', brand: 'آذر باتری', model: 'AZAR ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 780, type: 'سیلد (MF)', warranty: 12, price: 9700000, oldPrice: null, stock: 'in', suitable: 'پاترول، لندکروزر، هایلوکس، ون، کامیونت سبک', image: IMG_BAT_HEAVY, order: 7, active: true },
      { id: 'bt-azar-100', brand: 'آذر باتری', model: 'AZAR ۱۰۰ آمپر سنگین', capacity: 100, cca: 850, type: 'سیلد (MF)', warranty: 12, price: 10750000, oldPrice: null, stock: 'in', suitable: 'خاور، ایسوزو، کامیونت، مینی‌بوس، دیزل ژنراتور', image: IMG_BAT_HEAVY, order: 8, active: true },
      { id: 'bt-azar-150', brand: 'آذر باتری', model: 'AZAR ۱۵۰ آمپر سنگین', capacity: 150, cca: 1050, type: 'سیلد (MF)', warranty: 12, price: 16500000, oldPrice: null, stock: 'in', suitable: 'کامیون بنز، ولوو، اسکانیا، تریلی، لنج و ماشین‌آلات سنگین', image: IMG_BAT_HEAVY, order: 9, active: true },

      // === برند کارپیل / اشجع (CARPILE) — ۵۰ تا ۲۲۵ آمپر ===
      { id: 'bt-carpile-50', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۰ آمپر سیلد', capacity: 50, cca: 460, type: 'سیلد (MF)', warranty: 15, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰', image: IMG_BAT_LIGHT, order: 10, active: true },
      { id: 'bt-carpile-55', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۵ آمپر سیلد', capacity: 55, cca: 500, type: 'سیلد (MF)', warranty: 15, price: 6450000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، پژو ۲۰۶، ۲۰۷، رانا', image: IMG_BAT_LIGHT, order: 11, active: true },
      { id: 'bt-carpile-60', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۰ آمپر سیلد', capacity: 60, cca: 560, type: 'سیلد (MF)', warranty: 15, price: 6950000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، ام‌وی‌ام، جک J4', image: IMG_BAT_LIGHT, order: 12, active: true },
      { id: 'bt-carpile-66', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۶ آمپر سیلد', capacity: 66, cca: 610, type: 'سیلد (MF)', warranty: 15, price: 7700000, oldPrice: null, stock: 'in', suitable: 'پژو ۴۰۵، پارس، سمند، سورن، دنا، شاهین، تارا', image: IMG_BAT_MEDIUM, order: 13, active: true },
      { id: 'bt-carpile-70', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۰ آمپر سیلد', capacity: 70, cca: 650, type: 'سیلد (MF)', warranty: 15, price: 8150000, oldPrice: null, stock: 'in', suitable: 'سمند EF7، دنا پلاس، نیسان وانت، هیوندای، کیا، تویوتا', image: IMG_BAT_MEDIUM, order: 14, active: true },
      { id: 'bt-carpile-74', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۴ آمپر سیلد', capacity: 74, cca: 700, type: 'سیلد (MF)', warranty: 15, price: 8700000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، شاسی‌بلندها، سانتافه، اسپورتیج، پرادو', image: IMG_BAT_MEDIUM, order: 15, active: true },
      { id: 'bt-carpile-90', brand: 'کارپیل (اشجع)', model: 'CARPILE ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 800, type: 'سیلد (MF)', warranty: 12, price: 10500000, oldPrice: null, stock: 'in', suitable: 'لندکروزر، پاترول، هایلوکس، ون، کامیونت سبک', image: IMG_BAT_HEAVY, order: 16, active: true },
      { id: 'bt-carpile-100', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۰۰ آمپر سنگین', capacity: 100, cca: 880, type: 'سیلد (MF)', warranty: 12, price: 11750000, oldPrice: null, stock: 'in', suitable: 'خاور، ایسوزو، کامیونت، مینی‌بوس، دیزل ژنراتور', image: IMG_BAT_HEAVY, order: 17, active: true },
      { id: 'bt-carpile-150', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۵۰ آمپر سنگین', capacity: 150, cca: 1100, type: 'سیلد (MF)', warranty: 12, price: 18000000, oldPrice: null, stock: 'in', suitable: 'کامیون، کشنده، اتوبوس، بنز ۱۹۲۴، لنج و شناور', image: IMG_BAT_HEAVY, order: 18, active: true },
      { id: 'bt-carpile-200', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۰۰ آمپر فوق‌سنگین', capacity: 200, cca: 1350, type: 'اسیدی', warranty: 12, price: 23500000, oldPrice: null, stock: 'in', suitable: 'تریلی کشنده ولوو، اسکانیا، داف، لودر، بیل مکانیکی و لنج', image: IMG_BAT_HEAVY, order: 19, active: true },
      { id: 'bt-carpile-225', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۲۵ آمپر فوق‌سنگین', capacity: 225, cca: 1500, type: 'اسیدی', warranty: 12, price: 26300000, oldPrice: null, stock: 'in', suitable: 'تریلی‌های فوق‌سنگین، ماشین‌آلات راه‌سازی و معدن، شناور صیادی و ژنراتور صنعتی', image: IMG_BAT_HEAVY, order: 20, active: true }
    ],
    priceHistory: [],

    // ---------- امدادگران ----------
    technicians: [
      { id: 'tc1', name: 'حمید', phone: '09378330096', zone: 'چابهار، کنارک، منطقه آزاد و حومه تا شعاع ۱۵۰ کیلومتری', rating: 4.9, completed: 1812, online: true, color: '#1e6bff', password: '123' }
    ],

    // ---------- مناطق تحت پوشش ----------
    areas: [
      { id: 'ar1', name: 'سراسر شهر چابهار و منطقه آزاد', desc: 'کمربندی منطقه آزاد، بلوار ملت، گلشهر، شهرک بهشتی، شیلات و تمامی محلات شهر بدون محدودیت', eta: '۱۵ تا ۲۵ دقیقه', map: { x: 445, y: 300 }, active: true },
      { id: 'ar2', name: 'کنارک، تیس و اسکله‌ها', desc: 'تیس، کنارک، اسکله شهید بهشتی و کلانتری — امداد خودروهای سبک، سنگین و شناورها', eta: '۲۵ تا ۴۰ دقیقه', map: { x: 320, y: 245 }, active: true },
      { id: 'ar3', name: 'حومه و محورهای جاده‌ای تا شعاع ۱۵۰ کیلومتری', desc: 'ارسال و نصب تخصصی باتری‌های سواری، کامیون و تریلی در محورهای مواصلاتی اطراف چابهار', eta: 'هماهنگی فوری تلفنی', map: { x: 580, y: 270 }, active: true }
    ],

    // ---------- نظرات مشتریان ----------
    reviews: [
      { id: 'rv1', name: 'مهدی قنبرزایی', text: 'نیمه‌شب جاده تیس ماشینم روشن نشد. تماس گرفتم، کمتر از نیم‌ساعت امدادگر رسید و باتری نو نصب کرد. دست‌تان درد نکند.', rating: 5, approved: true, featured: true, at: now - 2 * D },
      { id: 'rv2', name: 'زهرا بلوچ', text: 'برای خرید باتری آذر تماس گرفتم؛ مشاوره‌شان صادقانه بود و ارسال و نصب هم کاملاً رایگان درب منزل انجام شد.', rating: 5, approved: true, featured: true, at: now - 5 * D },
      { id: 'rv3', name: 'عبدالرحمن ریک', text: 'تریلی وسط جاده خوابید. باتری ۲۰۰ آمپر کارپیل رو سریع رسوندن و همونجا بستن. قیمتشون دقیقاً طبق لیست بود.', rating: 5, approved: true, featured: true, at: now - 9 * D },
      { id: 'rv4', name: 'سعید ملازایی', text: 'تست باتری و دینام رایگان انجام دادند و گفتند باتری هنوز سالم است، لازم به تعویض نیست. این صداقت خیلی کم پیدا می‌شود.', rating: 5, approved: true, featured: false, at: now - 13 * D },
      { id: 'rv5', name: 'مینا دهقان', text: 'ساعت ۵ صبح برای سفر مشکوک بودم؛ تماس تلفنی راهنمایی‌ام کردند و خیلی سریع آمدند دقیق بررسی کردند.', rating: 5, approved: true, featured: false, at: now - 18 * D },
      { id: 'rv6', name: 'حمید نودین', text: 'باتری ۷۴ آمپر کارپیل سفارش دادم، با فاکتور و برگ گارانتی معتبر تحویل و نصب کردند.', rating: 5, approved: true, featured: false, at: now - 24 * D }
    ],

    // ---------- رسانه ----------
    media: [
      { id: 'md1', type: 'image', url: IMG_HERO_SHOP, title: 'فروشگاه مرکزی امداد باتری شبانه‌روزی چابهار — کمربندی منطقه آزاد', at: now - 4 * D },
      { id: 'md2', type: 'image', url: IMG_TEAM, title: 'تست و نصب تخصصی باتری توسط تکنسین مجرب', at: now - 10 * D },
      { id: 'md3', type: 'image', url: IMG_SHOP, title: 'موجودی کامل باتری‌های سبک و سنگین کارپیل و آذر', at: now - 16 * D }
    ],

    // ---------- سوالات متداول ----------
    faqs: [
      { id: 'fq1', q: 'چقدر طول می‌کشد تا امدادگر برسد؟', a: 'در محدوده شهری چابهار و منطقه آزاد معمولاً بین ۱۵ تا ۲۵ دقیقه. برای تیس، کنارک و محورهای اطراف نیز در سریع‌ترین زمان ممکن اعزام انجام می‌شود.', category: 'سفارش و اعزام', order: 1, active: true },
      { id: 'fq2', q: 'شبانه‌روزی واقعاً یعنی چه؟ حتی ۳ بامداد؟', a: 'بله. خط امداد ما (۰۹۳۷۸۳۳۰۰۹۶) همیشه پاسخ می‌دهد؛ ۳ بامداد، جمعه‌ها و حتی تعطیلات رسمی.', category: 'سفارش و اعزام', order: 2, active: true },
      { id: 'fq3', q: 'پرداخت و بیعانه حضور چطور محاسبه می‌شود؟', a: 'پرداخت از طریق درگاه آنلاین زیبال در سایت و یا کارت‌خوان سیار در محل انجام می‌شود. بیعانه ثبت درخواست جهت اطمینان از حضور مشتری در محل و حق سرویس اعزام است.', category: 'پرداخت', order: 3, active: true },
      { id: 'fq4', q: 'باتری‌های شما چه برندی هستند و گارانتی دارند؟', a: 'نمایندگی و عرضه مستقیم باتری‌های کارپیل (اشجع) و آذر از ۵۰ تا ۲۲۵ آمپر با گارانتی معتبر شرکتی هستیم. برگه گارانتی و فاکتور رسمی هنگام نصب تحویل شما می‌شود.', category: 'باتری و گارانتی', order: 4, active: true },
      { id: 'fq5', q: 'آیا قیمت‌ها با تحویل باتری کهنه (داغی) است؟', a: 'بله، تمامی قیمت‌های درج‌شده در لیست فروشگاه با احتساب تحویل باتری فرسوده هم‌آمپر و همراه با ارسال و نصب رایگان در چابهار و حومه است.', category: 'باتری و گارانتی', order: 5, active: true },
      { id: 'fq6', q: 'اگر مشکل از باتری نبود چه؟', a: 'امدادگر ما قبل از هر کاری باتری و دینام را با دستگاه دیجیتال تست می‌کند. اگر باتری سالم باشد، صادقانه اعلام می‌شود و چیزی که نیاز ندارید به شما فروخته نمی‌شود.', category: 'عمومی', order: 6, active: true },
      { id: 'fq7', q: 'برای کامیون، تریلی و خودروهای سنگین خارج از شهر هم ارسال دارید؟', a: 'بله؛ باتری‌های ۹۰، ۱۰۰، ۱۵۰، ۲۰۰ و ۲۲۵ آمپر همیشه موجود است و ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری انجام می‌شود.', category: 'عمومی', order: 7, active: true },
      { id: 'fq8', q: 'آیا برای خرید باتری از فروشگاه حتماً باید مدل ماشین را وارد کنم؟', a: 'خیر! در فروشگاه باتری می‌توانید مستقیماً آمپر و برند دلخواه‌تان را انتخاب و فقط با نام، شماره تماس و آدرس سفارش دهید.', category: 'سفارش و اعزام', order: 8, active: true }
    ],

    // ---------- درخواست‌های امداد نمونه ----------
    requests: [
      {
        id: 'rq1', code: 'CHB-314507', name: 'اکبر سلطان‌زایی', phone: '0915 221 4408', problem: 'باتری خوابیده',
        vehicle: { brand: 'پراید', model: '131', year: '1396' },
        location: { desc: 'جاده تیس، جنب پمپ بنزین', x: 300, y: 230 },
        notes: 'چراغ‌ها روشن می‌شود ولی استارت نمی‌خورد.',
        deposit: { status: 'approved', paid: true, amount: 80000 },
        status: 'done', createdAt: now - 3 * D, enrouteAt: now - 3 * D + 130000, arrivedAt: now - 3 * D + 320000, doneAt: now - 3 * D + 480000,
        technicianId: 'tc1', travel: 190, manualHold: false,
        timeline: [
          { status: 'new', at: now - 3 * D }, { status: 'reviewing', at: now - 3 * D + 40000 },
          { status: 'assigned', at: now - 3 * D + 90000 }, { status: 'enroute', at: now - 3 * D + 130000 },
          { status: 'arrived', at: now - 3 * D + 320000 }, { status: 'done', at: now - 3 * D + 480000 }
        ],
        internalNotes: [{ at: now - 3 * D + 100000, text: 'مشتری عجله دارد برای سفر؛ اولویت اعزام.' }],
        report: { battery: 'آذر AZAR ۵۵ آمپر سیلد', oldState: 'سلول معیوب — غیرقابل شارژ', price: 5850000, note: 'باتری تعویض و دینام تست شد؛ شارژدهی سالم.' }
      }
    ],

    // ---------- سفارش‌های فروشگاه ----------
    orders: [],

    // ---------- پیام‌های تماس با ما ----------
    messages: [],

    // ---------- اسلایدشو صفحه اصلی ----------
    slides: [
      { id: 'sl1', image: IMG_HERO_SHOP, title: 'امداد باتری شبانه‌روزی ایرانیان — چابهار', subtitle: 'ارسال و نصب رایگان انواع باتری سبک و سنگین در سراسر چابهار و حومه', badge: 'شبانه‌روزی ۲۴/۷', link: '/emergency', order: 1, active: true },
      { id: 'sl2', image: IMG_BANNER_SALE, title: 'باتری را گران نخرید! فروش ویژه سواری و تریلی', subtitle: 'ارسال باتری سنگین تا شعاع ۱۵۰ کیلومتری + تست دینام رایگان در محل', badge: 'نصب رایگان', link: '/batteries', order: 2, active: true },
      { id: 'sl3', image: IMG_BANNER_INSTALL, title: 'نمایندگی باتری‌های کارپیل (اشجع) و آذر', subtitle: 'موجودی کامل از ۵۰ تا ۲۲۵ آمپر با گارانتی معتبر شرکتی', badge: '۵۰ تا ۲۲۵ آمپر', link: '/batteries', order: 3, active: true },
      { id: 'sl4', image: IMG_BAT_HEAVY, title: 'تأمین تخصصی باتری کامیون، تریلی و لنج', subtitle: 'باتری‌های ۱۰۰، ۱۵۰، ۲۰۰ و ۲۲۵ آمپر قدرتمند آماده تحویل فوری', badge: 'ناوگان سنگین', link: '/batteries', order: 4, active: true }
    ],

    // ---------- گالری ----------
    galleryCats: [
      { id: 'gc1', name: 'فروشگاه و موجودی', order: 1 },
      { id: 'gc2', name: 'باتری‌های سبک و سنگین', order: 2 },
      { id: 'gc3', name: 'امداد و نصب در محل', order: 3 }
    ],
    galleryItems: [
      { id: 'gi1', catId: 'gc1', image: IMG_HERO_SHOP, title: 'شعبه مرکزی امداد باتری چابهار — کمربندی منطقه آزاد، بریدگی دوم', at: now - 2 * D },
      { id: 'gi2', catId: 'gc2', image: IMG_BANNER_INSTALL, title: 'لیست باتری‌های کارپیل (اشجع) و آذر از ۵۰ تا ۲۲۵ آمپر', at: now - 5 * D },
      { id: 'gi3', catId: 'gc2', image: IMG_BAT_LIGHT, title: 'باتری‌های سیلد اتمی خودروهای سواری با گارانتی معتبر', at: now - 9 * D },
      { id: 'gi4', catId: 'gc2', image: IMG_BAT_HEAVY, title: 'باتری‌های قدرتمند سنگین و فوق‌سنگین مخصوص تریلی و لنج', at: now - 12 * D },
      { id: 'gi5', catId: 'gc3', image: IMG_BANNER_SALE, title: 'ارسال و نصب رایگان در چابهار و حومه حتی درب منزل', at: now - 15 * D },
      { id: 'gi6', catId: 'gc3', image: IMG_TEAM, title: 'تست دیجیتال سلامت باتری و دینام در محل مشتری', at: now - 18 * D }
    ],

    // ---------- مشتریان و پرداخت‌ها ----------
    users: [],
    payments: [],

    garage: [
      { id: 'gr1', phone: '09378330096', brand: 'پیکان', model: 'وانت', year: '1385' }
    ]
  };
}
