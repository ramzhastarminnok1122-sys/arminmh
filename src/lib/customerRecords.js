export async function persistCustomerRecord(kind, record) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const error = new Error('اتصال اینترنت برقرار نیست؛ هیچ ثبتی انجام نشد.');
    error.code = 'OFFLINE';
    throw error;
  }
  let response;
  try {
    response = await fetch('/api/customer-record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ kind: kind, record: record })
    });
  } catch (error) {
    const offlineError = new Error('ارتباط با سرور برقرار نشد؛ ثبت انجام نشده است. اتصال را بررسی و دوباره تلاش کنید.');
    offlineError.code = 'NETWORK';
    throw offlineError;
  }
  let result = {};
  try { result = await response.json(); } catch (error) {}
  if (!response.ok || !result.ok || !result.record) {
    const saveError = new Error(result.error || 'سرور ثبت پایدار را تأیید نکرد؛ دوباره تلاش کنید.');
    saveError.code = result.code || 'SAVE_FAILED';
    saveError.status = response.status;
    saveError.currentPrice = result.currentPrice;
    saveError.currentTotal = result.currentTotal;
    throw saveError;
  }
  return result.record;
}
