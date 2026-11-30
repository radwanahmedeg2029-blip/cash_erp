import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Landmark, Lock, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { getRoleLabel } from '../utils/formatters';

export function LoginScreen() {
  const { login, loginNotice, initError, dataMode, db } = useAppData();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(username, password);
      if (!res.ok) {
        setError(res.error || 'بيانات الدخول غير صحيحة.');
      }
    } catch {
      setError('حدث خطأ أثناء الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickFill = (demoUser: string, demoPass: string) => {
    setUsername(demoUser);
    setPassword(demoPass);
    setError(null);
  };

  const activeDemoUsers = db.users.filter((u) => u.status === 'active').slice(0, 4);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {/* Institutional Brand & Policy Column */}
        <div className="lg:col-span-5 bg-blue-900 text-white p-7 sm:p-10 flex flex-col justify-between gap-8">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                <Landmark className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">خزينة الميدان</h1>
                <p className="text-xs text-blue-200">إدارة التحصيلات وحركة الخزينة</p>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold leading-snug mb-4 [text-wrap:balance]">
              رقابة مالية فورية من الميدان إلى الخزينة
            </h2>
            <p className="text-sm text-blue-100/90 leading-relaxed">
              منصة موحدة لتسجيل تحصيلات المناديب، مراجعة وتأكيد الاستلامات الفعلية،
              وإدارة حركات الصرف والتقارير المالية بتحديث لحظي فوري.
            </p>
          </div>

          <div className="border-t border-white/15 pt-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-200 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-100 leading-relaxed">
                <p className="font-bold text-white mb-1">سياسة أمان الجلسات المعتمدة</p>
                <p>
                  مندوب التحصيلات يُطلب منه تسجيل الدخول في كل مرة يفتح أو يحدّث فيها الصفحة.
                  بينما تستمر جلسة أمين الخزينة ومدير النظام خلال نافذة المتصفح الحالية فقط.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Login Form Column */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-slate-900">تسجيل الدخول</h2>
            <p className="text-sm text-slate-500 mt-1">
              أدخل بيانات حسابك للوصول إلى لوحة العمل المخصصة لدورك الوظيفي
            </p>
          </div>

          {initError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium"
            >
              {initError}
            </div>
          )}

          {loginNotice && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm font-medium"
            >
              {loginNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="login-username"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                اسم المستخدم
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="مثال: admin أو treasurer أو rep1"
                  className="w-full pr-10 pl-4 py-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors min-h-[46px]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور"
                  className="w-full pr-10 pl-11 py-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors min-h-[46px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-5 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:opacity-60 text-white font-bold text-sm rounded-lg transition-colors min-h-[48px] shadow-xs"
            >
              {submitting ? 'جاري التحقق من الدخول...' : 'دخول إلى النظام'}
            </button>
          </form>

          {/* Quick-fill Local Accounts (Hidden when connected to Supabase since password hashes stay on server) */}
          {dataMode === 'local' && activeDemoUsers.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-3">
                <KeyRound className="w-3.5 h-3.5 text-blue-700" />
                <span>حسابات الدخول الجاهزة (اضغط للتعبئة)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeDemoUsers.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => handleQuickFill(demo.username, demo.password)}
                    className="text-right px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-blue-50/70 hover:border-blue-300 transition-colors min-h-[48px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {demo.fullName}
                      </span>
                      <span className="text-xs font-medium text-blue-700 shrink-0">
                        {getRoleLabel(demo.role)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 font-mono num-tabular" dir="ltr">
                      {demo.username} / {demo.password}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
