// The technician chooses an enum, never a recipient or free-form SMS. The
// short Kavenegar replacements have no spaces, phone numbers or URLs.
export const reasons = {
  unavailable: { button: 'در دسترس نیستم', label: 'امدادگر در دسترس نیست', sms: 'عدم‌دسترسی' },
  busy: { button: 'در مأموریت دیگری هستم', label: 'امدادگر در مأموریت دیگری است', sms: 'مشغله' },
  distance: { button: 'مسیر برای من دور است', label: 'مسیر برای این امدادگر دور است', sms: 'دوری‌مسیر' },
  vehicle: { button: 'خودرویم خراب است', label: 'خودروی امدادگر خراب است', sms: 'خرابی‌خودرو' }
};
export const diagnoses = ['سالم — مشکلی نداشت', 'تخلیه کامل — قابل شارژ', 'سلول معیوب', 'کاملاً فرسوده — اسقاطی', 'در حال بررسی'];

// Public correlation label only. It never authorizes a read or a write.
export function missionRef(row) {
  return row.code ? 'CHB' + String(row.code).replace(/\D/g,'').slice(0,10) : 'ORD' + String(row.id).replace(/[^0-9a-f]/gi,'').slice(0,10);
}
