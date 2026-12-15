import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../lib/store';
import { Btn, Icon, Badge } from '../components/ui';
import { toFa } from '../lib/utils';

export default function Terms() {
  const { state } = useStore();
  const s = state.settings || {};

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 860 }}>
        <div className="page-head" style={{ textAlign: 'center' }}>
          <span className="kicker">مستند به قانون تجارت الکترونیکی و قانون جرایم رایانه‌ای جمهوری اسلامی ایران</span>
          <h1>قوانین، مقررات و حریم امنیتی سامانه</h1>
          <p style={{ marginInline: 'auto' }}>
            استفاده از خدمات، ثبت سفارش، درخواست امداد و درج دیدگاه در «{s.brandName || 'امداد باتری ایرانیان'}» به منزله مطالعه و پذیرش کامل مفاد حقوقی زیر است.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className="svc-ic" style={{ margin: 0, width: 42, height: 42 }}><Icon name="scale" size={20} /></span>
              <h2 style={{ fontSize: '1.14rem', margin: 0 }}>۱. ضوابط ثبت دیدگاه و ممنوعیت توهین و افترا</h2>
            </div>
            <p style={{ color: 'var(--muted)', lineHeight: 1.9 }}>
              کاربران می‌توانند تجربه واقعی خود از خدمات امداد و خرید باتری را با رعایت ادب و انصاف ثبت نمایند. به استناد <b>مواد ۱۶، ۱۷ و ۱۸ قانون جرایم رایانه‌ای (مصوب ۱۳۸۸)</b> و <b>ماده ۶۰۸ و ۶۹۷ قانون مجازات اسلامی</b>، درج هرگونه فحاشی، الفاظ رکیک (حتی با تغییر نگارش یا علائم فاصله‌گذار)، تهمت، افترا، نشر اکاذیب جهت اضرار به غیر یا تشویش اذهان عمومی جرم محسوب شده و سامانه به صورت خودکار نشانی آی‌پی (IP)، مشخصات فنی مرورگر، شماره تماس و زمان دقیق ارسال را جهت ارائه به مراجع قضایی و پلیس فتا ثبت و نگهداری می‌نماید.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className="svc-ic" style={{ margin: 0, width: 42, height: 42 }}><Icon name="shield" size={20} /></span>
              <h2 style={{ fontSize: '1.14rem', margin: 0 }}>۲. مقابله با درخواست‌های صوری، مزاحمت پیامکی و کلاهبرداری</h2>
            </div>
            <p style={{ color: 'var(--muted)', lineHeight: 1.9 }}>
              ثبت درخواست اعزام امدادگر با آدرس یا شماره جعلی، سوءاستفاده از سامانه پیامکی احراز هویت (OTP)، ارسال رسیدهای جعلی پرداخت و هرگونه تلاش برای اخلال در خدمات‌رسانی شبانه‌روزی به خودروهای در راه مانده، مشمول پیگرد قانونی و مطالبه کامل خسارت مالی و معنوی خواهد بود. مبلغ بیعانه پیش از پرداخت نمایش داده می‌شود. برای درخواست‌های داخل چابهار، زمان تقریبی رانندگی از مغازه ملاک است. برای بیرون شهر و مرز ریمدان مبلغ یکسان است. بیعانه پرداخت‌شده از فاکتور نهایی کسر می‌شود. پرداخت به معنی حرکت امدادگر نیست. پس از پرداخت بیعانه یا سفارش، پاسخ امدادگر در پیگیری یا رسید ثبت می‌شود و ممکن است به شماره ثبت‌شده پیامک شود. اگر امدادگر نپذیرد، پشتیبانی برای جایگزین پیگیری می‌کند. نیازی به پرداخت مجدد نیست.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className="svc-ic" style={{ margin: 0, width: 42, height: 42 }}><Icon name="lock" size={20} /></span>
              <h2 style={{ fontSize: '1.14rem', margin: 0 }}>۳. امنیت سایبری و ممنوعیت نفوذ غیرمجاز</h2>
            </div>
            <p style={{ color: 'var(--muted)', lineHeight: 1.9 }}>
              مطابق <b>مواد ۱ تا ۱۱ قانون جرایم رایانه‌ای</b>، هرگونه تلاش برای دسترسی غیرمجاز به بخش‌های مدیریتی، اسکن امنیتی، ارسال درخواست‌های خودکار رباتیک (Flooding / DDoS) یا دستکاری داده‌ها در لحظه در گزارش‌های امنیتی سرور ثبت گردیده و از طریق مراجع ذی‌صلاح قضایی و پلیس فتای استان سیستان و بلوچستان پیگیری می‌شود.
            </p>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className="svc-ic" style={{ margin: 0, width: 42, height: 42 }}><Icon name="check" size={20} /></span>
              <h2 style={{ fontSize: '1.14rem', margin: 0 }}>۴. حفظ محرمانگی اطلاعات مشتریان و اصالت کالا</h2>
            </div>
            <p style={{ color: 'var(--muted)', lineHeight: 1.9 }}>
              شماره تلفن همراه مشتریان هنگام ثبت دیدگاه یا سفارش کاملاً محرمانه بوده و هرگز برای عموم نمایش داده نمی‌شود. برای ارائهٔ خدمت، شماره و نشانی در اختیار مسئول همان کار قرار می‌گیرد. با انتخاب نقطه روی نقشه یا GPS، برای یافتن نشانی و محاسبه مسیر، مختصات بدون نام یا شماره تلفن به سرویس‌های نقشه و مسیریابی ارسال می‌شود. می‌توانید به‌جای پین، نشانی را بنویسید. تمامی باتری‌های عرضه‌شده در این سامانه آکبند، دارای تاریخ تولید روز و مشمول گارانتی معتبر شرکتی بوده و در محدوده چابهار و مرز ریمدان به همراه ارسال، نصب و تست دیجیتال دینام رایگان تحویل می‌گردند.
            </p>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Badge tone="green">دارای نماد اعتماد الکترونیکی (اینماد)</Badge>
              <Badge tone="brand">پشتیبانی مستقیم: {toFa(s.emergencyPhone || '0937 833 0096')}</Badge>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 26, flexWrap: 'wrap' }}>
          <Btn to="/reviews" variant="primary" icon="star">بازگشت به بخش نظرات</Btn>
          <Link to="/" className="btn btn-ghost">صفحه نخست</Link>
        </div>
      </div>
    </div>
  );
}
