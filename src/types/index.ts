export type AccountType = 'individual' | 'business' | 'provider' | 'client' | 'both';
export type ProviderStatus = 'pending' | 'approved' | 'rejected';
export type ListingStatus = 'pending' | 'published' | 'hidden' | 'rejected';
export type ShiftType = 'morning' | 'evening' | 'full_day' | 'urgent';

export type OrderStatus =
  | 'new'
  | 'pending_payment'
  | 'paid'
  | 'waiting_for_provider'
  | 'accepted'
  | 'in_progress'
  | 'provider_completed'
  | 'awaiting_customer_confirmation'
  | 'completed_by_customer'
  | 'protection_period'
  | 'completed'
  | 'cancelled'
  | 'disputed'
  | 'resolved'
  | 'confirmation_expired'
  | 'refunded';

export type PaymentStatus =
  | 'not_connected'
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded'
  | 'disputed'
  | 'cancelled';

export type CancelledBy = 'client' | 'provider' | 'admin';
export type DisputeStatus =
  | 'open'
  | 'under_review'
  | 'resolved_customer'
  | 'resolved_provider'
  | 'resolved_partial'
  | 'resolved'
  | 'closed';

export interface Profile {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  district?: string | null;
  avatar_url: string | null;
  account_type: AccountType;
  is_admin: boolean;
  is_disabled: boolean;
  is_suspended?: boolean;
  status?: string | null;
  provider_verified: boolean;
  is_verified?: boolean;
  verification_status?: string | null;
  id_front_url?: string | null;
  id_back_url?: string | null;
  provider_status: ProviderStatus;
  bio: string | null;
  skills: string[];
  desired_roles?: string[] | null;
  available_shifts?: ShiftType[] | string[] | null;
  open_to_work?: boolean;
  is_available_now?: boolean;
  experience_years?: number | null;
  commitment_score?: number | null;
  business_name?: string | null;
  business_type?: string | null;
  commercial_reg_url?: string | null;
  provider_earnings: number;
  pending_balance: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  icon_name: string;
  sort_order: number;
  created_at: string;
}

export interface ServiceCatalogItem {
  id: string;
  category_id: string;
  name: string;
  sort_order: number;
}

export interface City {
  id: string;
  name: string;
  sort_order: number;
}

export interface ListingImage {
  id: string;
  listing_id: string;
  image_url: string;
  sort_order: number;
}

export interface Listing {
  id: string;
  provider_id: string;
  category_id: string;
  service_name: string;
  description: string | null;
  price: number;
  experience: string | null;
  city: string;
  district?: string | null;
  shift_type?: ShiftType | string | null;
  status: ListingStatus;
  featured: boolean;
  rating: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
  // Joined fields
  category?: Category;
  provider?: Profile;
  images?: ListingImage[];
}

export interface Dispute {
  id: string;
  order_id: string;
  opened_by: string;
  reason: string;
  details: string;
  evidence_urls?: string[];
  status: DisputeStatus;
  admin_resolution: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface OrderLog {
  id: string;
  order_id: string;
  actor_id?: string | null;
  status_from?: string | null;
  status_to: string;
  title: string;
  description?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  listing_id: string;
  client_id: string;
  provider_id: string;
  status: OrderStatus;
  notes: string | null;
  service_price: number;
  customer_fee: number;
  provider_fee: number;
  customer_total: number;
  customer_commission_rate?: number | null;
  provider_commission_rate?: number | null;
  provider_net: number;
  mahra_revenue: number;
  currency: string;
  payment_status: PaymentStatus;
  payment_id: string | null;
  provider_completed_at: string | null;
  confirmation_deadline: string | null;
  confirmed_at: string | null;
  confirmed_by?: string | null;
  protection_period_start?: string | null;
  protection_period_end?: string | null;
  actual_payout_status?: string;
  cancelled_at: string | null;
  cancelled_by: CancelledBy | null;
  cancel_reason: string | null;
  completion_note: string | null;
  completion_evidence: string[];
  created_at: string;
  updated_at: string;
  // Joined fields
  listing?: Listing;
  client?: Profile;
  provider?: Profile;
  dispute?: Dispute;
  logs?: OrderLog[];
}

export interface Review {
  id: string;
  listing_id: string;
  client_id: string;
  client_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  listing_id: string | null;
  user1_id: string;
  user2_id: string;
  created_at: string;
  updated_at: string;
  // Joined fields
  listing?: Listing;
  user1?: Profile;
  user2?: Profile;
  lastMessage?: Message;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export type NotificationType = 'message' | 'order' | 'order_update' | 'admin_broadcast' | 'system';

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface HomepageSettings {
  id: number;
  hero_title: string;
  hero_description: string;
  hero_image_url: string | null;
  updated_at: string;
}

// الثوابت الجغرافية والتشغيلية الخاصة بمنصة «مِهرة» - صنعاء
export const DEFAULT_CITY = 'صنعاء';

export const SANAA_DISTRICTS: readonly string[] = [
  'حدة',
  'السبعين',
  'التحرير',
  'الصافية',
  'شعوب',
  'معين',
  'الوحدة',
  'الثورة',
  'آزال',
  'بني الحارث',
  'صنعاء القديمة',
  'الستين',
  'الزبيري',
  'عصر',
  'شميلة',
] as const;

export const SHIFT_OPTIONS: { value: ShiftType; label: string; timeHint: string }[] = [
  { value: 'morning', label: 'فترة صباحية', timeHint: '8:00 ص – 4:00 م' },
  { value: 'evening', label: 'فترة مسائية', timeHint: '4:00 م – 12:00 ص' },
  { value: 'full_day', label: 'دوام كامل', timeHint: 'شفت مزدوج' },
  { value: 'urgent', label: 'تغطية طارئة / فوري', timeHint: 'خلال ساعات' },
];

export const HOSPITALITY_ROLES: readonly string[] = [
  'باريستا (Barista)',
  'كاشير ونقاط بيع',
  'طباخ / شيف',
  'مساعد مطبخ',
  'نادل / ويتر (Waiter)',
  'مشرف صالة',
  'تنظيم ونظافة مطاعم',
  'توصيل طلبات',
] as const;

// Static data used for rendering before DB loads
export const CATEGORY_ICONS: Record<string, string> = {
  'باريستا ومشروبات': 'Coffee',
  'المطبخ والطهي': 'ChefHat',
  'الضيافة وخدمة الصالة': 'UtensilsCrossed',
  'الكاشير والاستقبال': 'Calculator',
  'التجهيز والنظافة': 'Sparkles',
  'المطاعم والضيافة': 'UtensilsCrossed',
  'التقنية والرقمية': 'Laptop',
  'الأعمال والإدارة': 'Briefcase',
  'الجمال والعناية': 'Sparkles',
};

export const CATEGORY_COLORS: Record<string, { bg: string; text: string; gradient: string }> = {
  'باريستا ومشروبات': { bg: 'bg-amber-50', text: 'text-amber-800', gradient: 'from-amber-600 to-amber-700' },
  'المطبخ والطهي': { bg: 'bg-orange-50', text: 'text-orange-700', gradient: 'from-orange-500 to-red-600' },
  'الضيافة وخدمة الصالة': { bg: 'bg-emerald-50', text: 'text-emerald-700', gradient: 'from-emerald-500 to-teal-600' },
  'الكاشير والاستقبال': { bg: 'bg-blue-50', text: 'text-blue-700', gradient: 'from-blue-500 to-indigo-600' },
  'التجهيز والنظافة': { bg: 'bg-cyan-50', text: 'text-cyan-700', gradient: 'from-cyan-500 to-sky-600' },
  'المطاعم والضيافة': { bg: 'bg-orange-50', text: 'text-orange-700', gradient: 'from-orange-500 to-orange-600' },
  'التقنية والرقمية': { bg: 'bg-blue-50', text: 'text-blue-700', gradient: 'from-blue-500 to-blue-600' },
  'الأعمال والإدارة': { bg: 'bg-amber-50', text: 'text-amber-700', gradient: 'from-amber-500 to-amber-600' },
  'الجمال والعناية': { bg: 'bg-pink-50', text: 'text-pink-700', gradient: 'from-pink-500 to-pink-600' },
};

export function getCategoryColor(name: string) {
  return CATEGORY_COLORS[name] || { bg: 'bg-orange-50', text: 'text-orange-700', gradient: 'from-orange-500 to-amber-600' };
}