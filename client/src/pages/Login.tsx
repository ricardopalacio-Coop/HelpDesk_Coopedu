// client/src/pages/Login.tsx
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  CheckCircle,
  ShieldCheck,
  Triangle,
} from "lucide-react";

// URLs fornecidas (com fallback local caso falhem)
const COOPEDU_LOGO_URL =
  "https://aedirlkgmglxotajdnqt.supabase.co/storage/v1/object/sign/image/logo-coopedu%20branco.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV83NjJmMDg0OS01ZTU4LTRmNGItOTMzMS03ZjQ2YmJhYjA4ZjAiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZS9sb2dvLWNvb3BlZHUgYnJhbmNvLnBuZyIsImlhdCI6MTc2NTQ1ODc0NCwiZXhwIjozMzMwMTQ1ODc0NH0.EfmM2MksPEY2lBuzMWyTRtNQnB_w4HeUm0gK87XYgdk";
const SOMOS_COOP_URL =
  "https://aedirlkgmglxotajdnqt.supabase.co/storage/v1/object/sign/image/SomosCoop_2.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV83NjJmMDg0OS01ZTU4LTRmNGItOTMzMS03ZjQ2YmJhYjA4ZjAiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZS9Tb21vc0Nvb3BfMi5wbmciLCJpYXQiOjE3NjU0NTg3NzksImV4cCI6MzMzMDE0NTg3Nzl9.wF5cnHUZS-ko44A8GMIngPqV7pw5Ap8AX11Gxxd9c64";

const loginSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
});

type AuthMode = "login" | "register" | "forgot";

const Login = () => {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [somosCoopError, setSomosCoopError] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_, session) => {
      if (session) setLocation("/");
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setLocation("/");
    });

    return () => subscription.unsubscribe();
  }, [setLocation]);

  const resetForm = () => {
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setIsSuccess(false);
  };

  const switchMode = (newMode: AuthMode) => {
    resetForm();
    setMode(newMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setIsSuccess(false);

    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast({
          title: "Recuperação enviada",
          description: "Verifique sua caixa de entrada.",
        });
        setIsSuccess(true);
        return;
      }

      const validatedData = loginSchema.parse({ email, password });

      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: validatedData.email,
          password: validatedData.password,
        });
        if (error) {
          toast({
            title: "Erro ao entrar",
            description: error.message.includes("Invalid login credentials")
              ? "Email ou senha incorretos"
              : error.message,
            variant: "destructive",
          });
        } else {
          toast({ title: "Sucesso!", description: "Login realizado com sucesso" });
          setIsSuccess(true);
        }
      } else if (mode === "register") {
        if (password !== confirmPassword) {
          toast({
            title: "Erro",
            description: "As senhas não coincidem",
            variant: "destructive",
          });
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: validatedData.email,
          password: validatedData.password,
          options: { emailRedirectTo: `${window.location.origin}/` },
        });
        if (error) {
          toast({
            title: "Erro ao cadastrar",
            description: error.message.includes("User already registered")
              ? "Email já cadastrado. Faça login."
              : error.message,
            variant: "destructive",
          });
        } else {
          toast({
            title: "Cadastro realizado",
            description: "Verifique seu email para confirmar o acesso.",
          });
          setIsSuccess(true);
        }
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          title: "Erro de validação",
          description: error.issues[0]?.message,
          variant: "destructive",
        });
      } else {
        toast({
          title: "Erro",
          description: "Ocorreu um erro inesperado. Tente novamente.",
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const isAuthOnly = useMemo(() => mode === "login" || mode === "forgot", [mode]);

  return (
    <div className="min-h-screen w-full relative flex items-center justify-center overflow-hidden bg-[#020617] font-sans selection:bg-green-500 selection:text-white">
      {/* Fundo dinâmico */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900/20 via-[#020617] to-[#020617]" />
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "linear-gradient(#1e293b 1px, transparent 1px), linear-gradient(90deg, #1e293b 1px, transparent 1px)",
            backgroundSize: "50px 50px",
          }}
        />
        {[
          { id: 1, color: "#16a34a", size: 120, x: "5%", y: "10%", rot: 0, delay: 0 },
          { id: 2, color: "#1e40af", size: 180, x: "-5%", y: "30%", rot: 45, delay: 2 },
          { id: 3, color: "#0ea5e9", size: 100, x: "8%", y: "50%", rot: 15, delay: 4 },
          { id: 4, color: "#166534", size: 150, x: "-2%", y: "80%", rot: -20, delay: 1 },
          { id: 5, color: "#1e40af", size: 160, x: "90%", y: "15%", rot: 180, delay: 3 },
          { id: 6, color: "#22c55e", size: 130, x: "95%", y: "40%", rot: 135, delay: 5 },
          { id: 7, color: "#0369a1", size: 190, x: "85%", y: "70%", rot: 160, delay: 0 },
          { id: 8, color: "#4ade80", size: 90, x: "92%", y: "90%", rot: 190, delay: 2 },
        ].map((shape) => (
          <motion.div
            key={shape.id}
            initial={{ opacity: 0, scale: 0 }}
            animate={{
              opacity: [0.35, 0.7, 0.35],
              y: [0, -30, 0],
              rotate: [shape.rot, shape.rot + 10, shape.rot],
              scale: [1, 1.1, 1],
            }}
            transition={{
              duration: 8 + shape.id,
              repeat: Infinity,
              ease: "easeInOut",
              delay: shape.delay,
            }}
            className="absolute blur-sm"
            style={{ left: shape.x, top: shape.y }}
          >
            <svg width={shape.size} height={shape.size} viewBox="0 0 100 100" fill="none">
              <path d="M50 0L100 100H0L50 0Z" fill={shape.color} fillOpacity="0.6" />
            </svg>
          </motion.div>
        ))}

        {[...Array(20)].map((_, i) => (
          <motion.div
            key={`particle-${i}`}
            className="absolute bg-white rounded-full"
            style={{
              width: `${Math.random() * 3}px`,
              height: `${Math.random() * 3}px`,
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
            animate={{ y: [0, -100], opacity: [0, 0.8, 0] }}
            transition={{
              duration: Math.random() * 10 + 5,
              repeat: Infinity,
              ease: "linear",
            }}
          />
        ))}
      </div>

      {/* Selo SomosCoop */}
      <motion.div
        initial={{ opacity: 0, x: -40 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.8, duration: 0.8 }}
        className="absolute bottom-6 left-6 md:bottom-10 md:left-10 z-20 w-32 md:w-48 group cursor-pointer"
      >
        <div className="absolute inset-0 bg-green-500 blur-2xl opacity-0 group-hover:opacity-20 transition-opacity duration-500" />
        {!somosCoopError ? (
          <img
            src={SOMOS_COOP_URL}
            alt="Somos Coop"
            className="relative z-10 w-full drop-shadow-2xl brightness-110"
            onError={() => setSomosCoopError(true)}
          />
        ) : (
          <div className="relative z-10 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-4 py-2 flex items-center justify-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-green-600 flex items-center justify-center text-white font-bold text-xs">
              CO
            </div>
            <span className="text-white text-xs font-bold tracking-wider">SOMOS COOP</span>
          </div>
        )}
      </motion.div>

      {/* Conteúdo principal */}
      <div className="z-10 w-full max-w-6xl flex flex-col lg:flex-row items-center justify-between p-6 gap-12">
        {/* Texto hero */}
        <motion.div
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          className="hidden lg:block flex-1 text-white space-y-6"
        >
          <div className="inline-flex items-center space-x-2 bg-white/10 px-4 py-2 rounded-full border border-white/10 backdrop-blur-md">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500" />
            </span>
            <span className="text-sm font-medium tracking-wide text-green-300 uppercase">Sistema Operacional</span>
          </div>

          <h1 className="text-6xl font-black tracking-tight leading-tight bg-gradient-to-r from-white via-blue-100 to-slate-400 bg-clip-text text-transparent">
            Help Desk <br />
            <span className="text-blue-500">Cooperativas</span>
          </h1>

          <p className="text-lg text-slate-400 max-w-lg leading-relaxed border-l-4 border-green-500 pl-4">
            Plataforma unificada para gestão de tickets e suporte. Agilidade e segurança para conectar quem coopera.
          </p>
        </motion.div>

        {/* Card de login */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="w-full max-w-[460px] relative group"
        >
          <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 via-green-500 to-blue-500 rounded-[2rem] opacity-30 group-hover:opacity-70 blur transition duration-1000 group-hover:duration-200" />
          <div className="relative bg-[#0b1121]/90 backdrop-blur-xl border border-white/10 rounded-[1.9rem] p-8 shadow-2xl overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-green-500/10 rounded-bl-full blur-2xl" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-blue-500/10 rounded-tr-full blur-2xl" />

            <div className="text-center mb-8 relative flex flex-col items-center">
              <motion.div
                initial={{ scale: 0.92 }}
                animate={{ scale: 1 }}
                transition={{ repeat: Infinity, repeatType: "reverse", duration: 2 }}
                className="inline-block"
              >
                {!logoError ? (
                  <img
                    src={COOPEDU_LOGO_URL}
                    alt="Coopedu"
                    className="h-14 mx-auto mb-2 object-contain drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]"
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <div className="h-14 w-14 mb-2 relative mx-auto flex items-center justify-center">
                    <Triangle className="absolute text-blue-600 fill-current w-14 h-14 rotate-180 opacity-80" />
                    <Triangle className="absolute text-green-500 fill-current w-10 h-10 translate-y-1" />
                  </div>
                )}
              </motion.div>
              {logoError && <h1 className="text-2xl font-bold text-white tracking-tighter">coopedu</h1>}

              <h2 className="text-white text-xl font-bold mt-4">
                {mode === "login" && "Bem-vindo de volta"}
                {mode === "register" && "Criar nova conta"}
                {mode === "forgot" && "Recuperar acesso"}
              </h2>
              <p className="text-slate-400 text-sm">
                {mode === "forgot" ? "Informe seu e-mail para recuperar a senha." : "Insira suas credenciais para acessar"}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
              <div className="space-y-2">
                <label className="text-xs uppercase font-bold text-blue-400 ml-1 tracking-wider">E-mail Corporativo</label>
                <div className="relative group/input">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-500">
                    <Mail className="h-5 w-5" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="block w-full pl-12 pr-4 py-4 bg-[#141b2d] border border-slate-700/50 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-inner"
                    placeholder="voce@coopedu.com.br"
                    required
                  />
                </div>
              </div>

              {mode !== "forgot" && (
                <div className="space-y-2">
                  <div className="flex justify-between ml-1">
                    <label className="text-xs uppercase font-bold text-blue-400 tracking-wider">Senha</label>
                    {isAuthOnly && (
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="text-xs text-slate-400 hover:text-white transition-colors"
                      >
                        Esqueceu?
                      </button>
                    )}
                  </div>
                  <div className="relative group/input">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-500">
                      <Lock className="h-5 w-5" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="block w-full pl-12 pr-12 py-4 bg-[#141b2d] border border-slate-700/50 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-inner"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-500 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === "register" && (
                <div className="space-y-2">
                  <label className="text-xs uppercase font-bold text-blue-400 ml-1 tracking-wider">Confirmar Senha</label>
                  <div className="relative group/input">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-500">
                      <Lock className="h-5 w-5" />
                    </div>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="block w-full pl-12 pr-4 py-4 bg-[#141b2d] border border-slate-700/50 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-inner"
                      placeholder="Repita sua senha"
                      required
                    />
                  </div>
                </div>
              )}

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.985 }}
                type="submit"
                disabled={loading}
                className={`w-full py-4 px-6 rounded-xl font-bold text-white text-lg relative overflow-hidden group transition-all duration-300 ${
                  isSuccess ? "bg-green-600" : "bg-gradient-to-r from-blue-600 to-blue-800"
                }`}
              >
                <div className="absolute top-0 -left-full w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12 group-hover:animate-[shimmer_1.5s_infinite]" />
                <div className="relative flex items-center justify-center">
                  <AnimatePresence mode="wait">
                    {loading ? (
                      <motion.div
                        key="loading"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="flex items-center space-x-2"
                      >
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span>Autenticando...</span>
                      </motion.div>
                    ) : isSuccess ? (
                      <motion.div
                        key="success"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex items-center space-x-2"
                      >
                        <CheckCircle className="w-6 h-6" />
                        <span>Autorizado</span>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="default"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex items-center space-x-2"
                      >
                        <span>
                          {mode === "login" && "Entrar no Sistema"}
                          {mode === "register" && "Criar Conta"}
                          {mode === "forgot" && "Enviar E-mail"}
                        </span>
                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.button>
            </form>

            <div className="mt-6 text-center text-sm text-slate-400 space-y-2">
              {mode === "login" && (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className="text-blue-300 hover:text-white font-semibold transition-colors"
                  >
                    Criar conta
                  </button>
                  <div>
                    <button
                      type="button"
                      onClick={() => switchMode("forgot")}
                      className="text-slate-400 hover:text-white transition-colors"
                    >
                      Esqueceu sua senha?
                    </button>
                  </div>
                </>
              )}
              {mode === "register" && (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="text-blue-300 hover:text-white font-semibold transition-colors"
                >
                  Já tem conta? Entrar
                </button>
              )}
              {mode === "forgot" && (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="text-blue-300 hover:text-white font-semibold transition-colors"
                >
                  Voltar para o login
                </button>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-slate-800 text-center">
              <div className="flex items-center justify-center space-x-2 text-slate-500 text-xs uppercase tracking-widest font-semibold">
                <ShieldCheck className="w-4 h-4 text-green-500" />
                <span>Ambiente Seguro</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="absolute bottom-4 text-center w-full z-10 pointer-events-none">
        <p className="text-slate-600 text-[10px] uppercase tracking-[0.2em]">Help Desk Cooperativas © 2025</p>
      </div>
    </div>
  );
};

export default Login;
