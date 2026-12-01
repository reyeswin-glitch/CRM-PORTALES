import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../firebase';
import { isAuthorizedLoginEmail, normalizeEmail } from '../utils/authConfig';

interface LoginScreenProps {
  authUser: User | null;
  externalError?: string | null;
  onVerificationConfirmed: () => Promise<void> | void;
}

type AuthMode = 'login' | 'register' | 'reset';

function mapFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos. Si aún no tienes contraseña, usa "Crear contraseña (primer ingreso)" o "¿Olvidaste tu contraseña?".';
    case 'auth/email-already-in-use':
      return 'Este correo ya tiene una contraseña registrada. Inicia sesión o usa "¿Olvidaste tu contraseña?".';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Ingresa un correo electrónico válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera un minuto antes de volver a intentarlo.';
    case 'auth/operation-not-allowed':
      return 'El acceso con correo y contraseña aún no está activado en Firebase Authentication (Sign-in method → Correo electrónico/contraseña).';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet. Verifica tu red e inténtalo de nuevo.';
    default:
      return err?.message || 'No se pudo completar la autenticación.';
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authUser,
  externalError,
  onVerificationConfirmed,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(externalError || null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const autoSentVerificationUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (externalError) {
      setErrorMsg(externalError);
    }
  }, [externalError]);

  const needsEmailVerification = Boolean(
    authUser && isAuthorizedLoginEmail(authUser.email) && !authUser.emailVerified
  );

  // Send initial verification email once automatically when an authorized user signs in unverified
  useEffect(() => {
    if (
      needsEmailVerification &&
      authUser &&
      autoSentVerificationUidRef.current !== authUser.uid
    ) {
      autoSentVerificationUidRef.current = authUser.uid;
      sendEmailVerification(authUser)
        .then(() => {
          setInfoMsg(
            `Enviamos un enlace de verificación a ${authUser.email}. Ábrelo desde tu correo y luego haz clic en "Ya verifiqué mi correo".`
          );
        })
        .catch(() => {
          // User can trigger resend manually if throttled
        });
    }
  }, [needsEmailVerification, authUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const normalized = normalizeEmail(email);
    if (!normalized) {
      setErrorMsg('Ingresa tu correo electrónico.');
      return;
    }

    if (!isAuthorizedLoginEmail(normalized)) {
      setErrorMsg(
        'Acceso denegado: este correo electrónico no está autorizado para ingresar a la aplicación.'
      );
      return;
    }

    if (mode === 'reset') {
      setIsSubmitting(true);
      try {
        await sendPasswordResetEmail(auth, normalized);
        setInfoMsg(
          `Enviamos un enlace para restablecer tu contraseña a ${normalized}. Revisa tu bandeja de entrada o carpeta de Spam.`
        );
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, normalized, password);
        if (!cred.user.emailVerified) {
          try {
            await sendEmailVerification(cred.user);
            autoSentVerificationUidRef.current = cred.user.uid;
            setInfoMsg(
              `Cuenta creada. Enviamos un enlace de verificación a ${normalized} para activar tu acceso.`
            );
          } catch {
            // Handled cleanly in verification screen
          }
        }
      } else {
        await signInWithEmailAndPassword(auth, normalized, password);
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (auth.currentUser.emailVerified) {
        await onVerificationConfirmed();
      } else {
        setErrorMsg(
          'Tu correo aún aparece sin verificar. Haz clic en el enlace que llegó a tu Gmail (revisa Spam) y vuelve a intentar.'
        );
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg(
        `Reenviamos el enlace de verificación a ${auth.currentUser.email}. Revisa tu bandeja de entrada o Spam.`
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    await signOut(auth);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-indigo-200/40 overflow-hidden">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-blue-900 px-6 py-5 text-white border-b border-indigo-500/30">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 via-blue-500 to-cyan-400 text-white flex items-center justify-center font-black text-sm shadow-md ring-1 ring-white/30 shrink-0">
              VS
            </span>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight leading-tight">
                VentasSync CRM
              </h1>
              <p className="text-xs text-indigo-200">
                Surmotor & Lanzoty · Acceso privado
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {needsEmailVerification && authUser ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-indigo-50 border border-indigo-200">
                <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 space-y-1">
                  <p className="font-bold text-slate-900 text-sm">
                    Verifica tu correo electrónico
                  </p>
                  <p>
                    Sesión iniciada como{' '}
                    <strong className="text-indigo-700">{authUser.email}</strong>.
                    Por seguridad, debes confirmar el enlace de verificación enviado a tu bandeja de Gmail antes de acceder a los datos.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isSubmitting ? 'animate-spin' : ''}`} />
                  <span>Ya verifiqué mi correo — Entrar</span>
                </button>

                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" />
                  <span>Reenviar correo de verificación</span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-2 px-4 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar sesión / cambiar correo</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {mode === 'login'
                    ? 'Iniciar sesión'
                    : mode === 'register'
                    ? 'Crear contraseña (primer ingreso)'
                    : 'Restablecer contraseña'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Acceso exclusivo para cuentas autorizadas con correo y contraseña.'
                    : mode === 'register'
                    ? 'Si tu correo está autorizado y es tu primer ingreso, define aquí tu contraseña.'
                    : 'Ingresa tu correo autorizado para recibir un enlace de recuperación.'}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu.correo@gmail.com"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Contraseña
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Confirmar contraseña
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-xs font-extrabold shadow-md shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting
                    ? 'Verificando...'
                    : mode === 'login'
                    ? 'Ingresar al CRM'
                    : mode === 'register'
                    ? 'Crear contraseña y entrar'
                    : 'Enviar enlace de recuperación'}
                </button>
              </form>

              {/* Mode switch links */}
              <div className="pt-3 border-t border-slate-100 flex flex-col gap-2 text-xs text-center">
                {mode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
                    >
                      ¿Primer ingreso? Crear mi contraseña
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-indigo-600 hover:text-indigo-800 font-bold cursor-pointer"
                  >
                    ← Volver a Iniciar Sesión
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
