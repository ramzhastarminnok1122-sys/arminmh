'use strict';
const BAD_PATTERNS_FA = [
  'بیشعور', 'بی شعور', 'احمق', 'نفهم', 'کثافت', 'حرومزاده', 'حرامزاده', 'دیوث', 'پدرسگ',
  'مادرسگ', 'توله سگ', 'لاشی', 'عوضی', 'آشغال', 'اشغال', 'کلاهبردار', 'دزد', 'جنده',
  'کصکش', 'کسکش', 'کونی', 'کیر', 'کیری', 'کصشر', 'کسشر', 'گایید', 'بگا', 'پفیوز',
  'مادرجنده', 'خارکصه', 'خواهرکصه', 'بی ناموس', 'بیناموس', 'پدرصگ', 'گوه خور', 'گه خور',
  'خفه شو', 'مرتیکه', 'زنیکه', 'بی شرف', 'بیشرف', 'عنتر', 'اسکل', 'پدرسوخته'
];
const BAD_PATTERNS_EN = [
  'koskesh', 'kir', 'kooni', 'jende', 'madarjende', 'binamoos', 'bishoor', 'koloobardar',
  'fuck', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'motherfucker', 'lashi', 'avazi'
];

function normalizeObfuscatedPersian(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF\u0640]/g, '')
    .replace(/ك/g, 'ک')
    .replace(/[يئ]/g, 'ی')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[0۰]/g, 'o')
    .replace(/[@4۴]/g, 'a')
    .replace(/[1!|]/g, 'i')
    .replace(/[$5۵]/g, 's')
    .replace(/[._\-*/\\+,:;~`'"()[\]{}<>|؟?!@#$%^&*=0-9۰-۹\s]+/g, '')
    .replace(/(.)\1{2,}/g, '$1');
}

const SAFE_HARBOUR_RE = /اسکله(?:‌?ها|‌?ای)?/g;

function checkProfanity(text) {
  const raw = String(text || '').trim();
  const sanitizedRaw = raw.replace(SAFE_HARBOUR_RE, ' ');
  const squashed = normalizeObfuscatedPersian(sanitizedRaw);
  for (let i = 0; i < BAD_PATTERNS_FA.length; i++) {
    const cleanW = normalizeObfuscatedPersian(BAD_PATTERNS_FA[i]);
    if (cleanW && squashed.indexOf(cleanW) !== -1) {
      return { clean: false, reason: 'استفاده از الفاظ نامناسب یا توهین‌آمیز' };
    }
  }
  for (let j = 0; j < BAD_PATTERNS_EN.length; j++) {
    if (squashed.indexOf(BAD_PATTERNS_EN[j]) !== -1) {
      return { clean: false, reason: 'استفاده از کلمات نامناسب' };
    }
  }
  if (/https?:\/\/|www\.|\.com|\.ir|t\.me\//i.test(raw)) {
    return { clean: false, reason: 'درج لینک تبلیغاتی در نظرات مجاز نیست' };
  }
  return { clean: true };
}

module.exports = { checkProfanity };
