/**
 * هيكل تفصيل الرسوم والمستحقات المالية لطلبات الشفتات والخدمات في منصة «مِهرة»
 */
export interface FeeBreakdown {
  service_price: number;
  customer_fee: number;
  provider_fee: number;
  customer_total: number;
  provider_net: number;
  mahra_revenue: number;
}

/**
 * إعدادات العمولات والحدود الدنيا من جدول commission_settings في قاعدة البيانات
 */
export interface CommissionSettings {
  customer_fee_percentage: number;
  provider_fee_percentage: number;
  minimum_customer_fee: number;
  minimum_provider_fee: number;
}

const DEFAULT_SETTINGS: CommissionSettings = {
  customer_fee_percentage: 0,
  provider_fee_percentage: 0,
  minimum_customer_fee: 0,
  minimum_provider_fee: 0,
};

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function toSafeNonNegative(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

/**
 * احتساب أجر الشفت/الخدمة، رسوم المنشأة، رسوم الكادر، وصافي المستحقات بالريال اليمني
 */
export function calculateFees(
  price: number,
  settings?: Partial<CommissionSettings> | null
): FeeBreakdown {
  const safePrice = toSafeNonNegative(price, 0);

  if (safePrice === 0) {
    return {
      service_price: 0,
      customer_fee: 0,
      provider_fee: 0,
      customer_total: 0,
      provider_net: 0,
      mahra_revenue: 0,
    };
  }

  const customerPct = toSafeNonNegative(
    settings?.customer_fee_percentage,
    DEFAULT_SETTINGS.customer_fee_percentage
  );
  const providerPct = toSafeNonNegative(
    settings?.provider_fee_percentage,
    DEFAULT_SETTINGS.provider_fee_percentage
  );
  const minCustomerFee = toSafeNonNegative(
    settings?.minimum_customer_fee,
    DEFAULT_SETTINGS.minimum_customer_fee
  );
  const minProviderFee = toSafeNonNegative(
    settings?.minimum_provider_fee,
    DEFAULT_SETTINGS.minimum_provider_fee
  );

  const rawCustomerFee = safePrice * (customerPct / 100);
  const rawProviderFee = safePrice * (providerPct / 100);

  const customer_fee = roundMoney(Math.max(rawCustomerFee, minCustomerFee));
  const provider_fee = roundMoney(
    Math.min(safePrice, Math.max(rawProviderFee, minProviderFee))
  );

  return {
    service_price: roundMoney(safePrice),
    customer_fee,
    provider_fee,
    customer_total: roundMoney(safePrice + customer_fee),
    provider_net: roundMoney(Math.max(0, safePrice - provider_fee)),
    mahra_revenue: roundMoney(customer_fee + provider_fee),
  };
}

/**
 * تنسيق المبالغ بالريال اليمني (صنعاء)
 */
export function formatYER(amount: number | null | undefined): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return '0';
  return numeric.toLocaleString('ar-YE');
}