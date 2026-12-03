# مَهَرَة (Mahrah) — مشروع المنصة الكاملة

> **تاريخ الإصدار:** 2026-10-04  
> **هذا الملف يوثّق المشروع كما هو حاليًا — بدون تعديلات أو تحسينات.**

---

## 1. فكرة مَهَرَة

مَهَرَة هي منصة يمنية لعرض المهارات والخدمات تربط بين مقدمي الخدمات (Providers) والعملاء (Clients). يعرض مقدم الخدمة مهارته بسعر ثابت، يبحث العميل عن خدمة، يطلبها، يقبلها المقدم، ينفذها، ثم يؤكد العميل استلامها. يوجد نظام عمولة (Commission) على الطرفين، محفظة (Wallet) لكل مستخدم، فترة حماية 48 ساعة، نظام نزاعات (Disputes)، رسائل مباشرة، إشعارات، وتقييمات.

العملة: الريال اليمني (YER). المدن: صنعاء وعدن. اللغة: العربية (RTL).

---

## 2. Tech Stack

| الطبقة | التقنية |
|---|---|
| Frontend | React 18 + TypeScript + Vite 5 |
| Styling | Tailwind CSS 3 + CSS مخصص (RTL) |
| Routing | React Router DOM 7 |
| Icons | lucide-react |
| Backend / Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (Email/Password) |
| Edge Functions | Supabase Deno Edge Functions (TypeScript) |
| Hosting | Bolt Hosting (default) / Netlify (optional) |
| PWA | غير متوفّر |

---

## 3. Architecture