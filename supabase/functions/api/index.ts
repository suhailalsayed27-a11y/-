// @ts-nocheck
/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// عميل عام خاضع لسياسات RLS للمسارات العامة
const publicSupabase = createClient(supabaseUrl, anonKey);
// عميل إداري يُستخدم حصراً بعد التحقق من هوية الأدمن
const adminSupabase = createClient(supabaseUrl, serviceRoleKey);

interface RouteHandler {
  pattern: RegExp;
  handler: (req: Request, match: RegExpMatchArray) => Promise<Response>;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

// التحقق الصارم من هوية وصلاحية الأدمن
async function requireAdmin(req: Request): Promise<boolean> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return false;

  const { data: profile, error: profileError } = await adminSupabase
    .from("profiles")
    .select("is_admin, is_disabled")
    .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
    .limit(1)
    .maybeSingle();

  if (profileError || !profile) return false;
  return profile.is_admin === true && profile.is_disabled !== true;
}

// ============ Route Handlers ============

async function getCategories(_req: Request, _match: RegExpMatchArray): Promise<Response> {
  const { data, error } = await publicSupabase
    .from("categories")
    .select("id, name, icon_name, sort_order")
    .order("sort_order");
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function getServices(_req: Request, _match: RegExpMatchArray): Promise<Response> {
  const { data, error } = await publicSupabase
    .from("services_catalog")
    .select("id, category_id, name, sort_order")
    .order("sort_order");
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function getListings(_req: Request, _match: RegExpMatchArray): Promise<Response> {
  const { data, error } = await publicSupabase
    .from("listings")
    .select(`
      id, service_name, description, price, experience, city,
      status, featured, rating, rating_count,
      category:categories(id, name),
      provider:profiles(id, full_name, avatar_url, city, provider_verified)
    `)
    .eq("status", "published")
    .eq("city", "صنعاء")
    .order("featured", { ascending: false })
    .order("rating", { ascending: false });
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function getListingById(_req: Request, match: RegExpMatchArray): Promise<Response> {
  const id = match[1];
  const { data, error } = await publicSupabase
    .from("listings")
    .select(`
      id, service_name, description, price, experience, city,
      status, featured, rating, rating_count, created_at,
      category:categories(id, name),
      provider:profiles(id, full_name, avatar_url, city, provider_verified, bio),
      images:listing_images(id, image_url, sort_order)
    `)
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  if (!data) return errorResponse("الخدمة غير موجودة", 404);

  const { data: reviews, error: reviewsError } = await publicSupabase
    .from("reviews")
    .select("id, client_name, rating, comment, created_at")
    .eq("listing_id", id)
    .order("created_at", { ascending: false });
  if (reviewsError) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);

  return jsonResponse({ data: { ...data, reviews: reviews || [] } });
}

async function getListingReviews(_req: Request, match: RegExpMatchArray): Promise<Response> {
  const id = match[1];
  const { data, error } = await publicSupabase
    .from("reviews")
    .select("id, client_name, rating, comment, created_at")
    .eq("listing_id", id)
    .order("created_at", { ascending: false });
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function getCities(_req: Request, _match: RegExpMatchArray): Promise<Response> {
  const { data, error } = await publicSupabase
    .from("cities")
    .select("id, name, sort_order")
    .eq("name", "صنعاء")
    .order("sort_order");
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function getCommissionSettings(_req: Request, _match: RegExpMatchArray): Promise<Response> {
  const { data, error } = await publicSupabase
    .from("commission_settings")
    .select("customer_fee_percentage, provider_fee_percentage, minimum_customer_fee, minimum_provider_fee, currency, confirmation_window_hours")
    .eq("id", 1)
    .maybeSingle();
  if (error) return errorResponse("حدث خطأ، حاول مرة أخرى.", 500);
  return jsonResponse({ data });
}

async function calculateFees(req: Request, _match: RegExpMatchArray): Promise<Response> {
  let body: { price?: number };
  try {
    body = await req.json();
  } catch {
    return errorResponse("صيغة البيانات غير صحيحة", 400);
  }
  const price = Number(body.price);
  if (!price || price <= 0) return errorResponse("السعر غير صحيح", 400);

  const { data, error } = await publicSupabase.rpc("calculate_fees", { p_price: price });
  if (error) return errorResponse("حدث خطأ في حساب الرسوم", 500);
  return jsonResponse({ data });
}

async function getStats(req: Request, _match: RegExpMatchArray): Promise<Response> {
  const isAdmin = await requireAdmin(req);
  if (!isAdmin) {
    return errorResponse("غير مصرح: هذه البيانات مخصصة للإدارة فقط", 403);
  }

  const [listingsRes, providersRes, ordersRes] = await Promise.all([
    adminSupabase.from("listings").select("id, price, status").eq("status", "published"),
    adminSupabase.from("profiles").select("id").neq("account_type", "client"),
    adminSupabase.from("orders").select("id, status, service_price, mahra_revenue"),
  ]);

  if (listingsRes.error || providersRes.error || ordersRes.error) {
    return errorResponse("تعذر تحميل الإحصائيات، حاول مرة أخرى.", 500);
  }

  const listings = listingsRes.data || [];
  const orders = ordersRes.data || [];

  const totalListings = listings.length;
  const totalProviders = providersRes.data?.length || 0;
  const totalOrders = orders.length;
  const completedOrders = orders.filter((o: { status: string }) => o.status === "completed").length;
  const totalValue = listings.reduce((s: number, l: { price: number }) => s + Number(l.price || 0), 0);
  const mahraRevenue = orders.reduce((s: number, o: { mahra_revenue: number }) => s + Number(o.mahra_revenue || 0), 0);

  return jsonResponse({
    data: {
      total_listings: totalListings,
      total_providers: totalProviders,
      total_orders: totalOrders,
      completed_orders: completedOrders,
      total_listings_value: totalValue,
      mahra_revenue: mahraRevenue,
    },
  });
}

// ============ Route Table ============

const routes: RouteHandler[] = [
  { pattern: /^\/api\/categories$/, handler: getCategories },
  { pattern: /^\/api\/services$/, handler: getServices },
  { pattern: /^\/api\/listings$/, handler: getListings },
  { pattern: /^\/api\/listings\/([^/]+)$/, handler: getListingById },
  { pattern: /^\/api\/listings\/([^/]+)\/reviews$/, handler: getListingReviews },
  { pattern: /^\/api\/cities$/, handler: getCities },
  { pattern: /^\/api\/commission-settings$/, handler: getCommissionSettings },
  { pattern: /^\/api\/calculate-fees$/, handler: calculateFees },
  { pattern: /^\/api\/stats$/, handler: getStats },
];

// ============ Main Handler ============

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const cleanPath = url.pathname.replace(/^\/functions\/v1\/api/, "/api");

    for (const route of routes) {
      const match = cleanPath.match(route.pattern);
      if (match) {
        return await route.handler(req, match);
      }
    }

    return errorResponse("المسار غير موجود", 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : "حدث خطأ غير متوقع";
    return errorResponse(message, 500);
  }
});