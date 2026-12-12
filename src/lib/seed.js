// داده‌های اولیه کسب‌وکار — همه از پنل مدیریت قابل ویرایش هستند
const H = 3600 * 1000, D = 24 * H;
const now = Date.now();

const IMG_HERO_SIGN_DESKTOP = '/assets/images/hero-sign-desktop.webp?v=16';
const IMG_HERO_SIGN_MOBILE = '/assets/images/hero-sign-mobile.webp?v=16';
const IMG_HERO_MAIN_SIGN = '/assets/images/hero-main-sign.webp';
const IMG_SLIDE_NIGHT_RESCUE = '/assets/images/slide-real-night-rescue.webp';
const IMG_SLIDE_MARINE_DOCK = '/assets/images/slide-real-marine-dock.webp';
const IMG_SLIDE_AZAR_CARPILE = '/assets/images/slide-azar-carpile.webp';
const IMG_SLIDE_GERAN = '/assets/images/slide-geran-nakharid.webp';
const IMG_OFFER_BANNER_WIDE = '/assets/images/offer-banner-wide.webp';
const IMG_OFFER_INSTALL = '/assets/images/offer-free-install.webp';
const IMG_OFFER_BOXES = '/assets/images/offer-boxes-lineup.webp';
const IMG_OFFER_HEAVY = '/assets/images/offer-heavy-rimdan.webp';
const IMG_GAL_STOREFRONT = '/assets/images/gallery-storefront.webp';
const IMG_GAL_STACKS = '/assets/images/gallery-warehouse-stacks.webp';
const IMG_GAL_COUNTER = '/assets/images/gallery-counter-shelves.webp';
const IMG_GAL_HEAVY_BOXES = '/assets/images/gallery-heavy-boxes.webp';
const IMG_SPEED_DIAL = '/assets/images/speed-dial-icon.png';

export const ICON_CHOICES = [
  'bolt', 'battery', 'wrench', 'gauge', 'truck', 'anchor', 'search', 'pin',
  'clock', 'shield', 'phone', 'star', 'car', 'tag', 'check'
];

export function seed() {
  return {
    __v: 18,
    // ---------- تنظیمات کسب‌وکار ----------
    settings: {
      brandName: 'امداد باتری ایرانیان',
      brandShort: 'امداد باتری ایرانیان',
      tagline: 'شبانه‌روزی، ارسال و نصب رایگان در چابهار و مرز ریمدان',
      creatorCreditEnabled: true,
      creatorPrefix: 'ساخته شده توسط',
      creatorName: 'آقای آرمین محمدی',
      emergencyPhone: '0937 833 0096',
      whatsapp: '0937 833 0096',
      officePhone: '0937 833 0096',
      instagram: 'emdad_battery_iranian',
      telegram: 'chabahar_battery24',
      address: 'چابهار، کمربندی به سمت منطقه آزاد، بریدگی دوم',
      hours: 'شبانه‌روزی، ۷ روز هفته — حتی تعطیلات',
      status: 'active',
      statusMessage: 'به دلیل حجم بالای درخواست‌ها، زمان اعزام ممکن است کمی بیشتر شود.',
      adminPassword: '123654',
      ownerPw: '123654',
      speedDialIcon: IMG_SPEED_DIAL,
      notify: { ntfyTopic: '', ownerPhone: '', smsEnabled: false },
      aiConfig: {
        enabled: true,
        provider: 'gemini',
        apiKey: '',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gemini-2.5-flash'
      },
      payCard: { number: '6037 9917 4421 0583', holder: 'امداد باتری ایرانیان', bank: 'بانک ملی ایران' },
      limits: { maxActive: 3, maxDaily: 5 },
      deposit: {
        enabled: true,
        amount: 80000,
        note: 'اگر امدادگر به محل شما برسد و کسی حضور نداشته باشد، بیعانه به‌عنوان هزینه وقت تلف‌شده امدادگر برقرار می‌ماند. در غیر این صورت، کامل بابت حق سرویس و ایاب‌وذهاب محاسبه می‌شود.'
      },
      aboutShort: 'امداد باتری شبانه‌روزی ایرانیان (چابهار) همراه همیشگی رانندگان خودروهای سواری، سنگین و شناورها در چابهار، کنارک و مرز ریمدان است؛ با ارسال، نصب و تست دینام رایگان و گارانتی معتبر شرکتی.'
    },

    // ---------- محتوای صفحه اصلی (نسخه ۲: تصویر ثابت تابلوی اصلاح‌شده بدون اسکرول ماشین) ----------
    homeContent: {
      hero: {
        heroMode: 'image', // 'image' | 'scroll' | 'frames'
        frameCount: 36,
        badge: 'پاسخگویی ۲۴ ساعته در چابهار، کنارک و مرز ریمدان',
        title: 'باتری خوابیده؟ ما راه می‌افتیم. ⚡',
        subtitle: 'امداد باتری شبانه‌روزی ایرانیان؛ اعزام فوری تکنسین، ارسال، نصب و تست دیجیتال دینام رایگان و عرضه مستقیم باتری‌های کارپیل (اشجع)، آذر، کومهو و ای‌پلاس با گارانتی معتبر.',
        cta1: 'درخواست امداد فوری',
        cta2: 'مشاهده لیست قیمت باتری‌ها',
        bgDesktop: IMG_HERO_SIGN_DESKTOP,
        bgMobile: IMG_HERO_SIGN_MOBILE,
        overlayColor: '#011542',
        overlayOpacity: 24,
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
          { icon: 'clock', title: 'ارسال و نصب رایگان', desc: 'در سراسر چابهار و مرز ریمدان حتی درب منزل شما' },
          { icon: 'shield', title: 'گارانتی معتبر شرکتی', desc: 'باکس آکبند کارپیل، آذر، کومهو و ای‌پلاس با ضمانت رسمی' },
          { icon: 'phone', title: 'پاسخ مستقیم', desc: 'بدون واسطه؛ ارتباط مستقیم با امدادگر (حمید)' },
          { icon: 'truck', title: 'امداد سنگین تا ۱۵۰ کیلومتر', desc: 'پوشش کامل خودروهای سواری، کامیون، تریلی و شناور' }
        ]
      },
      services: { enabled: true, title: 'خدمات تخصصی ما', desc: 'هر مشکلی که پای باتری و برق خودرو در میان باشد، ما راه‌حلش را داریم — سرپایی، در محل شما.' },
      offers: { enabled: true, title: 'مزایا و ضمانت‌های خرید مستقیم', desc: 'خدمات واقعی و بدون هزینه پنهان؛ ارسال، نصب تخصصی و تست دیجیتال دینام رایگان با گارانتی معتبر شرکتی.' },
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
      { id: 'sv2', icon: 'battery', title: 'تعویض و نصب رایگان باتری در محل', desc: 'باتری آکبند کارپیل، آذر، کومهو و ای‌پلاس با گارانتی معتبر و نصب سرپایی؛ همه در محل شما با ارسال، نصب و تست دینام رایگان.', priceFrom: 0, duration: '۱۵ تا ۳۰ دقیقه', order: 2, active: true },
      { id: 'sv3', icon: 'gauge', title: 'تست سلامت باتری و دینام', desc: 'با دستگاه تستر دیجیتال، وضعیت باتری، دینام و سیستم شارژ را دقیق می‌سنجیم.', priceFrom: 0, duration: '۱۰ دقیقه', order: 3, active: true },
      { id: 'sv4', icon: 'truck', title: 'باتری خودروهای سنگین و تریلی', desc: 'کامیون، تریلی، اتوبوس و ماشین‌آلات سنگین؛ باتری‌های ۹۰ تا ۲۲۵ آمپر در محور چابهار و مرز ریمدان تا شعاع ۱۵۰ کیلومتری.', priceFrom: 0, duration: '۳۰ تا ۴۵ دقیقه', order: 4, active: true },
      { id: 'sv5', icon: 'anchor', title: 'باتری شناور و لنج', desc: 'خدمات تخصصی باتری لنج، قایق و شناورهای صیادی و تجاری اسکله‌های چابهار و کنارک.', priceFrom: 0, duration: 'هماهنگی تلفنی', order: 5, active: true },
      { id: 'sv6', icon: 'search', title: 'چکاپ رایگان پیش از سفر', desc: 'قبل از سفر جاده‌ای، باتری و سیستم برق خودرویتان را رایگان چک می‌کنیم.', priceFrom: 0, duration: '۱۰ دقیقه', order: 6, active: true },
      { id: 'sv7', icon: 'pin', title: 'ارسال فوری درب منزل یا محل کار', desc: 'تک یا چند باتری را از طریق «صندوق باتری» بدون نیاز به ثبت مدل خودرو سفارش دهید تا فوری برایتان ارسال و نصب کنیم.', priceFrom: 0, duration: 'طبق هماهنگی', order: 7, active: true }
    ],

    // ---------- مزایای واقعی و تعهدات خدماتی (بدون هیچ‌گونه تخفیف یا آفر ساختگی) ----------
    offers: [
      {
        id: 'of1',
        title: 'ارسال، نصب تخصصی و تست دیجیتال دینام رایگان در محل',
        desc: 'با تهیه هر باتری سبک یا سنگین از فروشگاه، اعزام تکنسین، نصب استاندارد و تست کامل سلامت دینام و برق خودرو در چابهار و مسیر ریمدان کاملاً رایگان انجام می‌شود.',
        ribbonEnabled: true,
        highlight: 'ارسال و نصب رایگان',
        icon: 'clock',
        perks: ['تست دیجیتال شارژ دینام قبل از تعویض', 'نصب اصولی بدون ریست شدن حافظه ECU', 'اعزام سریع در تمام ساعات شبانه‌روز'],
        code: '',
        discountPercent: 0,
        image: IMG_OFFER_INSTALL,
        oldPrice: null,
        newPrice: null,
        start: now - 2 * D,
        end: now + 365 * D,
        expiresAt: new Date(now + 365 * D).toISOString(),
        active: true
      },
      {
        id: 'of2',
        title: 'تحویل باکس پلمپ تاریخ روز با گارانتی معتبر شرکتی',
        desc: 'عرضه مستقیم باتری‌های ۵۰ تا ۲۲۵ آمپر کارپیل (اشجع)، آذر، کومهو و ای‌پلاس به قیمت مصوب روز، پلمپ کارخانه و همراه با برگه ضمانت رسمی.',
        ribbonEnabled: true,
        highlight: 'اصالت و گارانتی رسمی',
        icon: 'shield',
        perks: ['بازگشایی کارتن پلمپ در حضور مشتری', 'برگه گارانتی معتبر شرکتی و فاکتور رسمی', 'مناسب شرایط اقلیمی گرم و مرطوب چابهار'],
        code: '',
        discountPercent: 0,
        image: IMG_OFFER_BOXES,
        oldPrice: null,
        newPrice: null,
        start: now - 1 * D,
        end: now + 365 * D,
        expiresAt: new Date(now + 365 * D).toISOString(),
        active: true
      },
      {
        id: 'of3',
        title: 'پشتیبانی ناوگان سنگین، تریلی و شناور تا شعاع ۱۵۰ کیلومتر',
        desc: 'تأمین فوری باتری‌های جفتی و سنگین ۹۰، ۱۰۰، ۱۵۰، ۲۰۰ و ۲۲۵ آمپر برای کامیون، کشنده و لنج در محور چابهار، کنارک و مرز ریمدان.',
        ribbonEnabled: true,
        highlight: 'پوشش ۱۵۰ کیلومتری',
        icon: 'truck',
        perks: ['موجودی کامل آمپراژ سنگین ۲۴ ولت و ۱۲ ولت', 'اعزام واحد سیار به پایانه مرزی ریمدان', 'خدمات ویژه اسکله‌های صیادی و تجاری'],
        code: '',
        discountPercent: 0,
        image: IMG_OFFER_HEAVY,
        oldPrice: null,
        newPrice: null,
        start: now - 6 * H,
        end: now + 365 * D,
        expiresAt: new Date(now + 365 * D).toISOString(),
        active: true
      }
    ],

    // ---------- بنر عریض بخش طرح‌های ویژه (فیت ۱۰۰ درصد افقی) ----------
    banners: [
      {
        id: 'bn1',
        title: 'فروش مستقیم انواع باتری سبک و سنگین — ارسال و نصب رایگان',
        subtitle: 'پوشش کامل چابهار، منطقه آزاد، کنارک و مرز ریمدان به همراه تست دیجیتال دینام در محل',
        discount: "",
        imageDesktop: IMG_OFFER_BANNER_WIDE,
        imageMobile: IMG_OFFER_BANNER_WIDE,
        link: '/batteries',
        order: 1,
        active: true
      }
    ],

    // ---------- فروشگاه باتری: ۲۳ مدل با عکس واقعی و تمیز باکس باتری هر آمپر ----------
    batteries: [
      // === برند آذر (AZAR) — ۵۰ تا ۱۵۰ آمپر ===
      { id: 'bt-azar-50', brand: 'آذر باتری', model: 'AZAR ۵۰ آمپر', capacity: 50, cca: 450, type: '', warranty: 14, price: 5350000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰، ماتیز', image: '/assets/images/bat-azar-50.webp', order: 1, active: true },
      { id: 'bt-azar-55', brand: 'آذر باتری', model: 'AZAR ۵۵ آمپر', capacity: 55, cca: 480, type: '', warranty: 14, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، پژو ۲۰۶، ۲۰۷، رانا', image: '/assets/images/bat-azar-55.webp', order: 2, active: true },
      { id: 'bt-azar-60', brand: 'آذر باتری', model: 'AZAR ۶۰ آمپر', capacity: 60, cca: 540, type: '', warranty: 14, price: 6450000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، جک J4، ام‌وی‌ام', image: '/assets/images/bat-azar-60.webp', order: 3, active: true },
      { id: 'bt-azar-66', brand: 'آذر باتری', model: 'AZAR ۶۶ آمپر', capacity: 66, cca: 590, type: '', warranty: 14, price: 7050000, oldPrice: null, stock: 'in', suitable: 'پژو ۴۰۵، پارس، سمند، سورن، دنا، شاهین، تارا', image: '/assets/images/bat-azar-66.webp', order: 4, active: true },
      { id: 'bt-azar-70', brand: 'آذر باتری', model: 'AZAR ۷۰ آمپر', capacity: 70, cca: 630, type: '', warranty: 14, price: 7500000, oldPrice: null, stock: 'in', suitable: 'سمند EF7، دنا پلاس، نیسان وانت، هیوندای، کیا، جک S5', image: '/assets/images/bat-azar-70.webp', order: 5, active: true },
      { id: 'bt-azar-74', brand: 'آذر باتری', model: 'AZAR ۷۴ آمپر', capacity: 74, cca: 680, type: '', warranty: 14, price: 7900000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، زانتیا، شاسی‌بلندها، تویوتا، مزدا', image: '/assets/images/bat-azar-74.webp', order: 6, active: true },
      { id: 'bt-azar-90', brand: 'آذر باتری', model: 'AZAR ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 780, type: '', warranty: 12, price: 9700000, oldPrice: null, stock: 'in', suitable: 'پاترول، لندکروزر، هایلوکس، ون، کامیونت سبک', image: '/assets/images/bat-azar-90.webp', order: 7, active: true },
      { id: 'bt-azar-100', brand: 'آذر باتری', model: 'AZAR ۱۰۰ آمپر سنگین', capacity: 100, cca: 850, type: '', warranty: 12, price: 10750000, oldPrice: null, stock: 'in', suitable: 'خاور، ایسوزو، کامیونت، مینی‌بوس، دیزل ژنراتور', image: '/assets/images/bat-azar-100.webp', order: 8, active: true },
      { id: 'bt-azar-150', brand: 'آذر باتری', model: 'AZAR ۱۵۰ آمپر سنگین', capacity: 150, cca: 1050, type: '', warranty: 12, price: 16500000, oldPrice: null, stock: 'in', suitable: 'کامیون بنز، ولوو، اسکانیا، تریلی، لنج و ماشین‌آلات سنگین', image: '/assets/images/bat-azar-150.webp', order: 9, active: true },

      // === برند کارپیل / اشجع (CARPILE) — ۵۰ تا ۲۲۵ آمپر ===
      { id: 'bt-carpile-50', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۰ آمپر', capacity: 50, cca: 460, type: '', warranty: 15, price: 5850000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، ساینا، ام‌وی‌ام ۱۱۰', image: '/assets/images/bat-carpile-50.webp', order: 10, active: true },
      { id: 'bt-carpile-55', brand: 'کارپیل (اشجع)', model: 'CARPILE ۵۵ آمپر', capacity: 55, cca: 500, type: '', warranty: 15, price: 6450000, oldPrice: null, stock: 'in', suitable: 'پراید، تیبا، کوییک، پژو ۲۰۶، ۲۰۷، رانا', image: '/assets/images/bat-carpile-55.webp', order: 11, active: true },
      { id: 'bt-carpile-60', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۰ آمپر', capacity: 60, cca: 560, type: '', warranty: 15, price: 6950000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، ام‌وی‌ام، جک J4', image: '/assets/images/bat-carpile-60.webp', order: 12, active: true },
      { id: 'bt-carpile-66', brand: 'کارپیل (اشجع)', model: 'CARPILE ۶۶ آمپر', capacity: 66, cca: 610, type: '', warranty: 15, price: 7700000, oldPrice: null, stock: 'in', suitable: 'پژو ۴۰۵، پارس، سمند، سورن، دنا، شاهین، تارا', image: '/assets/images/bat-carpile-66.webp', order: 13, active: true },
      { id: 'bt-carpile-70', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۰ آمپر', capacity: 70, cca: 650, type: '', warranty: 15, price: 8150000, oldPrice: null, stock: 'in', suitable: 'سمند EF7، دنا پلاس، نیسان وانت، هیوندای، کیا، تویوتا', image: '/assets/images/bat-carpile-70.webp', order: 14, active: true },
      { id: 'bt-carpile-74', brand: 'کارپیل (اشجع)', model: 'CARPILE ۷۴ آمپر', capacity: 74, cca: 700, type: '', warranty: 15, price: 8700000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، شاسی‌بلندها، سانتافه، اسپورتیج، پرادو', image: '/assets/images/bat-carpile-74.webp', order: 15, active: true },
      { id: 'bt-carpile-90', brand: 'کارپیل (اشجع)', model: 'CARPILE ۹۰ آمپر نیمه‌سنگین', capacity: 90, cca: 800, type: '', warranty: 12, price: 10500000, oldPrice: null, stock: 'in', suitable: 'لندکروزر، پاترول، هایلوکس، ون، کامیونت سبک', image: '/assets/images/bat-carpile-90.webp', order: 16, active: true },
      { id: 'bt-carpile-100', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۰۰ آمپر سنگین', capacity: 100, cca: 880, type: '', warranty: 12, price: 11750000, oldPrice: null, stock: 'in', suitable: 'خاور، ایسوزو، کامیونت، مینی‌بوس، دیزل ژنراتور', image: '/assets/images/bat-carpile-100.webp', order: 17, active: true },
      { id: 'bt-carpile-150', brand: 'کارپیل (اشجع)', model: 'CARPILE ۱۵۰ آمپر سنگین', capacity: 150, cca: 1100, type: '', warranty: 12, price: 18000000, oldPrice: null, stock: 'in', suitable: 'کامیون، کشنده، اتوبوس، بنز ۱۹۲۴، لنج و شناور', image: '/assets/images/bat-carpile-150.webp', order: 18, active: true },
      { id: 'bt-carpile-200', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۰۰ آمپر فوق‌سنگین', capacity: 200, cca: 1350, type: '', warranty: 12, price: 23500000, oldPrice: null, stock: 'in', suitable: 'تریلی کشنده ولوو، اسکانیا، داف، لودر، بیل مکانیکی و لنج', image: '/assets/images/bat-carpile-200.webp', order: 19, active: true },
      { id: 'bt-carpile-225', brand: 'کارپیل (اشجع)', model: 'CARPILE ۲۲۵ آمپر فوق‌سنگین', capacity: 225, cca: 1500, type: '', warranty: 12, price: 26300000, oldPrice: null, stock: 'in', suitable: 'تریلی‌های فوق‌سنگین، ماشین‌آلات راه‌سازی و معدن، شناور صیادی و ژنراتور صنعتی', image: '/assets/images/bat-carpile-225.webp', order: 20, active: true },

      // === برندهای کومهو (وایا باتری) و ای‌پلاس (دورنا باتری) ===
      { id: 'bt-aplus-60', brand: 'ای‌پلاس (دورنا باتری)', model: 'A-PLUS ۶۰ آمپر', capacity: 60, cca: 550, type: '', warranty: 14, price: 6850000, oldPrice: null, stock: 'in', suitable: 'پژو ۲۰۶، ۲۰۷، رانا، ال۹۰، برلیانس، ام‌وی‌ام، جک', image: '/assets/images/bat-aplus-60.webp', order: 21, active: true },
      { id: 'bt-aplus-74', brand: 'ای‌پلاس (دورنا باتری)', model: 'A-PLUS ۷۴ آمپر', capacity: 74, cca: 690, type: '', warranty: 14, price: 8550000, oldPrice: null, stock: 'in', suitable: 'پژو پارس، سمند، دنا، شاسی‌بلندها، هیوندای، کیا، تویوتا', image: '/assets/images/bat-aplus-74.webp', order: 22, active: true },
      { id: 'bt-kumho-225', brand: 'کومهو (وایا باتری)', model: 'KUMHO Heavy Duty ۲۲۵ آمپر', capacity: 225, cca: 1480, type: '', warranty: 12, price: 26300000, oldPrice: null, stock: 'in', suitable: 'تریلی کشنده، کامیون سنگین، ماشین‌آلات راه‌سازی و معدن، لنج و ژنراتور صنعتی', image: '/assets/images/bat-kumho-225.webp', order: 23, active: true }
    ],
    priceHistory: [],

    // ---------- امدادگران ----------
    technicians: [
      { id: 'tc1', name: 'حمید', phone: '09378330096', zone: 'چابهار، کنارک، منطقه آزاد و مرز ریمدان تا شعاع ۱۵۰ کیلومتری', rating: 4.9, completed: 1812, online: true, color: '#1e6bff', password: '123' }
    ],

    // ---------- مناطق تحت پوشش ----------
    areas: [
      { id: 'ar1', name: 'سراسر شهر چابهار و منطقه آزاد', desc: 'کمربندی منطقه آزاد، بلوار ملت، گلشهر، شهرک بهشتی، شیلات و تمامی محلات شهر بدون محدودیت', eta: '۱۵ تا ۲۵ دقیقه', map: { x: 445, y: 300 }, active: true },
      { id: 'ar2', name: 'کنارک، تیس و اسکله‌ها', desc: 'تیس، کنارک، اسکله شهید بهشتی و کلانتری — امداد خودروهای سبک، سنگین و شناورها', eta: '۲۵ تا ۴۰ دقیقه', map: { x: 320, y: 245 }, active: true },
      { id: 'ar3', name: 'مرز ریمدان، دشتیاری و محورهای تا شعاع ۱۵۰ کیلومتری', desc: 'پوشش ویژه پایانه و مرز ریمدان، جاده نوبندیان، نگور و محورهای ترانزیتی برای خودروهای سواری، کامیون و تریلی', eta: 'اعزام فوری بین‌شهری', map: { x: 580, y: 270 }, active: true }
    ],

    // ---------- نظرات مشتریان ----------
    reviews: [
      { id: 'rv1', name: 'مهدی قنبرزایی', text: 'نیمه‌شب جاده تیس ماشینم روشن نشد. تماس گرفتم، کمتر از نیم‌ساعت امدادگر رسید و باتری نو نصب کرد. دست‌تان درد نکند.', rating: 5, approved: true, featured: true, at: now - 2 * D },
      { id: 'rv2', name: 'زهرا بلوچ', text: 'برای خرید باتری آذر تماس گرفتم؛ مشاوره‌شان صادقانه بود و ارسال و نصب هم کاملاً رایگان درب منزل انجام شد.', rating: 5, approved: true, featured: true, at: now - 5 * D },
      { id: 'rv3', name: 'عبدالرحمن ریک', text: 'مسیر مرز ریمدان تریلی خوابید. باتری ۲۲۵ آمپر سنگین رو سریع رسوندن و همونجا بستن. قیمتشون دقیقاً طبق لیست بود.', rating: 5, approved: true, featured: true, at: now - 9 * D },
      { id: 'rv4', name: 'سعید ملازایی', text: 'تست باتری و دینام رایگان انجام دادند و گفتند باتری هنوز سالم است، لازم به تعویض نیست. این صداقت خیلی کم پیدا می‌شود.', rating: 5, approved: true, featured: false, at: now - 13 * D },
      { id: 'rv5', name: 'مینا دهقان', text: 'ساعت ۵ صبح برای سفر مشکوک بودم؛ تماس تلفنی راهنمایی‌ام کردند و خیلی سریع آمدند دقیق بررسی کردند.', rating: 5, approved: true, featured: false, at: now - 18 * D },
      { id: 'rv6', name: 'حمید نودین', text: 'باتری ۷۴ آمپر سفارش دادم، با فاکتور و برگ گارانتی معتبر تحویل و نصب کردند.', rating: 5, approved: true, featured: false, at: now - 24 * D }
    ],

    // ---------- رسانه ----------
    media: [
      { id: 'md1', type: 'image', url: IMG_GAL_STOREFRONT, title: 'نمای واقعی شعبه مرکزی در کمربندی منطقه آزاد چابهار', at: now - 2 * D },
      { id: 'md2', type: 'image', url: IMG_SLIDE_NIGHT_RESCUE, title: 'تست دیجیتال سلامت باتری و دینام در محل مشتری', at: now - 4 * D },
      { id: 'md3', type: 'image', url: IMG_SLIDE_MARINE_DOCK, title: 'تأمین باتری شناورها و لنج‌های اسکله چابهار و کنارک', at: now - 6 * D },
      { id: 'md4', type: 'image', url: IMG_GAL_STACKS, title: 'موجودی باکس‌های پلمپ کارپیل، آذر، کومهو و ای‌پلاس', at: now - 10 * D }
    ],

    // ---------- سوالات متداول ----------
    faqs: [
      { id: 'fq1', q: 'چقدر طول می‌کشد تا امدادگر برسد؟', a: 'در محدوده شهری چابهار و منطقه آزاد معمولاً بین ۱۵ تا ۲۵ دقیقه. برای تیس، کنارک و مسیر مرز ریمدان نیز در سریع‌ترین زمان ممکن اعزام انجام می‌شود.', category: 'سفارش و اعزام', order: 1, active: true },
      { id: 'fq2', q: 'شبانه‌روزی واقعاً یعنی چه؟ حتی ۳ بامداد؟', a: 'بله. خط امداد ما (۰۹۳۷۸۳۳۰۰۹۶) همیشه پاسخ می‌دهد؛ ۳ بامداد، جمعه‌ها و حتی تعطیلات رسمی.', category: 'سفارش و اعزام', order: 2, active: true },
      { id: 'fq3', q: 'پرداخت و بیعانه حضور چطور محاسبه می‌شود؟', a: 'پرداخت از طریق درگاه امن آنلاین زیبال و یا کارت‌خوان سیار در محل انجام می‌شود. بیعانه ثبت درخواست جهت اطمینان از حضور مشتری در محل و حق سرویس اعزام است.', category: 'پرداخت', order: 3, active: true },
      { id: 'fq4', q: 'باتری‌های شما چه برندی هستند و گارانتی دارند؟', a: 'عرضه مستقیم باتری‌های کارپیل (اشجع)، آذر، کومهو (وایا باتری) و ای‌پلاس (دورنا باتری) از ۵۰ تا ۲۲۵ آمپر با گارانتی معتبر شرکتی هستیم. برگه گارانتی و فاکتور رسمی هنگام نصب تحویل شما می‌شود.', category: 'باتری و گارانتی', order: 4, active: true },
      { id: 'fq5', q: 'آیا ارسال، نصب و تست دینام واقعاً رایگان است؟', a: 'بله، تمامی باتری‌های فروشگاه به همراه ارسال، نصب تخصصی و تست دیجیتال دینام رایگان در چابهار و مرز ریمدان عرضه می‌شوند.', category: 'باتری و گارانتی', order: 5, active: true },
      { id: 'fq6', q: 'اگر مشکل از باتری نبود چه؟', a: 'امدادگر ما قبل از هر کاری باتری و دینام را با دستگاه دیجیتال تست می‌کند. اگر باتری سالم باشد، صادقانه اعلام می‌شود و چیزی که نیاز ندارید به شما فروخته نمی‌شود.', category: 'عمومی', order: 6, active: true },
      { id: 'fq7', q: 'برای کامیون و تریلی در مسیر مرز ریمدان هم ارسال دارید؟', a: 'بله؛ باتری‌های ۹۰، ۱۰۰، ۱۵۰، ۲۰۰ و ۲۲۵ آمپر همیشه موجود است و ارسال باتری سنگین در محور چابهار و مرز ریمدان تا شعاع ۱۵۰ کیلومتری انجام می‌شود.', category: 'عمومی', order: 7, active: true },
      { id: 'fq8', q: 'چطور می‌توانم همزمان چند باتری سفارش بدهم؟', a: 'کافیست در فروشگاه روی دکمه «صندوق باتری» بزنید تا چند باتری مختلف را یکجا جمع کرده و با یک فرم ساده سفارش دهید.', category: 'سفارش و اعزام', order: 8, active: true }
    ],

    // ---------- درخواست‌های امداد نمونه ----------
    requests: [
      {
        id: 'rq1', code: 'CHB-314507', name: 'اکبر سلطان‌زایی', phone: '0915 221 4408', problem: 'باتری خوابیده',
        vehicle: { brand: 'پراید', model: '131', year: '1396' },
        location: { desc: 'جاده تیس، جنب پمپ بنزین', lat: 25.3585, lng: 60.6231, x: 300, y: 230 },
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
        report: { battery: 'آذر AZAR ۵۵ آمپر', oldState: 'سلول معیوب — غیرقابل شارژ', price: 5850000, note: 'باتری تعویض و دینام تست شد؛ شارژدهی سالم.' }
      }
    ],

    orders: [],
    messages: [],

    // ---------- ۲ اسلاید اصلی صفحه اول (۱۰۰ درصد فیت کامل کادر با متون و اعداد اصلاح‌شده) ----------
    // ---------- اسلایدهای مستند و واقع‌بینانه عملیات واقعی امداد باتری ایرانیان ----------
    slides: [
      {
        id: 'sl1',
        image: IMG_SLIDE_NIGHT_RESCUE,
        title: 'عیب‌یابی دقیق، تست دیجیتال دینام و نصب باتری در محل',
        subtitle: 'سلامت باتری و سیستم شارژ دینام پیش از تعویض با دستگاه دیجیتال بررسی می‌شود.',
        badge: 'امداد شبانه‌روزی ۲۴/۷',
        ctaText: 'ثبت درخواست امداد',
        link: '/emergency',
        showText: true,
        fullGraphic: false,
        order: 1,
        active: true
      },
      {
        id: 'sl2',
        image: IMG_OFFER_HEAVY,
        title: 'پشتیبانی تخصصی ناوگان سنگین و تریلی تا مرز ریمدان',
        subtitle: 'ارسال فوری باتری‌های سنگین ۹۰ تا ۲۲۵ آمپر کارپیل و کومهو تا شعاع ۱۵۰ کیلومتر.',
        badge: 'ناوگان سنگین و ترانزیت',
        ctaText: 'مشاهده باتری‌ها',
        link: '/batteries',
        showText: true,
        fullGraphic: false,
        order: 2,
        active: true
      },
      {
        id: 'sl3',
        image: IMG_SLIDE_MARINE_DOCK,
        title: 'تأمین باتری شناورها و لنج‌های صیادی اسکله چابهار و کنارک',
        subtitle: 'باتری‌های قدرتمند تاریخ روز مقاوم در برابر رطوبت و گرما با گارانتی معتبر شرکتی.',
        badge: 'خدمات اسکله و دریانوردی',
        ctaText: 'مشاهده خدمات',
        link: '/services',
        showText: true,
        fullGraphic: false,
        order: 3,
        active: true
      },
      {
        id: 'sl4',
        image: IMG_GAL_STOREFRONT,
        title: 'نمایندگی عرضه مستقیم کارپیل، آذر، کومهو و ای‌پلاس',
        subtitle: 'چابهار، کمربندی به سمت منطقه آزاد، بریدگی دوم — ارسال و نصب رایگان در محل شما.',
        badge: 'شعبه مرکزی',
        ctaText: 'آدرس و تماس مستقیم',
        link: '/contact',
        showText: true,
        fullGraphic: false,
        order: 4,
        active: true
      }
    ],

    // ---------- گالری (هر آیتم عکس کاملاً مجزا و واقعی — بدون تکرار هیچ عکسی از بخش‌های دیگر) ----------
    galleryCats: [
      { id: 'gc1', name: 'نمای فروشگاه و پیشخوان', order: 1 },
      { id: 'gc2', name: 'انبار و باکس‌های پلمپ', order: 2 }
    ],
    galleryItems: [
      { id: 'gi1', catId: 'gc1', image: IMG_GAL_STOREFRONT, title: 'نمای بیرونی فروشگاه مرکزی چابهار — کمربندی منطقه آزاد، بریدگی دوم', at: now - 2 * D },
      { id: 'gi2', catId: 'gc1', image: IMG_GAL_COUNTER, title: 'پیشخوان پذیرش و قفسه‌بندی داخلی امداد باتری ایرانیان', at: now - 5 * D },
      { id: 'gi3', catId: 'gc2', image: IMG_GAL_STACKS, title: 'چیدمان ستونی کارتن‌های پلمپ باتری در ورودی انبار فروشگاه', at: now - 8 * D },
      { id: 'gi4', catId: 'gc2', image: IMG_GAL_HEAVY_BOXES, title: 'موجودی باکس‌های سنگین ۱۵۰ تا ۲۲۵ آمپر آماده اعزام به مسیر ریمدان', at: now - 12 * D }
    ],

    users: [],
    payments: [],

    garage: [
      { id: 'gr1', phone: '09378330096', brand: 'پیکان', model: 'وانت', year: '1385' }
    ]
  };
}
