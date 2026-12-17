import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import App from './App.tsx';
import { AuthProvider } from '@/contexts/AuthContext';
import './index.css';

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;

if (sentryDsn && import.meta.env.PROD) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
  });
}

// تحديث الصفحة تلقائياً إذا تم رفع نسخة جديدة أثناء تصفح المستخدم
window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={
        <div
          dir="rtl"
          className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center"
        >
          <p className="text-lg font-bold text-slate-800 mb-2">
            حدث خطأ غير متوقع
          </p>
          <p className="text-sm text-slate-500 mb-4">
            تم إرسال تقرير بالخطأ تلقائياً، يرجى تحديث الصفحة والمحاولة مجدداً.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-[#312E81] px-5 py-2.5 text-sm font-bold text-white hover:opacity-95"
          >
            تحديث الصفحة
          </button>
        </div>
      }
    >
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </Sentry.ErrorBoundary>
  </StrictMode>
);