import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MapPin, LogOut, Plus, ClipboardList, Star, ShieldCheck, Phone, Briefcase,
  Camera, X, CheckCircle, Loader2, AlertCircle, Wallet as WalletIcon,
  ArrowRightLeft, Edit3, Trash2, RefreshCw, IdCard, Upload, Clock,
  Users, MessageSquare, UserCheck, XCircle, Eye, EyeOff,
  ChevronDown, ChevronLeft, Share2, UserCog, Sparkles, History,
  Headphones, Mail, MessageCircle, ExternalLink
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useStaticData } from '@/hooks/useStaticData';
import {
  DEFAULT_CITY,
  SANAA_DISTRICTS,
  SHIFT_OPTIONS,
  HOSPITALITY_ROLES,
} from '@/types';
import type { Listing, Order, Review } from '@/types';
import { formatYER } from '@/lib/commission';
import ListingCard from '@/components/ListingCard';

type Tab = 'services' | 'jobs' | 'orders' | 'reviews' | 'edit' | 'wallet' | 'support';
type UserListing = Listing & { rejection_reason?: string | null };

const ALL_SANAA_DISTRICTS = Array.from(
  new Set([
    ...SANAA_DISTRICTS,
    'شارع تعز',
    'الستين الجنوبي',
    'الستين الشمالي',
    'الحصبة',
    'بيت بوس',
    'دار سلم',
    'مذبح',
    'شملان',
    'التلفزيون',
    'الجراف',
    'باب اليمن',
  ])
);

const BUSINESS_TYPES = [
  'مطعم',
  'كافيه / مقهى',
  'مخبز / حلويات',
  'فندق / ضيافة',
  'مطبخ سحابي / تموين',
  'أخرى',
];

const JOB_TYPE_LABELS: Record<string, string> = {
  shift: 'نظام ورديات / شفت',
  part_time: 'دوام جزئي (Part-Time)',
  temporary: 'عمل مؤقت / يومي',
  full_time: 'دوام كامل',
};

const SUPPORT_INFO = {
  whatsappNumber: '967781919119',
  email: 'Mihra.yemen@gmail.com',
  instagramHandle: '@Mihra_platfrom',
  instagramUrl: 'https://instagram.com/Mihra_platfrom',
};

// ضغط الصورة وتحويلها إلى ArrayBuffer بصيغة JPEG لتسريع الرفع وتفادي أخطاء Safari iOS
async function prepareImageForUpload(file: File, maxDim = 1280, quality = 0.8): Promise<ArrayBuffer> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          file.arrayBuffer().then(resolve);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          async (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob) {
              resolve(await blob.arrayBuffer());
            } else {
              resolve(await file.arrayBuffer());
            }
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        file.arrayBuffer().then(resolve);
      }
    };

    img.onerror = async () => {
      URL.revokeObjectURL(objectUrl);
      resolve(await file.arrayBuffer());
    };

    img.src = objectUrl;
  });
}

export default function ProfilePage() {
  const { profile, session, loading, signOut, refreshProfile } = useAuth();
  const { categories, services } = useStaticData();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isBusiness = (profile?.account_type as string) === 'business';
  const [openSection, setOpenSection] = useState<Tab | null>(null);
  const [showBalance, setShowBalance] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);
  const [showSocialModal, setShowSocialModal] = useState<boolean>(false);
  const [comingSoonPlatform, setComingSoonPlatform] = useState<string | null>(null);

  // مراجع التمرير الانسيابي والتنقل
  const carouselRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mobileEditSectionRef = useRef<HTMLDivElement>(null);
  const desktopEditSectionRef = useRef<HTMLDivElement>(null);
  const mobileExperienceRef = useRef<HTMLDivElement>(null);
  const desktopExperienceRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  const [myListings, setMyListings] = useState<UserListing[]>([]);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myReviews, setMyReviews] = useState<Review[]>([]);

  // Jobs & Applications State
  const [businessJobs, setBusinessJobs] = useState<any[]>([]);
  const [selectedJobApplicants, setSelectedJobApplicants] = useState<{ jobTitle: string; list: any[] } | null>(null);
  const [myApplications, setMyApplications] = useState<any[]>([]);

  // Wallet State
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [transactions, setTransactions] = useState<any[]>([]);

  // Edit Listing & Resubmit Modal State
  const [editingListing, setEditingListing] = useState<UserListing | null>(null);
  const [editServiceName, setEditServiceName] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editServiceCity, setEditServiceCity] = useState(DEFAULT_CITY);
  const [editDescription, setEditDescription] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editExperience, setEditExperience] = useState('');
  const [savingListing, setSavingListing] = useState(false);
  const [listingEditError, setListingEditError] = useState<string | null>(null);

  // Edit Profile, Business & Job-Seeker form state
  const [editName, setEditName] = useState('');
  const [editBusinessName, setEditBusinessName] = useState('');
  const [editBusinessType, setEditBusinessType] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState(DEFAULT_CITY);
  const [editDistrict, setEditDistrict] = useState('');
  const [editCustomDistrict, setEditCustomDistrict] = useState('');
  const [editExperienceYears, setEditExperienceYears] = useState<number>(0);
  const [isAvailableNow, setIsAvailableNow] = useState<boolean>(true);
  const [openToWork, setOpenToWork] = useState<boolean>(true);
  const [desiredRoles, setDesiredRoles] = useState<string[]>([]);
  const [availableShifts, setAvailableShifts] = useState<string[]>([]);
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Identity Verification State
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState(false);
  const [idMessage, setIdMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!loading && !session) {
      navigate('/auth/signin', { state: { from: '/profile' } });
    }
  }, [session, loading, navigate]);

  // فتح قسم الخبرة أو التعديل تلقائياً عند القدوم من رابط ?focus=experience أو ?tab=edit
  useEffect(() => {
    if (!profile) return;
    const focusParam = searchParams.get('focus');
    const tabParam = searchParams.get('tab') as Tab | null;

    if (focusParam === 'experience') {
      setOpenSection('edit');
      setOpenToWork(true);
      setTimeout(() => {
        const target =
          window.innerWidth >= 768
            ? desktopExperienceRef.current || desktopEditSectionRef.current
            : mobileExperienceRef.current || mobileEditSectionRef.current;
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      setSearchParams({}, { replace: true });
    } else if (tabParam && ['services', 'jobs', 'orders', 'reviews', 'edit', 'wallet', 'support'].includes(tabParam)) {
      setOpenSection(tabParam);
      setSearchParams({}, { replace: true });
    }
  }, [profile, searchParams, setSearchParams]);

  const fetchUserData = useCallback(async () => {
    if (!profile) return;
    const [listRes, orderRes] = await Promise.all([
      supabase
        .from('listings')
        .select('*, category:categories(*), images:listing_images(*)')
        .eq('provider_id', profile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('orders')
        .select('*, listing:listings(*, category:categories(*))')
        .or(`client_id.eq.${profile.id},provider_id.eq.${profile.id}`)
        .order('created_at', { ascending: false }),
    ]);

    const listingsWithProvider = ((listRes.data as UserListing[]) || []).map((item) => ({
      ...item,
      provider: profile,
    }));
    setMyListings(listingsWithProvider);

    const rawOrders = (orderRes.data as Order[]) || [];
    const profileIds = new Set<string>();
    rawOrders.forEach((o) => {
      if (o.client_id) profileIds.add(o.client_id);
      if (o.provider_id) profileIds.add(o.provider_id);
    });

    const isBiz = (profile.account_type as string) === 'business';
    let rawJobs: any[] = [];
    let rawApps: any[] = [];

    if (isBiz) {
      const { data: jobsData } = await supabase
        .from('jobs')
        .select('*, applications:job_applications(*)')
        .eq('business_id', profile.id)
        .order('created_at', { ascending: false });
      rawJobs = jobsData || [];
      rawJobs.forEach((job) => {
        (job.applications || []).forEach((app: any) => {
          if (app.applicant_id) profileIds.add(app.applicant_id);
        });
      });
    } else {
      const { data: appsData } = await supabase
        .from('job_applications')
        .select('*, job:jobs(id, title, job_type, city, district, shift_dates, business_id)')
        .eq('applicant_id', profile.id)
        .order('created_at', { ascending: false });
      rawApps = appsData || [];
      rawApps.forEach((app) => {
        if (app.job?.business_id) profileIds.add(app.job.business_id);
      });
    }

    const profilesMap = new Map<string, any>();
    profilesMap.set(profile.id, profile);

    const externalIds = Array.from(profileIds).filter((id) => id !== profile.id);
    if (externalIds.length > 0) {
      const { data: pubProfiles } = await supabase
        .from('public_profiles')
        .select('*')
        .in('id', externalIds);
      (pubProfiles || []).forEach((p: any) => profilesMap.set(p.id, p));
    }

    setMyOrders(
      rawOrders.map((o) => ({
        ...o,
        client: profilesMap.get(o.client_id) || null,
        provider: profilesMap.get(o.provider_id) || null,
      })) as Order[]
    );

    if (isBiz) {
      setBusinessJobs(
        rawJobs.map((job) => ({
          ...job,
          applications: (job.applications || []).map((app: any) => ({
            ...app,
            applicant: profilesMap.get(app.applicant_id) || null,
          })),
        }))
      );
    } else {
      setMyApplications(
        rawApps.map((app) => ({
          ...app,
          job: app.job
            ? {
                ...app.job,
                business: profilesMap.get(app.job.business_id) || null,
              }
            : null,
        }))
      );
    }

    const candidateIds = Array.from(
      new Set([session?.user?.id, profile.id].filter((v): v is string => Boolean(v)))
    );

    const [{ data: accData }, { data: wData }] = await Promise.all([
      candidateIds.length > 0
        ? supabase
            .from('wallet_accounts')
            .select('id, available_balance, pending_balance')
            .in('profile_id', candidateIds)
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      candidateIds.length > 0
        ? supabase
            .from('wallets')
            .select('id, balance')
            .in('user_id', candidateIds)
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (accData) {
      setWalletBalance(Number(accData.available_balance || 0));
    } else if (wData) {
      setWalletBalance(Number(wData.balance || 0));
    } else {
      setWalletBalance(0);
    }

    const txFilters: string[] = [];
    if (accData?.id) txFilters.push(`wallet_account_id.eq.${accData.id}`);
    if (wData?.id) txFilters.push(`wallet_id.eq.${wData.id}`);

    if (txFilters.length > 0) {
      const { data: tData } = await supabase
        .from('wallet_transactions')
        .select('*')
        .or(txFilters.join(','))
        .order('created_at', { ascending: false });
      setTransactions(tData || []);
    } else {
      setTransactions([]);
    }

    if (listingsWithProvider.length > 0) {
      const listingIds = listingsWithProvider.map((l) => l.id);
      const revRes = await supabase
        .from('reviews')
        .select('*')
        .in('listing_id', listingIds)
        .order('created_at', { ascending: false });
      setMyReviews((revRes.data as Review[]) || []);
    }
  }, [profile, session?.user?.id]);

  useEffect(() => {
    if (!profile) return;
    const p = profile as any;
    setEditName(profile.full_name || '');
    setEditBusinessName(p.business_name || '');
    setEditBusinessType(p.business_type || '');
    setEditPhone(profile.phone || '');
    setEditCity(DEFAULT_CITY);

    const savedDistrict = String(p.district || '').trim();
    if (!savedDistrict) {
      setEditDistrict('');
      setEditCustomDistrict('');
    } else if (ALL_SANAA_DISTRICTS.includes(savedDistrict)) {
      setEditDistrict(savedDistrict);
      setEditCustomDistrict('');
    } else {
      setEditDistrict('أخرى');
      setEditCustomDistrict(savedDistrict);
    }

    setEditExperienceYears(Number(p.experience_years || 0));
    setIsAvailableNow(p.is_available_now !== false);
    setOpenToWork(p.open_to_work !== false);
    setDesiredRoles(Array.isArray(p.desired_roles) ? p.desired_roles : []);
    setAvailableShifts(Array.isArray(p.available_shifts) ? p.available_shifts : []);
    setEditBio(profile.bio || '');
    setEditAvatar(profile.avatar_url);
    setAvatarFile(null);

    fetchUserData();
  }, [profile, fetchUserData]);

  const toggleShift = (shiftId: string) => {
    setAvailableShifts((prev) =>
      prev.includes(shiftId) ? prev.filter((s) => s !== shiftId) : [...prev, shiftId]
    );
  };

  const toggleDesiredRole = (role: string) => {
    setDesiredRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleToggleJobStatus = async (jobId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'published' ? 'closed' : 'published';
    const { error } = await supabase
      .from('jobs')
      .update({ status: nextStatus })
      .eq('id', jobId);
    if (!error) {
      fetchUserData();
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!window.confirm('هل أنت متأكد من حذف إعلان الشفت؟')) return;
    const { error } = await supabase.from('jobs').delete().eq('id', jobId);
    if (!error) {
      fetchUserData();
    }
  };

  const handleUpdateApplicantStatus = async (appId: string, status: 'accepted' | 'rejected') => {
    const { error } = await supabase
      .from('job_applications')
      .update({ status })
      .eq('id', appId);
    if (!error) {
      setSelectedJobApplicants((prev) =>
        prev
          ? {
              ...prev,
              list: prev.list.map((a) => (a.id === appId ? { ...a, status } : a)),
            }
          : null
      );
      fetchUserData();
    }
  };

  const handleSelectIdImage = (side: 'front' | 'back', file?: File) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    if (side === 'front') {
      if (frontPreview) URL.revokeObjectURL(frontPreview);
      setFrontFile(file);
      setFrontPreview(previewUrl);
    } else {
      if (backPreview) URL.revokeObjectURL(backPreview);
      setBackFile(file);
      setBackPreview(previewUrl);
    }
    setIdMessage(null);
  };

  const handleUploadIdentityDocuments = async () => {
    if (!profile || !session?.user) return;
    if (!frontFile || !backFile) {
      setIdMessage({ type: 'error', text: 'يرجى تصوير أو اختيار الوجه الأمامي والوجه الخلفي للبطاقة الشخصية معاً.' });
      return;
    }

    setUploadingId(true);
    setIdMessage(null);

    try {
      const uid = session.user.id;
      const timestamp = Date.now();
      const frontPath = `${uid}/id-front-${timestamp}.jpg`;
      const backPath = `${uid}/id-back-${timestamp}.jpg`;

      const [frontBuffer, backBuffer] = await Promise.all([
        prepareImageForUpload(frontFile),
        prepareImageForUpload(backFile),
      ]);

      const { error: frontErr } = await supabase.storage
        .from('identity_documents')
        .upload(frontPath, frontBuffer, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (frontErr) throw frontErr;

      const { error: backErr } = await supabase.storage
        .from('identity_documents')
        .upload(backPath, backBuffer, {
          contentType: 'image/jpeg',
          upsert: true,
        });
      if (backErr) throw backErr;

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          id_front_url: frontPath,
          id_back_url: backPath,
          verification_status: 'pending',
          is_verified: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (updateErr) throw updateErr;

      await refreshProfile();
      setFrontFile(null);
      setBackFile(null);
      setIdMessage({
        type: 'success',
        text: 'تم رفع صور البطاقة الشخصية بنجاح! جاري مراجعتها من إدارة مِهرة لتفعيل شارة (موثق).',
      });
    } catch (err: any) {
      setIdMessage({
        type: 'error',
        text: err?.message || 'تعذر رفع صور البطاقة، يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setUploadingId(false);
    }
  };

  const openEditListing = (listing: UserListing) => {
    setEditingListing(listing);
    setEditServiceName(listing.service_name);
    setEditCategoryId(listing.category_id);
    setEditServiceCity(DEFAULT_CITY);
    setEditDescription(listing.description || '');
    setEditPrice(String(listing.price));
    setEditExperience(listing.experience || '');
    setListingEditError(null);
  };

  const handleUpdateAndResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingListing || !profile) return;

    const numericPrice = Number(editPrice);
    if (!editServiceName.trim() || !editCategoryId || !editPrice) {
      setListingEditError('يرجى ملء جميع الحقول المطلوبة');
      return;
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setListingEditError('يرجى إدخال سعر صحيح أكبر من صفر');
      return;
    }

    setSavingListing(true);
    setListingEditError(null);

    const nextStatus = profile.is_admin ? 'published' : 'pending';

    const { error } = await supabase
      .from('listings')
      .update({
        service_name: editServiceName.trim(),
        category_id: editCategoryId,
        city: DEFAULT_CITY,
        description: editDescription.trim() || null,
        price: numericPrice,
        experience: editExperience.trim() || null,
        status: nextStatus,
        rejection_reason: null,
      })
      .eq('id', editingListing.id)
      .eq('provider_id', profile.id);

    setSavingListing(false);

    if (error) {
      setListingEditError(error.message || 'حدث خطأ أثناء تحديث الخدمة');
      return;
    }

    setEditingListing(null);
    fetchUserData();
  };

  const handleDeleteListing = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الخدمة؟')) return;
    const { error } = await supabase.from('listings').delete().eq('id', id);
    if (!error) {
      setMyListings((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (editAvatar && editAvatar.startsWith('blob:')) {
      URL.revokeObjectURL(editAvatar);
    }
    setAvatarFile(file);
    setEditAvatar(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSaveProfile = async () => {
    if (!profile) return;
    setProfileError(null);

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setProfileError(isBusiness ? 'يرجى إدخال اسم المسؤول أو المدير' : 'يرجى إدخال الاسم الكامل');
      return;
    }

    if (isBusiness && !editBusinessName.trim()) {
      setProfileError('يرجى إدخال اسم المطعم أو الكافيه');
      return;
    }

    const finalDistrict =
      editDistrict === 'أخرى' ? editCustomDistrict.trim() : editDistrict.trim();

    setSavingProfile(true);
    let finalAvatarUrl = editAvatar;

    try {
      if (avatarFile && session?.user) {
        const avatarBuffer = await prepareImageForUpload(avatarFile, 512, 0.82);
        const uid = session.user.id;
        const avatarPath = `${uid}/avatar-${Date.now()}.jpg`;

        let uploadedBucket = 'avatars';
        const { error: avatarUploadErr } = await supabase.storage
          .from('avatars')
          .upload(avatarPath, avatarBuffer, { contentType: 'image/jpeg', upsert: true });

        if (avatarUploadErr) {
          uploadedBucket = 'listing-images';
          const fallbackPath = `${profile.id}/avatar-${Date.now()}.jpg`;
          const { error: fallbackErr } = await supabase.storage
            .from('listing-images')
            .upload(fallbackPath, avatarBuffer, { contentType: 'image/jpeg', upsert: true });

          if (fallbackErr) {
            throw fallbackErr;
          }

          const { data: fallbackUrlData } = supabase.storage
            .from(uploadedBucket)
            .getPublicUrl(fallbackPath);
          finalAvatarUrl = fallbackUrlData?.publicUrl || null;
        } else {
          const { data: avatarUrlData } = supabase.storage
            .from(uploadedBucket)
            .getPublicUrl(avatarPath);
          finalAvatarUrl = avatarUrlData?.publicUrl || null;
        }
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          ...(isBusiness
            ? {
                business_name: editBusinessName.trim() || null,
                business_type: editBusinessType || null,
              }
            : {
                open_to_work: openToWork,
                desired_roles: desiredRoles,
              }),
          phone: editPhone.trim() || null,
          city: DEFAULT_CITY,
          district: finalDistrict || null,
          experience_years: Math.max(0, Number(editExperienceYears) || 0),
          is_available_now: isAvailableNow,
          available_shifts: availableShifts,
          bio: editBio.trim() || null,
          avatar_url: finalAvatarUrl,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (error) {
        throw error;
      }

      if (editAvatar && editAvatar.startsWith('blob:')) {
        URL.revokeObjectURL(editAvatar);
      }
      setAvatarFile(null);
      setProfileSaved(true);
      await refreshProfile();
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (err: any) {
      setProfileError(err?.message || 'حدث خطأ أثناء حفظ التغييرات، يرجى المحاولة مرة أخرى.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSharePlatform = async () => {
    const shareUrl = window.location.origin;
    const shareData = {
      title: 'منصة مِهرة',
      text: 'منصة مِهرة للشفتات والأعمال الجزئية للمطاعم والكافيهات والخدمات في صنعاء',
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      }
    } catch {
      // تجاهل إلغاء المشاركة من المستخدم
    }
  };

  const handleGoToWallet = () => {
    navigate('/wallet');
  };

  const handleOpenPersonalInfo = () => {
    setOpenSection('edit');
    setTimeout(() => {
      if (window.innerWidth >= 768) {
        desktopEditSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        mobileEditSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  const handleOpenExperienceForm = () => {
    setOpenSection('edit');
    setOpenToWork(true);
    setTimeout(() => {
      const target =
        window.innerWidth >= 768
          ? desktopExperienceRef.current || desktopEditSectionRef.current
          : mobileExperienceRef.current || mobileEditSectionRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollProgress(0);
      return;
    }
    const progress = Math.min(1, Math.max(0, Math.abs(el.scrollLeft) / maxScroll));
    setScrollProgress(progress);
  };

  const scrollToCard = (index: number) => {
    const target = cardRefs.current[index];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  };

  const toggleSection = (targetTab: Tab) => {
    setOpenSection((prev) => (prev === targetTab ? null : targetTab));
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-[#312E81]" />
      </div>
    );
  }

  if (!session || !profile) return null;

  const pExtra = profile as any;
  const isVerified = Boolean(pExtra.is_verified || profile.provider_verified);
  const verificationStatus: string = pExtra.verification_status || (isVerified ? 'verified' : 'unverified');
  const displayName = (isBusiness ? (pExtra.business_name || profile.full_name) : profile.full_name) || 'مستخدم مِهرة';

  const getTxTypeLabel = (type: string) => {
    const types: Record<string, string> = {
      deposit: 'إيداع رصيد',
      withdrawal: 'حجز / سحب من المحفظة',
      payment: 'دفع لخدمة',
      refund: 'استرداد مبلغ',
      commission: 'عمولة منصة',
    };
    return types[type] || type;
  };

  const availableEditServices = services.filter((s) => s.category_id === editCategoryId);

  const walletCardScale = 1 - scrollProgress * 0.06;
  const walletCardOpacity = 1 - scrollProgress * 0.22;
  const infoCardScale = 0.94 + scrollProgress * 0.06;
  const infoCardOpacity = 0.78 + scrollProgress * 0.22;
  const activeCardIndex = scrollProgress < 0.5 ? 0 : 1;

  const renderJobsSection = () => (
    <div>
      {isBusiness ? (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base md:text-lg font-bold text-slate-800">الشفتات المنشورة والمتقدمون</h2>
            <Link to="/post-job" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] !px-3.5 !py-2 !text-xs md:!text-sm">
              <Plus size={16} />
              طلب شفت جديد
            </Link>
          </div>

          {businessJobs.length === 0 ? (
            <div className="card p-8 md:p-10 text-center">
              <Briefcase size={34} className="mx-auto text-slate-300 mb-3" />
              <p className="text-slate-500 font-bold mb-1">لم تنشر أي طلب شفت بعد</p>
              <p className="text-xs text-slate-400 mb-4">انشر احتياج مطعمك أو الكافيه في {DEFAULT_CITY} (باريستا، كاشير، طباخ، نادل) واستقبل المتقدمين فوراً.</p>
              <Link to="/post-job" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3]">
                <Plus size={18} />
                انشر أول شفت
              </Link>
            </div>
          ) : (
            <div className="space-y-3 md:space-y-4">
              {businessJobs.map((job) => {
                const appsCount = Array.isArray(job.applications) ? job.applications.length : 0;
                return (
                  <div key={job.id} className="card p-4 md:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm md:text-base font-black text-slate-800">{job.title}</h3>
                          <span className={`badge ${job.status === 'published' ? 'bg-teal-50 text-[#0D9488]' : 'bg-slate-200 text-slate-600'}`}>
                            {job.status === 'published' ? 'نشط' : 'مغلق'}
                          </span>
                          <span className="badge bg-[#EEF2FF] text-[#312E81]">
                            {JOB_TYPE_LABELS[job.job_type] || job.job_type}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {job.city || DEFAULT_CITY}{job.district ? ` - ${job.district}` : ''} • نُشر بتاريخ {new Date(job.created_at).toLocaleDateString('ar-YE')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedJobApplicants({
                              jobTitle: job.title,
                              list: job.applications || [],
                            })
                          }
                          className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] !px-3.5 !py-2 !text-xs"
                        >
                          <Users size={15} />
                          المتقدمون ({appsCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleJobStatus(job.id, job.status)}
                          className="btn-ghost !bg-slate-100 !px-3 !py-2 !text-xs"
                        >
                          {job.status === 'published' ? 'إغلاق الإعلان' : 'إعادة فتح'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job.id)}
                          className="rounded-xl bg-error-50 p-2 text-error-600 hover:bg-error-100"
                          title="حذف الإعلان"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base md:text-lg font-bold text-slate-800">طلبات الشفتات التي قدّمت عليها</h2>
            <Link to="/jobs" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] !px-3.5 !py-2 !text-xs md:!text-sm">
              <Briefcase size={16} />
              تصفح الشفتات
            </Link>
          </div>

          {myApplications.length === 0 ? (
            <div className="card p-8 md:p-10 text-center">
              <Briefcase size={34} className="mx-auto text-slate-300 mb-3" />
              <p className="text-slate-500 font-bold mb-4">لم تتقدم لأي شفت بعد</p>
              <Link to="/jobs" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3]">
                استكشف الشفتات المتاحة في {DEFAULT_CITY}
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myApplications.map((app) => (
                <div key={app.id} className="card p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-black text-slate-800 text-sm md:text-base">{app.job?.title || 'شفت'}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {app.job?.business?.business_name || app.job?.business?.full_name || 'مطعم / كافيه'} • {app.job?.city || DEFAULT_CITY}{app.job?.district ? ` - ${app.job.district}` : ''}
                    </p>
                  </div>
                  <span
                    className={`badge shrink-0 ${
                      app.status === 'accepted'
                        ? 'bg-teal-100 text-teal-800'
                        : app.status === 'rejected'
                        ? 'bg-error-100 text-error-700'
                        : 'bg-[#EEF2FF] text-[#312E81]'
                    }`}
                  >
                    {app.status === 'accepted'
                      ? 'تم القبول للتواصل'
                      : app.status === 'rejected'
                      ? 'لم يتم الاختيار'
                      : 'قيد المراجعة'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderServicesSection = () => (
    <div>
      <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
        <div>
          <h2 className="text-base md:text-lg font-bold text-slate-800">خدماتي المنشورة في السوق</h2>
          <p className="text-xs text-slate-500">الخدمات المستقلة المعروضة للطلب المباشر في سوق الخدمات</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenExperienceForm}
            className="btn-ghost !bg-teal-50 !text-[#0D9488] hover:!bg-teal-100 !px-3 !py-2 !text-xs font-bold"
          >
            <UserCheck size={15} />
            تعديل خبرتي للشفتات
          </button>
          <Link to="/add-skill" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] !px-3.5 !py-2 !text-xs md:!text-sm">
            <Plus size={16} />
            نشر خدمة جديدة
          </Link>
        </div>
      </div>
      {myListings.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-slate-500 font-bold mb-1">لم تنشر أي خدمة مستقلة بعد</p>
          <p className="text-xs text-slate-400 mb-4">انشر خدمة بسعر محدد ليطلبها العملاء مباشرة، أو أضف خبرتك للعمل بالشفتات.</p>
          <div className="flex items-center justify-center gap-2.5 flex-wrap">
            <Link to="/add-skill" className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3]">
              <Plus size={18} />
              نشر خدمة جديدة
            </Link>
            <button
              type="button"
              onClick={handleOpenExperienceForm}
              className="btn-ghost !bg-slate-100 !text-slate-700 font-bold"
            >
              إضافة خبرتي للشفتات
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {myListings.map((l) => (
            <div key={l.id} className="flex flex-col">
              <div className="relative">
                <ListingCard listing={l} />
                {l.status === 'pending' && (
                  <span className="absolute top-2 right-2 z-10 badge bg-amber-100 text-amber-800 shadow-sm">
                    بانتظار المراجعة
                  </span>
                )}
                {l.status === 'hidden' && (
                  <span className="absolute top-2 right-2 z-10 badge bg-slate-200 text-slate-600 shadow-sm">
                    مخفية
                  </span>
                )}
                {l.status === 'rejected' && (
                  <span className="absolute top-2 right-2 z-10 badge bg-error-100 text-error-700 shadow-sm">
                    مرفوضة
                  </span>
                )}
              </div>

              {l.status === 'rejected' && (
                <div className="mt-2 rounded-xl border border-error-200 bg-error-50 p-3 text-xs text-error-800">
                  <div className="flex items-center gap-1.5 font-bold text-error-700 mb-1">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>تم رفض هذه الخدمة من الإدارة</span>
                  </div>
                  {l.rejection_reason && (
                    <p className="leading-relaxed text-error-700">
                      <span className="font-bold">السبب:</span> {l.rejection_reason}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditListing(l)}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                    l.status === 'rejected'
                      ? 'bg-[#312E81] text-white hover:bg-[#3730A3]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {l.status === 'rejected' ? (
                    <>
                      <RefreshCw size={14} />
                      تعديل وإعادة إرسال
                    </>
                  ) : (
                    <>
                      <Edit3 size={14} />
                      تعديل
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteListing(l.id)}
                  className="flex items-center justify-center rounded-xl bg-error-50 p-2 text-error-600 hover:bg-error-100 transition-colors"
                  title="حذف"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderOrdersSection = () => (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base md:text-lg font-bold text-slate-800">طلباتي</h2>
        <Link
          to="/orders"
          className="text-xs font-bold text-[#312E81] bg-[#EEF2FF] hover:bg-indigo-100 px-3 py-1.5 rounded-full transition-colors"
        >
          عرض جميع الطلبات ←
        </Link>
      </div>
      {myOrders.length === 0 ? (
        <div className="card p-8 text-center">
          <ClipboardList size={32} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-400 mb-3">لا توجد طلبات بعد</p>
          <Link to="/orders" className="btn-ghost !bg-slate-100 !text-xs font-bold">
            الذهاب إلى صفحة الطلبات
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {myOrders.map((order) => (
            <Link key={order.id} to={`/orders/${order.id}`} className="card p-4 flex items-center gap-3 card-hover">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF2FF] shrink-0">
                <ClipboardList size={20} className="text-[#312E81]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-800 truncate text-sm md:text-base">{order.listing?.service_name}</p>
                <p className="text-xs md:text-sm text-slate-500 truncate">
                  {profile.id === order.provider_id ? order.client?.full_name : order.provider?.full_name}
                </p>
              </div>
              <span className={`badge shrink-0 ${
                order.status === 'new' ? 'bg-[#EEF2FF] text-[#312E81]' :
                order.status === 'in_progress' ? 'bg-amber-100 text-amber-800' :
                order.status === 'completed' ? 'bg-teal-100 text-teal-800' :
                'bg-error-100 text-error-700'
              }`}>
                {order.status === 'new' ? 'جديد' : order.status === 'in_progress' ? 'قيد التنفيذ' : order.status === 'completed' ? 'مكتمل' : 'ملغي'}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  const renderWalletSection = () => (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <h2 className="text-base md:text-lg font-bold text-slate-800">سجل العمليات المالية</h2>
        <Link
          to="/wallet"
          className="text-xs font-bold text-[#312E81] bg-[#EEF2FF] hover:bg-indigo-100 px-3 py-1.5 rounded-full transition-colors"
        >
          فتح المحفظة الكاملة ←
        </Link>
      </div>
      <div className="card overflow-hidden">
        {transactions.length === 0 ? (
          <div className="p-8 md:p-10 text-center">
            <ArrowRightLeft size={32} className="mx-auto text-slate-300 mb-3" />
            <p className="text-slate-400 text-sm">لا توجد عمليات مالية في محفظتك حتى الآن</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map(tx => {
              const isPositive = ['deposit', 'refund'].includes(tx.type);
              const isDone = ['completed', 'complete'].includes(tx.status);
              return (
                <div key={tx.id} className="p-3.5 md:p-4 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
                    <div className={`flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-xl ${isPositive ? 'bg-teal-100 text-[#0D9488]' : 'bg-rose-100 text-rose-600'}`}>
                      <ArrowRightLeft size={17} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 text-xs md:text-base truncate">{tx.description || getTxTypeLabel(tx.type)}</p>
                      <p className="text-[11px] md:text-xs text-slate-500">{new Date(tx.created_at).toLocaleDateString('ar-YE', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <p className={`font-black text-xs md:text-base ${isPositive ? 'text-[#0D9488]' : 'text-slate-800'}`} dir="ltr">
                      {isPositive ? '+' : '-'}{formatYER(Number(tx.amount))} ر.ي
                    </p>
                    <p className={`text-[11px] md:text-xs mt-0.5 ${isDone ? 'text-[#0D9488]' : tx.status === 'pending' ? 'text-amber-600' : 'text-rose-600'}`}>
                      {isDone ? 'مكتمل' : tx.status === 'pending' ? 'بانتظار التأكيد' : 'مرفوض'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderReviewsSection = () => (
    <div>
      <h2 className="text-base md:text-lg font-bold text-slate-800 mb-4">التقييمات</h2>
      {myReviews.length === 0 ? (
        <div className="card p-8 text-center">
          <Star size={32} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-400">لا توجد تقييمات بعد</p>
        </div>
      ) : (
        <div className="space-y-3">
          {myReviews.map((rev) => (
            <div key={rev.id} className="card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-slate-700">{rev.client_name}</span>
                <div className="flex items-center gap-0.5">
                  {[1,2,3,4,5].map((i) => (
                    <Star key={i} size={14} className={i <= rev.rating ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'} />
                  ))}
                </div>
              </div>
              {rev.comment && <p className="text-sm text-slate-600">{rev.comment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderSupportSection = () => (
    <div className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
      {/* 1. خدمة العملاء (واتساب + بريد إلكتروني) */}
      <div className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#312E81]">
              <MessageCircle size={18} />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">خدمة العملاء</p>
              <p className="text-xs text-slate-500 mt-0.5 select-all" dir="ltr">
                {SUPPORT_INFO.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/${SUPPORT_INFO.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 text-[#0D9488] border border-teal-200/70 hover:bg-teal-100 px-3 py-1.5 text-xs font-bold transition-colors"
            >
              <MessageCircle size={14} />
              واتساب
            </a>
            <a
              href={`mailto:${SUPPORT_INFO.email}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EEF2FF] text-[#312E81] hover:bg-indigo-100 px-3 py-1.5 text-xs font-bold transition-colors"
            >
              <Mail size={14} />
              إيميل
            </a>
          </div>
        </div>
      </div>

      {/* 2. مواقع التواصل (تفتح نافذة الحسابات الرسمية) */}
      <button
        type="button"
        onClick={() => {
          setComingSoonPlatform(null);
          setShowSocialModal(true);
        }}
        className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-slate-50/80 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#312E81]">
            <Share2 size={18} />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">مواقع التواصل</p>
            <p className="text-xs text-slate-500 mt-0.5" dir="ltr">
              {SUPPORT_INFO.instagramHandle}
            </p>
          </div>
        </div>
        <ChevronLeft size={18} className="text-slate-400 shrink-0" />
      </button>
    </div>
  );

  const renderEditAndVerificationSection = (isDesktop = false) => (
    <div className="space-y-5 md:space-y-6">
      {/* قسم توثيق الهوية الشخصية للأفراد */}
      {!isBusiness && (
        <div className="card p-4 md:p-6 border-2 border-indigo-100">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#312E81]">
                <IdCard size={22} />
              </div>
              <div>
                <h2 className="text-base md:text-lg font-bold text-slate-800">توثيق الهوية الشخصية</h2>
                <p className="text-xs text-slate-500">ارفع صورة واضحة للبطاقة الشخصية (أمامي وخلفي) للحصول على شارة (موثق)</p>
              </div>
            </div>
            {isVerified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800 shrink-0">
                <ShieldCheck size={15} /> حساب موثق
              </span>
            ) : verificationStatus === 'pending' ? (
              <span className="badge bg-amber-100 text-amber-700 shrink-0">قيد المراجعة</span>
            ) : null}
          </div>

          {isVerified ? (
            <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900 flex items-center gap-2">
              <ShieldCheck size={20} className="text-[#0D9488] shrink-0" />
              <span>تم التحقق من هويتك وتفعيل شارة <strong>(موثق)</strong> بجانب اسمك في جميع نتائج البحث.</span>
            </div>
          ) : (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center bg-slate-50/60">
                  <p className="text-xs font-bold text-slate-700 mb-2">1. الوجه الأمامي للبطاقة *</p>
                  {frontPreview ? (
                    <img src={frontPreview} alt="الوجه الأمامي" className="w-full h-36 object-contain rounded-xl bg-white mb-2 border" />
                  ) : (
                    <div className="h-36 flex flex-col items-center justify-center text-slate-400 text-xs mb-2">
                      <Camera size={28} className="mb-1 text-slate-300" />
                      <span>التقط صورة أو اختر ملفاً</span>
                    </div>
                  )}
                  <label className="btn-ghost !bg-white !border !border-slate-200 !text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Camera size={15} />
                    {frontPreview ? 'تغيير الوجه الأمامي' : 'تصوير / رفع الأمامي'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleSelectIdImage('front', e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-center bg-slate-50/60">
                  <p className="text-xs font-bold text-slate-700 mb-2">2. الوجه الخلفي للبطاقة *</p>
                  {backPreview ? (
                    <img src={backPreview} alt="الوجه الخلفي" className="w-full h-36 object-contain rounded-xl bg-white mb-2 border" />
                  ) : (
                    <div className="h-36 flex flex-col items-center justify-center text-slate-400 text-xs mb-2">
                      <Camera size={28} className="mb-1 text-slate-300" />
                      <span>التقط صورة أو اختر ملفاً</span>
                    </div>
                  )}
                  <label className="btn-ghost !bg-white !border !border-slate-200 !text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Camera size={15} />
                    {backPreview ? 'تغيير الوجه الخلفي' : 'تصوير / رفع الخلفي'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleSelectIdImage('back', e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {idMessage && (
                <div className={`rounded-xl px-4 py-3 text-xs font-bold ${
                  idMessage.type === 'success' ? 'bg-success-50 text-success-700' : 'bg-error-50 text-error-700'
                }`}>
                  {idMessage.text}
                </div>
              )}

              <button
                type="button"
                onClick={handleUploadIdentityDocuments}
                disabled={uploadingId || !frontFile || !backFile}
                className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] w-full disabled:opacity-50"
              >
                {uploadingId ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 size={18} className="animate-spin" />
                    جاري ضغط ورفع البطاقة...
                  </span>
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <Upload size={18} />
                    إرسال البطاقة الشخصية للتوثيق
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* تعديل البيانات الشخصية أو بيانات المنشأة */}
      <div className="card p-4 md:p-6">
        <h2 className="text-base md:text-lg font-bold text-slate-800 mb-4">
          {isBusiness ? 'تعديل بيانات المطعم / الكافيه' : 'تعديل الملف الشخصي والخبرة للعمل بالشفتات'}
        </h2>
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            {editAvatar ? (
              <img src={editAvatar} alt="avatar" className="h-16 w-16 md:h-20 md:w-20 rounded-2xl bg-slate-50 object-cover p-1" />
            ) : (
              <div className="flex h-16 w-16 md:h-20 md:w-20 items-center justify-center rounded-2xl bg-[#EEF2FF] text-2xl font-bold text-[#312E81]">
                {displayName.charAt(0) || '?'}
              </div>
            )}
            <label className="btn-ghost !bg-slate-100 cursor-pointer !text-xs md:!text-sm">
              <Camera size={18} />
              {isBusiness ? 'شعار المنشأة' : 'تغيير الصورة'}
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </label>
          </div>

          {isBusiness && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 border border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم المطعم أو الكافيه *</label>
                <input
                  type="text"
                  value={editBusinessName}
                  onChange={(e) => setEditBusinessName(e.target.value)}
                  className="input-field !bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">نوع النشاط</label>
                <select
                  value={editBusinessType}
                  onChange={(e) => setEditBusinessType(e.target.value)}
                  className="input-field !bg-white"
                >
                  <option value="">اختر نوع النشاط</option>
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              {isBusiness ? 'اسم المسؤول / المدير *' : 'الاسم الكامل *'}
            </label>
            <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="input-field" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">رقم الهاتف / واتساب</label>
              <div className="relative">
                <Phone size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="input-field !pr-10" dir="ltr" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">المدينة</label>
              <select value={editCity} onChange={(e) => setEditCity(e.target.value)} className="input-field">
                <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">الحي / المنطقة في {DEFAULT_CITY}</label>
              <select
                value={editDistrict}
                onChange={(e) => setEditDistrict(e.target.value)}
                className="input-field"
              >
                <option value="">اختر الحي في {DEFAULT_CITY}</option>
                {ALL_SANAA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>حي {d}</option>
                ))}
                <option value="أخرى">حي آخر (اكتبه يدوياً)</option>
              </select>
            </div>
            {editDistrict === 'أخرى' && (
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">اسم الحي في {DEFAULT_CITY}</label>
                <input
                  type="text"
                  value={editCustomDistrict}
                  onChange={(e) => setEditCustomDistrict(e.target.value)}
                  placeholder="اكتب اسم الحي..."
                  className="input-field"
                />
              </div>
            )}
          </div>

          {/* حقول التوفر والخبرة للعمل بالشفتات للأفراد */}
          {!isBusiness && (
            <div
              ref={isDesktop ? desktopExperienceRef : mobileExperienceRef}
              className="rounded-2xl bg-teal-50/40 p-4 space-y-4 border-2 border-teal-200/80"
            >
              <div className="flex items-center gap-2 border-b border-teal-200/60 pb-2.5">
                <Briefcase size={18} className="text-[#0D9488] shrink-0" />
                <div>
                  <h3 className="text-sm font-black text-slate-800">بطاقة الخبرة والعمل بالشفتات</h3>
                  <p className="text-[11px] text-slate-500">تُظهر هذه البيانات ملفك للمطاعم والكافيهات في صفحة «الموظفون المتاحون»</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">حالة التوفر للشفتات الفورية</p>
                  <p className="text-xs text-slate-500">يمنحك أولوية في الظهور للمطاعم والكافيهات في {DEFAULT_CITY}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAvailableNow(!isAvailableNow)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    isAvailableNow ? 'bg-[#0D9488]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      isAvailableNow ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-teal-200/50">
                <div>
                  <p className="text-sm font-bold text-slate-800">إظهار ملفي في دليل الموظفين المتاحين</p>
                  <p className="text-xs text-slate-500">السماح للمنشآت بدعوتك للشفتات والعمل الجزئي</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenToWork(!openToWork)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    openToWork ? 'bg-[#312E81]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      openToWork ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {openToWork && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    التخصصات التي تجيدها وترغب بالعمل بها:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {HOSPITALITY_ROLES.map((role) => {
                      const selected = desiredRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => toggleDesiredRole(role)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                            selected
                              ? 'bg-[#0D9488] text-white shadow-sm'
                              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {selected ? '✓ ' : ''}{role}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">سنوات الخبرة في الضيافة والمطاعم</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={editExperienceYears}
                  onChange={(e) => setEditExperienceYears(Number(e.target.value))}
                  className="input-field !bg-white"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
                  <Clock size={14} className="text-[#312E81]" />
                  أوقات / ورديات العمل المتاحة لديك:
                </label>
                <div className="flex flex-wrap gap-2">
                  {SHIFT_OPTIONS.map((shift) => {
                    const selected = availableShifts.includes(shift.value);
                    return (
                      <button
                        key={shift.value}
                        type="button"
                        onClick={() => toggleShift(shift.value)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                          selected
                            ? 'bg-[#312E81] text-white'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {selected ? '✓ ' : ''}{shift.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              {isBusiness ? 'نبذة عن المطعم / الكافيه وموقعه' : 'نبذة عن خبرتك السابقة'}
            </label>
            <textarea
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              rows={3}
              className="input-field resize-none"
              placeholder={
                isBusiness
                  ? `اكتب تعريفاً مختصراً عن مطعمك أو الكافيه وفروعه في ${DEFAULT_CITY}...`
                  : 'اكتب نبذة قصيرة عن خبرتك السابقة في المطاعم أو الكافيهات...'
              }
            />
          </div>

          {profileError && (
            <div className="flex items-center gap-2 rounded-xl bg-error-50 px-4 py-3 text-sm text-error-700">
              <AlertCircle size={18} className="shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSaved && (
            <div className="flex items-center gap-2 rounded-xl bg-success-50 px-4 py-3 text-sm text-success-700">
              <CheckCircle size={18} />
              تم حفظ التغييرات بنجاح
            </div>
          )}

          <button type="button" onClick={handleSaveProfile} disabled={savingProfile} className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] w-full">
            {savingProfile ? (
              <span className="flex items-center gap-2">
                <Loader2 size={18} className="animate-spin" />
                جاري الحفظ...
              </span>
            ) : 'حفظ التغييرات'}
          </button>
        </div>
      </div>
    </div>
  );

  // عناصر القائمة الموحدة للجوال واللابتوب
  const menuItems: {
    key: Tab;
    label: string;
    subtitle?: string;
    icon: any;
    count?: number;
    badge?: string;
    renderContent: (isDesktop?: boolean) => JSX.Element;
  }[] = isBusiness
    ? [
        {
          key: 'edit',
          label: 'تحديث بيانات المنشأة',
          subtitle: displayName,
          icon: UserCog,
          renderContent: renderEditAndVerificationSection,
        },
        {
          key: 'orders',
          label: 'طلباتي',
          subtitle: myOrders.length > 0 ? `لديك ${myOrders.length} طلب` : 'متابعة طلبات الخدمات',
          icon: ClipboardList,
          count: myOrders.length,
          renderContent: () => renderOrdersSection(),
        },
        {
          key: 'jobs',
          label: 'إدارة الشفتات والمتقدمين',
          icon: Briefcase,
          count: businessJobs.length,
          renderContent: () => renderJobsSection(),
        },
        {
          key: 'wallet',
          label: 'المحفظة وسجل العمليات',
          icon: WalletIcon,
          count: transactions.length,
          renderContent: () => renderWalletSection(),
        },
        {
          key: 'support',
          label: 'الدعم والمساعدة',
          subtitle: 'خدمة العملاء ومواقع التواصل',
          icon: Headphones,
          renderContent: () => renderSupportSection(),
        },
      ]
    : [
        {
          key: 'edit',
          label: 'الخبرة والبيانات الشخصية والتوثيق',
          subtitle:
            desiredRoles.length > 0
              ? `التخصصات: ${desiredRoles.slice(0, 2).join('، ')}`
              : 'أضف تخصصك وسنوات خبرتك للعمل بالشفتات',
          icon: UserCog,
          badge: !isVerified ? (verificationStatus === 'pending' ? 'قيد المراجعة' : 'غير موثق') : undefined,
          renderContent: renderEditAndVerificationSection,
        },
        {
          key: 'orders',
          label: 'طلباتي',
          subtitle: myOrders.length > 0 ? `لديك ${myOrders.length} طلب` : 'متابعة طلبات الخدمات الواردة والصادرة',
          icon: ClipboardList,
          count: myOrders.length,
          renderContent: () => renderOrdersSection(),
        },
        {
          key: 'services',
          label: 'خدماتي المنشورة',
          subtitle: 'الخدمات المستقلة المعروضة في السوق',
          icon: Sparkles,
          count: myListings.length,
          renderContent: () => renderServicesSection(),
        },
        {
          key: 'jobs',
          label: 'طلبات الشفتات المقدّمة',
          icon: Briefcase,
          count: myApplications.length,
          renderContent: () => renderJobsSection(),
        },
        {
          key: 'wallet',
          label: 'المحفظة وسجل العمليات',
          icon: WalletIcon,
          count: transactions.length,
          renderContent: () => renderWalletSection(),
        },
        {
          key: 'reviews',
          label: 'التقييمات',
          icon: Star,
          count: myReviews.length,
          renderContent: () => renderReviewsSection(),
        },
        {
          key: 'support',
          label: 'الدعم والمساعدة',
          subtitle: 'خدمة العملاء ومواقع التواصل',
          icon: Headphones,
          renderContent: () => renderSupportSection(),
        },
      ];

  const renderWalletHeroCard = (isDesktop = false) => (
    <div
      onClick={handleGoToWallet}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handleGoToWallet();
      }}
      style={
        isDesktop
          ? undefined
          : {
              transform: `scale(${walletCardScale})`,
              opacity: walletCardOpacity,
            }
      }
      className={`${
        isDesktop
          ? 'w-full min-h-[212px] p-6 hover:-translate-y-0.5 transition-all duration-300'
          : 'snap-center shrink-0 w-[86%] min-h-[192px] p-5 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]'
      } relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#312E81] via-[#3730A3] to-[#0D9488] text-white shadow-xl shadow-indigo-950/20 flex flex-col justify-between cursor-pointer select-none group`}
    >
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
          <span className="text-xs font-medium text-white/80 block">حساب المحفظة</span>
          <h2 className="text-xl md:text-2xl font-black tracking-tight text-white mt-0.5">
            ريال يمني
          </h2>
        </div>

        <div className="flex items-center gap-2 rounded-2xl bg-white/15 backdrop-blur-md px-3 py-1.5 border border-white/20">
          <img
            src="/logo.png"
            alt="مِهرة"
            className="h-6 w-6 object-contain brightness-0 invert"
          />
          <span className="text-sm font-black text-white">مِهرة</span>
        </div>
      </div>

      <div className="relative my-4">
        <div className="flex items-baseline gap-2" dir="ltr">
          <span className="text-2xl md:text-3xl font-black tracking-wider text-white">
            {showBalance ? formatYER(walletBalance) : '••••••'}
          </span>
          <span className="text-xs font-bold text-white/85">YER</span>
        </div>
      </div>

      <div className="relative flex items-center justify-between pt-2.5 border-t border-white/15">
        <span className="inline-flex items-center gap-1.5 text-[11px] md:text-xs font-bold text-white/90 group-hover:underline">
          <History size={14} />
          اضغط لعرض سجل العمليات
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowBalance((prev) => !prev);
          }}
          aria-label={showBalance ? 'إخفاء الرصيد' : 'إظهار الرصيد'}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
        >
          {showBalance ? <Eye size={19} /> : <EyeOff size={19} />}
        </button>
      </div>
    </div>
  );

  const renderPersonalInfoHeroCard = (isDesktop = false) => (
    <div
      onClick={handleOpenPersonalInfo}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handleOpenPersonalInfo();
      }}
      style={
        isDesktop
          ? undefined
          : {
              transform: `scale(${infoCardScale})`,
              opacity: infoCardOpacity,
            }
      }
      className={`${
        isDesktop
          ? 'w-full min-h-[212px] p-6 hover:-translate-y-0.5 transition-all duration-300'
          : 'snap-center shrink-0 w-[86%] min-h-[192px] p-5 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]'
      } relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-[#312E81] to-[#3730A3] text-white shadow-xl shadow-slate-900/20 flex flex-col justify-between cursor-pointer select-none group`}
    >
      <div
        className="pointer-events-none absolute -bottom-10 -left-10 h-44 w-44 rounded-full border-[18px] border-white/10"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#0D9488]/25 blur-2xl"
        aria-hidden="true"
      />

      <div className="relative flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={displayName}
              className="h-12 w-12 md:h-14 md:w-14 rounded-2xl bg-white/10 object-cover ring-2 ring-white/25 shrink-0"
            />
          ) : (
            <div className="flex h-12 w-12 md:h-14 md:w-14 items-center justify-center rounded-2xl bg-white/15 text-lg md:text-xl font-black text-white ring-2 ring-white/25 shrink-0">
              {displayName.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-white/75 block">
              {isBusiness ? 'المعلومات الشخصية والمنشأة' : 'المعلومات الشخصية والخبرة'}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <h2 className="text-base md:text-lg font-black text-white truncate">{displayName}</h2>
              {isVerified && <ShieldCheck size={16} className="text-teal-300 shrink-0" />}
            </div>
          </div>
        </div>

        {!isBusiness ? (
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] md:text-xs font-bold backdrop-blur-md ${
              pExtra.is_available_now !== false
                ? 'bg-teal-400/20 text-teal-200 border border-teal-300/30'
                : 'bg-white/10 text-white/70 border border-white/15'
            }`}
          >
            {pExtra.is_available_now !== false ? 'متاح الآن' : 'غير متاح'}
          </span>
        ) : (
          <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] md:text-xs font-bold bg-indigo-400/25 text-indigo-100 border border-indigo-300/30">
            منشأة
          </span>
        )}
      </div>

      <div className="relative my-3 grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl bg-white/10 px-3 py-2 backdrop-blur-sm min-w-0">
          <span className="text-[10px] text-white/65 block">الموقع</span>
          <span className="font-bold text-white truncate flex items-center gap-1 mt-0.5">
            <MapPin size={12} className="text-teal-300 shrink-0" />
            <span className="truncate">
              {DEFAULT_CITY}{pExtra.district ? ` - ${pExtra.district}` : ''}
            </span>
          </span>
        </div>

        <div className="rounded-xl bg-white/10 px-3 py-2 backdrop-blur-sm min-w-0">
          <span className="text-[10px] text-white/65 block">رقم الجوال</span>
          <span className="font-bold text-white truncate flex items-center gap-1 mt-0.5" dir="ltr">
            <Phone size={12} className="text-teal-300 shrink-0" />
            <span className="truncate">{profile.phone || 'غير مضاف'}</span>
          </span>
        </div>
      </div>

      <div className="relative flex items-center justify-between pt-2.5 border-t border-white/15">
        <span className="inline-flex items-center gap-1.5 text-[11px] md:text-xs font-bold text-white/90 group-hover:underline">
          <Edit3 size={13} />
          اضغط لتعديل البيانات والخبرة
        </span>

        <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] md:text-11px font-bold text-white/90">
          {isVerified ? 'موثق ✓' : verificationStatus === 'pending' ? 'قيد المراجعة' : 'غير موثق'}
        </span>
      </div>
    </div>
  );

  const renderAccordionMenu = (isDesktop = false) => (
    <div className={isDesktop ? 'space-y-3' : 'px-4 space-y-2.5'}>
      {menuItems.map((item) => {
        const Icon = item.icon;
        const isOpen = openSection === item.key;
        return (
          <div
            key={item.key}
            ref={
              item.key === 'edit'
                ? isDesktop
                  ? desktopEditSectionRef
                  : mobileEditSectionRef
                : undefined
            }
            className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden transition-all"
          >
            <button
              type="button"
              onClick={() => toggleSection(item.key)}
              className={`w-full ${
                isDesktop ? 'px-5 py-4 hover:bg-slate-50/80' : 'px-4 py-3.5 active:bg-slate-50'
              } flex items-center justify-between gap-3 text-right transition-colors`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`flex ${
                    isDesktop ? 'h-10 w-10' : 'h-9 w-9'
                  } shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isOpen
                      ? 'bg-[#312E81] text-white'
                      : 'bg-[#EEF2FF] text-[#312E81]'
                  }`}
                >
                  <Icon size={isDesktop ? 20 : 18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm md:text-base font-bold text-slate-800 truncate">
                      {item.label}
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                        {item.count}
                      </span>
                    )}
                  </div>
                  {item.subtitle && (
                    <p className="text-[11px] md:text-xs text-slate-400 truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {item.badge && (
                  <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10px] md:text-xs font-bold">
                    {item.badge}
                  </span>
                )}
                <ChevronDown
                  size={19}
                  className={`text-slate-400 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-[#312E81]' : ''
                  }`}
                />
              </div>
            </button>

            {isOpen && (
              <div className={`border-t border-slate-100 bg-slate-50/50 ${isDesktop ? 'p-6' : 'p-3.5'}`}>
                {item.renderContent(isDesktop)}
              </div>
            )}
          </div>
        );
      })}

      {/* صف مشاركة منصة مِهرة */}
      <button
        type="button"
        onClick={handleSharePlatform}
        className={`w-full rounded-2xl bg-white border border-slate-200/80 shadow-sm ${
          isDesktop ? 'px-5 py-4 hover:bg-slate-50/80' : 'px-4 py-3.5 active:bg-slate-50'
        } flex items-center justify-between gap-3 text-right transition-colors`}
      >
        <div className="flex items-center gap-3.5">
          <div className={`flex ${isDesktop ? 'h-10 w-10' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]`}>
            <Share2 size={isDesktop ? 20 : 18} />
          </div>
          <span className="text-sm md:text-base font-bold text-slate-800">
            {shareCopied ? 'تم نسخ رابط المنصة!' : 'شارك منصة مِهرة'}
          </span>
        </div>
      </button>

      {/* صف تسجيل الخروج */}
      <button
        type="button"
        onClick={() => {
          signOut();
          navigate('/');
        }}
        className={`w-full rounded-2xl bg-white border border-error-100 shadow-sm ${
          isDesktop ? 'px-5 py-4 hover:bg-error-50/60' : 'px-4 py-3.5 active:bg-error-50'
        } flex items-center justify-between gap-3 text-right transition-colors`}
      >
        <div className="flex items-center gap-3.5">
          <div className={`flex ${isDesktop ? 'h-10 w-10' : 'h-9 w-9'} shrink-0 items-center justify-center rounded-xl bg-error-50 text-error-600`}>
            <LogOut size={isDesktop ? 20 : 18} />
          </div>
          <span className="text-sm md:text-base font-bold text-error-600">تسجيل خروج</span>
        </div>
      </button>
    </div>
  );

  const socialPlatforms = [
    {
      id: 'facebook',
      name: 'فيسبوك',
      active: false,
      icon: (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
        </svg>
      ),
    },
    {
      id: 'instagram',
      name: 'انستجرام',
      active: true,
      url: SUPPORT_INFO.instagramUrl,
      icon: (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none stroke-current" strokeWidth="2">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      ),
    },
    {
      id: 'youtube',
      name: 'يوتيوب',
      active: false,
      icon: (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      ),
    },
    {
      id: 'tiktok',
      name: 'تيك توك',
      active: false,
      icon: (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      ),
    },
    {
      id: 'x',
      name: 'اكس',
      active: false,
      icon: (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      id: 'threads',
      name: 'ثريدز',
      active: false,
      icon: (
        <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none stroke-current" strokeWidth="2">
          <path d="M19 12a7 7 0 1 0-7 7c3.87 0 7-2.69 7-6v-1.5a2.5 2.5 0 0 1-5 0V12a2 2 0 1 1-4 0 2 2 0 0 1 4 0" />
        </svg>
      ),
    },
  ];

  return (
    <div className="pb-24 md:pb-12 overflow-x-hidden">
      {/* واجهة الجوال */}
      <div className="md:hidden mx-auto max-w-lg pt-4 space-y-4">
        <div>
          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            className="flex items-stretch gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth px-4 py-1"
          >
            <div
              ref={(el) => {
                cardRefs.current[0] = el;
              }}
              className="contents"
            >
              {renderWalletHeroCard(false)}
            </div>
            <div
              ref={(el) => {
                cardRefs.current[1] = el;
              }}
              className="contents"
            >
              {renderPersonalInfoHeroCard(false)}
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 mt-2">
            {['المحفظة', 'المعلومات الشخصية'].map((label, idx) => {
              const isActive = activeCardIndex === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => scrollToCard(idx)}
                  aria-label={label}
                  className={`h-1.5 rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'w-6 bg-[#312E81]' : 'w-1.5 bg-slate-300'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {renderAccordionMenu(false)}
      </div>

      {/* واجهة الكمبيوتر */}
      <div className="hidden md:block mx-auto max-w-4xl px-6 py-8 space-y-6">
        <div className="grid grid-cols-2 gap-5 items-stretch">
          {renderWalletHeroCard(true)}
          {renderPersonalInfoHeroCard(true)}
        </div>

        {renderAccordionMenu(true)}
      </div>

      {/* نافذة مواقع التواصل الرسمية */}
      {showSocialModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowSocialModal(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* الشريط العلوي للنافذة */}
            <div className="flex items-center justify-between mb-5">
              <button
                type="button"
                onClick={() => setShowSocialModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors"
                aria-label="إغلاق"
              >
                <X size={19} />
              </button>
              <span className="text-base font-black text-slate-800">مواقع التواصل</span>
              <div className="w-9" />
            </div>

            {/* شعار المنصة والعنوان */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] px-4 py-2.5 text-white shadow-md mb-3">
                <img
                  src="/logo.png"
                  alt="مِهرة"
                  className="h-7 w-7 object-contain brightness-0 invert"
                />
                <span className="text-lg font-black tracking-tight">مِهرة</span>
              </div>
              <h3 className="text-lg font-black text-slate-800 leading-snug">
                حساباتنا الرسمية
                <br />
                على مواقع التواصل
              </h3>
            </div>

            {/* شبكة المنصات (عمودان) */}
            <div className="grid grid-cols-2 gap-3 mb-5">
              {socialPlatforms.map((platform) =>
                platform.active ? (
                  <a
                    key={platform.id}
                    href={platform.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative flex flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50 hover:bg-[#EEF2FF] border-2 border-[#312E81]/20 hover:border-[#312E81] p-4 transition-all group"
                  >
                    <span className="absolute top-2.5 left-2.5 text-[#312E81] opacity-70 group-hover:opacity-100">
                      <ExternalLink size={13} />
                    </span>
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600 text-white shadow-sm">
                      {platform.icon}
                    </div>
                    <span className="text-sm font-black text-slate-800">{platform.name}</span>
                    <span className="text-[11px] font-bold text-[#312E81]" dir="ltr">
                      {SUPPORT_INFO.instagramHandle}
                    </span>
                  </a>
                ) : (
                  <button
                    key={platform.id}
                    type="button"
                    onClick={() => setComingSoonPlatform(platform.name)}
                    className="relative flex flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50/80 hover:bg-slate-100 border border-slate-200/80 p-4 transition-colors"
                  >
                    <span className="absolute top-2 left-2 rounded-full bg-slate-200/90 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      قريباً
                    </span>
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-200/70 text-slate-500">
                      {platform.icon}
                    </div>
                    <span className="text-sm font-bold text-slate-600">{platform.name}</span>
                    <span className="text-[11px] text-slate-400">قريباً</span>
                  </button>
                )
              )}
            </div>

            {/* إشعار عند الضغط على منصة قريباً */}
            {comingSoonPlatform && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-center text-xs font-bold text-amber-800">
                حساب منصة مِهرة الرسمي على {comingSoonPlatform} سيتم إطلاقه قريباً!
              </div>
            )}

            {/* تنبيه الأمان أسفل النافذة */}
            <p className="text-center text-xs leading-relaxed text-slate-500 px-2">
              <span className="font-black text-rose-600">تنبيه: </span>
              لا تتعامل مع أي حسابات غير مذكورة في هذه القائمة لضمان أمان حسابك وحقوقك.
            </p>
          </div>
        </div>
      )}

      {/* نافذة المتقدمين للشفت */}
      {selectedJobApplicants && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          onClick={() => setSelectedJobApplicants(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-6 max-h-[85vh] overflow-y-auto animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-black text-slate-800">المتقدمون للشفت</h3>
                <p className="text-xs text-slate-500">{selectedJobApplicants.jobTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobApplicants(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={22} />
              </button>
            </div>

            {selectedJobApplicants.list.length === 0 ? (
              <div className="py-10 text-center text-slate-400 text-sm">
                لا يوجد متقدمون على هذا الشفت حتى الآن
              </div>
            ) : (
              <div className="space-y-3">
                {selectedJobApplicants.list.map((app: any) => (
                  <div key={app.id} className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-slate-800">{app.applicant?.full_name || 'متقدم'}</span>
                          {app.applicant?.is_verified && <ShieldCheck size={15} className="text-[#0D9488]" />}
                        </div>
                        <p className="text-xs text-slate-500">
                          {app.applicant?.city || DEFAULT_CITY}{app.applicant?.district ? ` - ${app.applicant.district}` : ''}
                          {(app.applicant?.experience_years ?? 0) > 0 ? ` • خبرة ${app.applicant.experience_years} سنوات` : ''}
                        </p>
                      </div>
                      <span
                        className={`badge ${
                          app.status === 'accepted'
                            ? 'bg-teal-100 text-teal-800'
                            : app.status === 'rejected'
                            ? 'bg-error-100 text-error-700'
                            : 'bg-[#EEF2FF] text-[#312E81]'
                        }`}
                      >
                        {app.status === 'accepted' ? 'مقبول' : app.status === 'rejected' ? 'مرفوض' : 'جديد'}
                      </span>
                    </div>

                    {app.cover_note && (
                      <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-2.5 leading-relaxed">
                        {app.cover_note}
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleUpdateApplicantStatus(app.id, 'accepted')}
                        className="btn-primary !bg-[#0D9488] hover:!bg-teal-700 flex-1 !py-2 !text-xs"
                      >
                        <UserCheck size={14} />
                        قبول
                      </button>
                      <Link
                        to={`/messages?to=${app.applicant?.id}`}
                        className="btn-ghost !bg-slate-100 !px-3 !py-2 !text-xs"
                      >
                        <MessageSquare size={14} />
                        مراسلة
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleUpdateApplicantStatus(app.id, 'rejected')}
                        className="rounded-xl bg-error-50 p-2 text-error-600 hover:bg-error-100"
                        title="رفض"
                      >
                        <XCircle size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* نافذة تعديل الخدمة المنشورة */}
      {editingListing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          onClick={() => !savingListing && setEditingListing(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-6 max-h-[90vh] overflow-y-auto animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-slate-800">
                {editingListing.status === 'rejected' ? 'تعديل الخدمة وإعادة إرسالها' : 'تعديل الخدمة'}
              </h3>
              <button
                type="button"
                onClick={() => !savingListing && setEditingListing(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={22} />
              </button>
            </div>

            {editingListing.status === 'rejected' && editingListing.rejection_reason && (
              <div className="mb-4 rounded-xl border border-error-200 bg-error-50 p-3 text-xs text-error-800">
                <p className="font-bold text-error-700 mb-0.5">ملاحظة الإدارة السابقة:</p>
                <p>{editingListing.rejection_reason}</p>
              </div>
            )}

            <form onSubmit={handleUpdateAndResubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">التصنيف *</label>
                <select
                  value={editCategoryId}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    setEditCategoryId(nextCatId);
                    const nextServices = services.filter((s) => s.category_id === nextCatId);
                    if (nextServices.length > 0 && !nextServices.some((s) => s.name === editServiceName)) {
                      setEditServiceName('');
                    }
                  }}
                  required
                  className="input-field"
                >
                  <option value="">اختر التصنيف</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">اسم الخدمة / التخصص *</label>
                {availableEditServices.length > 0 ? (
                  <select
                    value={editServiceName}
                    onChange={(e) => setEditServiceName(e.target.value)}
                    required
                    className="input-field"
                  >
                    <option value="">اختر الخدمة</option>
                    {!availableEditServices.some((s) => s.name === editServiceName) && editServiceName && (
                      <option value={editServiceName}>{editServiceName}</option>
                    )}
                    {availableEditServices.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={editServiceName}
                    onChange={(e) => setEditServiceName(e.target.value)}
                    required
                    className="input-field"
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">المدينة *</label>
                <select
                  value={editServiceCity}
                  onChange={(e) => setEditServiceCity(e.target.value)}
                  required
                  className="input-field"
                >
                  <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">الأجر / السعر (ر.ي) *</label>
                  <input
                    type="number"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    required
                    min="1"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">الخبرة</label>
                  <input
                    type="text"
                    value={editExperience}
                    onChange={(e) => setEditExperience(e.target.value)}
                    placeholder="مثال: 3 سنوات"
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">الوصف</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={4}
                  placeholder="اشرح خدمتك بالتفصيل..."
                  className="input-field resize-none"
                />
              </div>

              {!profile.is_admin && (
                <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">
                  ملاحظة: بعد حفظ التعديلات سيتم إرسال الخدمة تلقائياً إلى الإدارة لمراجعتها والموافقة عليها.
                </p>
              )}

              {listingEditError && (
                <div className="rounded-xl bg-error-50 px-4 py-3 text-sm text-error-700">
                  {listingEditError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  disabled={savingListing}
                  className="btn-ghost flex-1 !bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingListing}
                  className="btn-primary !bg-[#312E81] hover:!bg-[#3730A3] flex-1"
                >
                  {savingListing ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      جاري الإرسال...
                    </span>
                  ) : (
                    'حفظ وإعادة إرسال للمراجعة'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}