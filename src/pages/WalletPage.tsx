import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Clock3,
  Eye,
  EyeOff,
  History,
  LockKeyhole,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatYER } from '@/lib/commission';

type WalletAccount = {
  id?: string;
  available_balance: number;
  pending_balance: number;
  total_earnings: number;
  total_paid: number;
  total_withdrawn: number;
  total_fees: number;
  currency: string;
};

type WalletTransaction = {
  id: string;
  wallet_id: string | null;
  wallet_account_id?: string | null;
  type: string | null;
  amount: number;
  status: string | null;
  reference_id: string | null;
  description: string | null;
  created_at: string;
};

type Withdrawal = {
  id: string;
  amount: number;
  status: string;
  provider: string | null;
  created_at: string;
};

const transactionLabels: Record<string, string> = {
  deposit: 'إيداع مستحقات / رصيد',
  withdrawal: 'دفع / سحب رصيد',
  PAYMENT: 'دفع أجر شفت / خدمة',
  COMMISSION: 'عمولة مِهرة',
  EARNING: 'مستحقات شفت / خدمة',
  PAYOUT: 'طلب سحب',
  REFUND: 'استرداد مبلغ',
  HOLD: 'مبلغ محجوز بالضمان',
  RELEASE: 'تحرير مستحقات الشفت',
  DISPUTE_HOLD: 'مبلغ قيد مراجعة النزاع',
  ADJUSTMENT: 'تسوية إدارية',
};

const withdrawalStatusLabels: Record<string, string> = {
  REQUESTED: 'قيد المراجعة',
  PROCESSING: 'جاري التحويل',
  COMPLETED: 'مكتمل',
  REJECTED: 'مرفوض',
  FAILED: 'فشل التحويل',
};

export default function WalletPage() {
  const { profile, session, loading } = useAuth();
  const navigate = useNavigate();
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [showBalance, setShowBalance] = useState(true);

  const loadWallet = useCallback(async () => {
    if (!profile) return;
    setLoadingWallet(true);

    const userIds = Array.from(
      new Set([profile.auth_user_id, profile.id, session?.user?.id].filter((id): id is string => Boolean(id)))
    );

    const [walletAccountRes, legacyWalletsRes, withdrawalsRes] = await Promise.all([
      supabase
        .from('wallet_accounts')
        .select('id, available_balance, pending_balance, total_earnings, total_paid, total_withdrawn, total_fees, currency')
        .eq('profile_id', profile.id)
        .maybeSingle(),
      supabase
        .from('wallets')
        .select('id, balance')
        .in('user_id', userIds),
      supabase
        .from('withdrawals')
        .select('id, amount, status, provider, created_at')
        .eq('profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const legacyWallets = legacyWalletsRes.data || [];
    const walletIds = legacyWallets.map((w) => w.id).filter(Boolean);

    const txFilters: string[] = [];
    if (walletAccountRes.data?.id) {
      txFilters.push(`wallet_account_id.eq.${walletAccountRes.data.id}`);
    }
    if (walletIds.length > 0) {
      txFilters.push(`wallet_id.in.(${walletIds.join(',')})`);
    }

    let fetchedTransactions: WalletTransaction[] = [];
    if (txFilters.length > 0) {
      const { data: txData } = await supabase
        .from('wallet_transactions')
        .select('id, wallet_id, wallet_account_id, type, amount, status, reference_id, description, created_at')
        .or(txFilters.join(','))
        .order('created_at', { ascending: false })
        .limit(30);

      fetchedTransactions = (txData as WalletTransaction[]) || [];
    }

    if (walletAccountRes.data) {
      setWallet(walletAccountRes.data as WalletAccount);
    } else if (legacyWallets.length > 0) {
      const fallbackBalance = legacyWallets.reduce((sum, w) => sum + Number(w.balance || 0), 0);
      setWallet({
        available_balance: fallbackBalance,
        pending_balance: 0,
        total_earnings: 0,
        total_paid: 0,
        total_withdrawn: 0,
        total_fees: 0,
        currency: 'YER',
      });
    } else {
      setWallet(null);
    }

    setTransactions(fetchedTransactions);
    setWithdrawals((withdrawalsRes.data as Withdrawal[]) || []);
    setLoadingWallet(false);
  }, [profile, session?.user?.id]);

  useEffect(() => {
    if (!loading && !session) navigate('/auth/signin', { state: { from: '/wallet' } });
  }, [loading, navigate, session]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  if (!session || !profile) return null;

  const currency = wallet?.currency === 'YER' ? 'ريال يمني' : wallet?.currency || 'ريال يمني';
  const amount = (value: number | undefined) => `${formatYER(Number(value || 0))} ${currency}`;

  return (
    <div className="pb-24 md:pb-8 overflow-x-hidden" dir="rtl">
      <div className="mx-auto max-w-4xl px-4 py-4 md:py-6">
        <Link
          to="/profile"
          className="mb-4 inline-flex items-center gap-1.5 text-xs md:text-sm font-bold text-slate-500 hover:text-primary-600"
        >
          <ArrowRight size={16} /> العودة إلى الملف الشخصي
        </Link>

        <div className="mb-5 md:mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs md:text-sm font-bold text-primary-600">الحساب المالي • صنعاء</p>
            <h1 className="text-xl md:text-2xl font-black text-slate-800">محفظتي في مِهرة</h1>
            <p className="mt-1 text-xs md:text-sm text-slate-500">
              رصيدك لحجز الشفتات واستلام مستحقات الضيافة داخل مِهرة بأمان.
            </p>
          </div>
          <div className="flex h-11 w-11 md:h-12 md:w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-100 text-primary-700">
            <WalletIcon size={22} />
          </div>
        </div>

        {loadingWallet ? (
          <div className="grid gap-3 md:gap-4 sm:grid-cols-2">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="card h-28 animate-pulse bg-slate-100" />
            ))}
          </div>
        ) : (
          <>
            {/* بطاقة الرصيد بتدرج شعار مِهرة */}
            <div className="relative overflow-hidden mb-5 md:mb-6 rounded-3xl bg-gradient-to-br from-[#414998] via-primary-600 to-[#2d9dcc] p-5 md:p-6 text-white shadow-xl shadow-primary-900/20">
              {/* نقش هندسي زخرفي في الزاوية */}
              <div
                className="pointer-events-none absolute -bottom-10 -left-10 h-44 w-44 rounded-full border-[18px] border-white/10"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-2 -left-2 h-28 w-28 rounded-full border-[10px] border-dashed border-white/15"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/10 blur-2xl"
                aria-hidden="true"
              />

              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs md:text-sm text-white/80 block">الرصيد المتاح • حساب</span>
                  <span className="text-lg md:text-xl font-black text-white mt-0.5 block">{currency}</span>
                </div>

                <div className="flex items-center gap-2 rounded-2xl bg-white/15 backdrop-blur-md px-3 py-1.5 border border-white/20">
                  <img
                    src="/logo.png"
                    alt="مِهرة"
                    className="h-5 w-5 md:h-6 md:w-6 object-contain brightness-0 invert"
                  />
                  <span className="text-xs md:text-sm font-black text-white">مِهرة</span>
                </div>
              </div>

              <div className="relative mt-4 md:mt-5 flex items-center justify-between gap-3">
                <p className="text-2xl md:text-3xl font-black tracking-wide" dir="ltr">
                  {showBalance ? amount(wallet?.available_balance) : '•••••• YER'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowBalance((prev) => !prev)}
                  aria-label={showBalance ? 'إخفاء الرصيد' : 'إظهار الرصيد'}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                >
                  {showBalance ? <Eye size={19} /> : <EyeOff size={19} />}
                </button>
              </div>

              <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5 text-[11px] md:text-xs text-white/85">
                <span>
                  المحجوز بالضمان: {showBalance ? amount(wallet?.pending_balance) : '••••••'}
                </span>
                <span>
                  المسحوب: {showBalance ? amount(wallet?.total_withdrawn) : '••••••'}
                </span>
              </div>
            </div>

            <div className="mb-5 md:mb-6 grid grid-cols-2 gap-2.5 md:gap-3 md:grid-cols-4">
              <div className="card p-3.5 md:p-4">
                <p className="text-[11px] md:text-xs text-slate-400">إجمالي مستحقات الشفتات</p>
                <p className="mt-1.5 md:mt-2 text-base md:text-lg font-black text-success-600">
                  {amount(wallet?.total_earnings)}
                </p>
              </div>
              <div className="card p-3.5 md:p-4">
                <p className="text-[11px] md:text-xs text-slate-400">المبالغ المعلقة بالضمان</p>
                <p className="mt-1.5 md:mt-2 text-base md:text-lg font-black text-orange-600">
                  {amount(wallet?.pending_balance)}
                </p>
              </div>
              <div className="card p-3.5 md:p-4">
                <p className="text-[11px] md:text-xs text-slate-400">إجمالي المدفوعات</p>
                <p className="mt-1.5 md:mt-2 text-base md:text-lg font-black text-primary-600">
                  {amount(wallet?.total_paid)}
                </p>
              </div>
              <div className="card p-3.5 md:p-4">
                <p className="text-[11px] md:text-xs text-slate-400">رسوم مِهرة</p>
                <p className="mt-1.5 md:mt-2 text-base md:text-lg font-black text-slate-700">
                  {amount(wallet?.total_fees)}
                </p>
              </div>
            </div>

            <div className="mb-5 md:mb-6 rounded-2xl border border-orange-100 bg-orange-50 p-4">
              <div className="flex items-start gap-3">
                <LockKeyhole size={20} className="mt-0.5 shrink-0 text-orange-600" />
                <div>
                  <h2 className="text-sm md:text-base font-bold text-orange-800">السحب الإلكتروني قريباً</h2>
                  <p className="mt-1 text-xs md:text-sm leading-relaxed text-orange-700">
                    سيتم تفعيل السحب الفوري عبر المحافظ الإلكترونية المعتمدة في صنعاء فور إتمام الربط التقني. لن يتم تنفيذ أي تحويل خارجي من هذه الصفحة حالياً.
                  </p>
                </div>
              </div>
              <button
                disabled
                className="mt-4 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-orange-200 px-4 py-3 text-xs md:text-sm font-bold text-orange-500"
              >
                <ArrowDownToLine size={18} /> سحب الأموال غير متاح بعد
              </button>
            </div>

            <div className="mb-5 md:mb-6 rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm md:text-base font-bold text-slate-800">قنوات استلام المستحقات في صنعاء</h2>
                  <p className="mt-1 text-xs text-slate-400">اربط محفظة جيب أو حسابك البنكي فور تفعيل التكامل.</p>
                </div>
                <LockKeyhole size={18} className="text-slate-400 shrink-0" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-dashed border-slate-200 p-3.5 md:p-4">
                  <p className="text-sm font-bold text-slate-700">محفظة جيب (Jaib)</p>
                  <p className="mt-1 text-xs text-slate-400">قريباً بعد تفعيل الربط الرسمي</p>
                </div>
                <div className="rounded-xl border border-dashed border-slate-200 p-3.5 md:p-4">
                  <p className="text-sm font-bold text-slate-700">حساب بنكي / محفظة محلية</p>
                  <p className="mt-1 text-xs text-slate-400">قريباً حسب سياسة مِهرة</p>
                </div>
              </div>
            </div>

            {withdrawals.length > 0 && (
              <div className="mb-5 md:mb-6 rounded-2xl border border-slate-200 bg-white p-4 md:p-5">
                <h2 className="mb-3 text-sm md:text-base font-bold text-slate-800">طلبات السحب</h2>
                <div className="space-y-3">
                  {withdrawals.map((withdrawal) => (
                    <div key={withdrawal.id} className="flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-bold text-slate-700">{withdrawal.provider || 'مزود غير محدد'}</p>
                        <p className="text-xs text-slate-400">
                          {new Date(withdrawal.created_at).toLocaleDateString('ar-YE')}
                        </p>
                      </div>
                      <div className="text-left">
                        <p className="font-black text-slate-700">{amount(withdrawal.amount)}</p>
                        <p className="text-xs text-orange-600">
                          {withdrawalStatusLabels[withdrawal.status] || withdrawal.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 md:px-5 py-3.5 md:py-4">
                <History size={19} className="text-primary-600" />
                <h2 className="text-sm md:text-base font-bold text-slate-800">سجل العمليات المالية</h2>
              </div>
              {transactions.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-5 py-12 text-center text-slate-400">
                  <Clock3 size={30} className="text-slate-300" />
                  <p className="text-sm">لا توجد عمليات مالية بعد</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {transactions.map((transaction) => {
                    const txType = transaction.type || '';
                    const isDebit =
                      txType === 'withdrawal' ||
                      txType === 'PAYOUT' ||
                      txType === 'PAYMENT' ||
                      txType === 'COMMISSION' ||
                      transaction.amount < 0;
                    const absAmount = Math.abs(Number(transaction.amount || 0));

                    return (
                      <div key={transaction.id} className="flex items-center justify-between gap-3 px-4 md:px-5 py-3.5 md:py-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs md:text-sm font-bold text-slate-700">
                              {transactionLabels[txType] || txType || 'عملية مالية'}
                            </p>
                            {transaction.status === 'pending' && (
                              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] md:text-[11px] font-bold text-orange-600 shrink-0">
                                معلّق
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] md:text-xs text-slate-400 truncate">
                            {transaction.description || 'عملية مالية في مِهرة'} ·{' '}
                            {new Date(transaction.created_at).toLocaleDateString('ar-YE')}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs md:text-sm font-black ${
                            isDebit ? 'text-slate-700' : 'text-success-600'
                          }`}
                          dir="ltr"
                        >
                          {isDebit ? '-' : '+'}
                          {formatYER(absAmount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}