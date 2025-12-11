import React, { useEffect, useMemo, useRef, useState } from "react";
import { Layout } from "@/components/Layout";
import { trpc } from "@/lib/trpc";
import {
  LayoutDashboard,
  Users,
  FileText,
  Ticket,
  Moon,
  Sun,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Calendar as CalendarIcon,
  ChevronDown,
  X,
  MessageCircle,
  MoreVertical,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type TicketListItem = {
  id: number;
  protocol: string;
  status: string;
  priority: "baixa" | "media" | "alta" | "urgente";
  description?: string | null;
  cooperadoName?: string | null;
  createdAt?: string | Date;
  openedAt?: string | Date;
};

const badgeColors: Record<string, string> = {
  aberto: "bg-blue-100 text-blue-700 border-blue-200",
  em_andamento: "bg-sky-100 text-sky-700 border-sky-200",
  aguardando: "bg-amber-100 text-amber-700 border-amber-200",
  aguardando_cooperado: "bg-amber-100 text-amber-700 border-amber-200",
  aguardando_departamento: "bg-amber-100 text-amber-700 border-amber-200",
  resolvido: "bg-emerald-100 text-emerald-700 border-emerald-200",
  fechado: "bg-slate-100 text-slate-700 border-slate-200",
};

const priorityColors: Record<string, string> = {
  baixa: "text-slate-500",
  media: "text-amber-500",
  alta: "text-rose-500",
  urgente: "text-red-600",
};

// --- MOCK CHART DATA (como no prompt) ---
const generateDailyData = () => {
  const data = [];
  for (let i = 0; i < 24; i++) {
    let tickets = Math.floor(Math.random() * 5);
    if (i >= 8 && i <= 18) tickets = Math.floor(Math.random() * 15) + 5;
    const hour = i.toString().padStart(2, "0") + "h";
    data.push({ name: hour, tickets });
  }
  return data;
};

const chartData = {
  diario: generateDailyData(),
  semanal: [
    { name: "Seg", tickets: 12 },
    { name: "Ter", tickets: 19 },
    { name: "Qua", tickets: 15 },
    { name: "Qui", tickets: 25 },
    { name: "Sex", tickets: 32 },
    { name: "Sáb", tickets: 10 },
    { name: "Dom", tickets: 5 },
  ],
  mensal: [
    { name: "Sem 1", tickets: 45 },
    { name: "Sem 2", tickets: 52 },
    { name: "Sem 3", tickets: 38 },
    { name: "Sem 4", tickets: 60 },
  ],
};

const dataStatusMock = [
  { name: "Abertos", value: 12, color: "#3B82F6" },
  { name: "Aguardando", value: 8, color: "#F59E0B" },
  { name: "Resolvidos", value: 37, color: "#10B981" },
];

// Animated Counter
const AnimatedCounter = ({ value }: { value: number | string }) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const end = parseInt(value.toString().substring(0, 3));
    if (start === end) return;
    const timer = setInterval(() => {
      start += 1;
      setCount(start);
      if (start === end) clearInterval(timer);
    }, 15);
    return () => clearInterval(timer);
  }, [value]);
  return <span>{count}</span>;
};

// Date Filter
const DateFilter = ({ selected, onChange, darkMode }: { selected: string; onChange: (val: string) => void; darkMode: boolean }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        if (selected !== "personalizado") setShowCustom(false);
      }
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [selected]);

  const options = [
    { id: "diario", label: "Diário (Hoje)" },
    { id: "semanal", label: "Semanal" },
    { id: "mensal", label: "Mensal" },
    { id: "anual", label: "Anual" },
    { id: "personalizado", label: "Personalizado" },
  ];

  const currentLabel = options.find((o) => o.id === selected)?.label || "Diário (Hoje)";

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen((v) => !v)}
        className={cn(
          "flex items-center gap-2 px-4 py-2 bg-white border rounded-lg text-slate-700 hover:bg-slate-50 shadow-sm",
          darkMode && "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
        )}
      >
        <CalendarIcon size={16} className="text-blue-600" />
        <span className="text-sm font-medium">{currentLabel}</span>
        <ChevronDown size={14} className={cn("transition-transform", isOpen && "rotate-180")} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className={cn(
              "absolute right-0 mt-2 w-56 bg-white border rounded-xl shadow-lg z-50 overflow-hidden",
              darkMode && "bg-slate-800 border-slate-700"
            )}
          >
            {options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  if (opt.id === "personalizado") {
                    setShowCustom(true);
                    setIsOpen(false);
                  } else {
                    onChange(opt.id);
                    setIsOpen(false);
                  }
                }}
                className={cn(
                  "w-full text-left px-4 py-2 text-sm hover:bg-slate-50",
                  darkMode && "hover:bg-slate-700",
                  selected === opt.id && (darkMode ? "bg-blue-900/30 text-blue-300" : "bg-blue-50 text-blue-600 font-semibold")
                )}
              >
                {opt.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCustom && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            className={cn(
              "absolute right-0 mt-2 w-72 bg-white border rounded-xl shadow-xl p-4 z-50",
              darkMode && "bg-slate-800 border-slate-700"
            )}
          >
            <div className="flex justify-between items-center mb-2">
              <p className="text-sm font-semibold">Período Personalizado</p>
              <button onClick={() => setShowCustom(false)} className="text-slate-400 hover:text-slate-600">
                <X size={14} />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="date"
                className={cn(
                  "w-full text-sm p-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500",
                  darkMode && "bg-slate-900 border-slate-700 text-slate-100"
                )}
              />
              <input
                type="date"
                className={cn(
                  "w-full text-sm p-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500",
                  darkMode && "bg-slate-900 border-slate-700 text-slate-100"
                )}
              />
              <button
                onClick={() => {
                  onChange("personalizado");
                  setShowCustom(false);
                }}
                className="w-full py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
              >
                Aplicar Filtro
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

type StatColor = "blue" | "amber" | "emerald" | "violet";

const colorTokens: Record<
  StatColor,
  {
    iconBg: string;
    ghost: string;
  }
> = {
  blue: { iconBg: "bg-blue-100 text-blue-600", ghost: "text-blue-200" },
  amber: { iconBg: "bg-amber-100 text-amber-600", ghost: "text-amber-200" },
  emerald: { iconBg: "bg-emerald-100 text-emerald-600", ghost: "text-emerald-200" },
  violet: { iconBg: "bg-violet-100 text-violet-600", ghost: "text-violet-200" },
};

// Stat Card
const StatCard = ({
  title,
  value,
  subtext,
  icon: Icon,
  color,
  trend,
  delay = 0,
}: {
  title: string;
  value: number | string;
  subtext: string;
  icon: React.ComponentType<{ size?: number }>;
  color: StatColor;
  trend?: number;
  delay?: number;
}) => {
  const tokens = colorTokens[color] || colorTokens.blue;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay }}
      className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-[0_6px_16px_rgba(15,23,42,0.06)] p-5 relative overflow-hidden"
    >
      <div className={cn("absolute -right-3 -top-2 opacity-30", tokens.ghost)}>
        <Icon size={86} strokeWidth={1.4} />
      </div>
      <div className="relative z-10 space-y-3">
        <div className="flex justify-between items-start">
          <div className={cn("p-3 rounded-xl inline-flex", tokens.iconBg)}>
            <Icon size={22} />
          </div>
          {trend !== undefined && (
            <div
              className={cn(
                "px-2 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 border",
                trend >= 0 ? "text-emerald-600 bg-emerald-50 border-emerald-100" : "text-rose-500 bg-rose-50 border-rose-100"
              )}
            >
              {trend >= 0 ? "↑" : "↓"} {Math.abs(trend)}%
            </div>
          )}
        </div>
        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
          <AnimatedCounter value={value} />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtext}</p>
      </div>
    </motion.div>
  );
};

const StatusBadge = ({ status }: { status: string }) => {
  const key = status?.toLowerCase?.() || "fechado";
  return (
    <span className={cn("px-2 py-1 rounded-full text-xs font-semibold border", badgeColors[key] || badgeColors.fechado)}>
      {String(status || "").replace(/_/g, " ")}
    </span>
  );
};

export default function Home() {
  const { data: tickets, isLoading: loadingTickets } = trpc.tickets.list.useQuery();
  const { data: cooperados } = trpc.cooperados.list.useQuery();
  const { data: contracts } = trpc.contracts.list.useQuery();

  const [filterStatus, setFilterStatus] = useState<"all" | "abertos" | "finalizados">("all");
  const [timeFilter, setTimeFilter] = useState<"diario" | "semanal" | "mensal" | "anual" | "personalizado">("diario");
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const list = (tickets as TicketListItem[]) || [];
  const abertos = list.filter((t) => t.status === "aberto" || t.status === "em_andamento").length;
  const aguardando = list.filter((t) => t.status.startsWith("aguardando")).length;
  const resolvidos = list.filter((t) => t.status === "resolvido" || t.status === "fechado").length;
  const total = list.length;

  const stats = [
    { title: "Tickets Abertos", value: abertos, subtext: "Em atendimento", icon: Ticket, color: "blue", trend: 12 },
    { title: "Aguardando", value: aguardando, subtext: "Pendentes de resposta", icon: Clock, color: "amber", trend: -5 },
    { title: "Resolvidos", value: resolvidos, subtext: "Finalizados esta semana", icon: CheckCircle2, color: "emerald", trend: 24 },
    { title: "Tickets Válidos", value: total, subtext: "Auditados e aprovados", icon: ShieldCheck, color: "violet" },
  ];

  const donutData =
    total > 0
      ? [
          { name: "Abertos", value: abertos, color: "#3B82F6" },
          { name: "Aguardando", value: aguardando, color: "#F59E0B" },
          { name: "Resolvidos", value: resolvidos, color: "#10B981" },
        ]
      : dataStatusMock;

  const filteredTickets = useMemo(() => {
    return list.filter((ticket) => {
      if (filterStatus === "abertos") {
        return (
          ticket.status === "aberto" ||
          ticket.status === "em_andamento" ||
          ticket.status === "aguardando_cooperado" ||
          ticket.status === "aguardando_departamento" ||
          ticket.status === "aguardando"
        );
      }
      if (filterStatus === "finalizados") {
        return ticket.status === "resolvido" || ticket.status === "fechado";
      }
      return true;
    });
  }, [list, filterStatus]);

  const welcomeText = useMemo(() => {
    const texts: Record<string, string> = {
      diario: "resumo de hoje",
      semanal: "resumo semanal",
      mensal: "resumo mensal",
      anual: "resumo anual",
      personalizado: "resumo do período",
    };
    return texts[timeFilter] || "resumo de hoje";
  }, [timeFilter]);

  return (
    <Layout>
      <div className={cn("min-h-screen transition-colors duration-300", darkMode ? "bg-slate-900 text-slate-100" : "bg-slate-50 text-slate-800")}>
        <main className="w-full max-w-[1400px] mx-auto p-4 md:p-8 space-y-6">
          {/* HEADER */}
          <header className="flex flex-col md:flex-row justify-between items-center mb-2 gap-4">
            <div>
              <h1 className="text-2xl font-bold flex items-center gap-2">
                <LayoutDashboard className="text-blue-600" size={20} />
                Dashboard Geral
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Bem-vindo de volta! Aqui está o <span className="text-blue-600 dark:text-blue-400 font-semibold">{welcomeText}</span>.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <DateFilter selected={timeFilter} onChange={setTimeFilter} darkMode={darkMode} />
              <button
                className={cn(
                  "p-2 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-blue-600",
                  darkMode && "bg-slate-800 border-slate-700"
                )}
                aria-label="Tema"
                onClick={() => setDarkMode((v) => !v)}
              >
                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </header>

          {/* KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((stat, idx) => (
              <StatCard key={stat.title} {...stat} delay={0.05 * idx} />
            ))}
          </div>

          {/* GRÁFICOS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 border border-slate-100 dark:border-slate-800 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle>Fluxo de Atendimentos</CardTitle>
                <CardDescription>Distribuição dos tickets no período</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData[timeFilter] || chartData.diario} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorTickets" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={darkMode ? "#334155" : "#e2e8f0"} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: darkMode ? "#94a3b8" : "#64748b" }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: darkMode ? "#94a3b8" : "#64748b" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? "#0f172a" : "#fff",
                          borderRadius: "10px",
                          border: "none",
                          boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
                        }}
                      />
                      <Area type="monotone" dataKey="tickets" stroke="#3B82F6" strokeWidth={3} fillOpacity={1} fill="url(#colorTickets)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-slate-100 dark:border-slate-800 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle>Status Atual</CardTitle>
                <CardDescription>Visão consolidada</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-4">
                <div className="w-full h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={82}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                        labelLine={false}
                        label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                      >
                        {donutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: darkMode ? "#0f172a" : "#fff", borderRadius: "8px", border: "none" }} />
                      <Legend verticalAlign="bottom" height={32} iconType="circle" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="text-center">
                  <p className="text-3xl font-bold text-slate-900 dark:text-white">{total || donutData.reduce((a, b) => a + b.value, 0)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total de Tickets</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* COOPERADOS / CONTRATOS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users size={18} />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Cooperados</p>
                <p className="text-xl font-semibold text-slate-900 dark:text-white">{cooperados?.length ?? 0}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Cadastrados no sistema</p>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText size={18} />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Contratos</p>
                <p className="text-xl font-semibold text-slate-900 dark:text-white">{contracts?.length ?? 0}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ativos e inativos</p>
              </div>
            </div>
          </div>

          {/* TABELA */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  Tickets Recentes
                  <span className="text-xs bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded-full">Ao vivo</span>
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">Últimos atendimentos registrados no sistema</p>
              </div>
              <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                {(["all", "abertos", "finalizados"] as const).map((key) => (
                  <button
                    key={key}
                    onClick={() => setFilterStatus(key)}
                    className={cn(
                      "px-4 py-1.5 rounded-lg text-sm font-medium transition-all",
                      filterStatus === key ? "bg-white text-blue-600 shadow-sm dark:bg-slate-600" : "text-slate-500 hover:text-slate-700 dark:text-slate-300"
                    )}
                  >
                    {key === "all" ? "Todos" : key === "abertos" ? "Abertos" : "Finalizados"}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-300 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="p-4 font-semibold">ID</th>
                    <th className="p-4 font-semibold">Assunto / Cliente</th>
                    <th className="p-4 font-semibold">Status</th>
                    <th className="p-4 font-semibold">Prioridade</th>
                    <th className="p-4 font-semibold">Data</th>
                    <th className="p-4 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  <AnimatePresence>
                    {loadingTickets ? (
                      <tr>
                        <td colSpan={6} className="p-6">
                          <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                              <Skeleton key={i} className="h-12 w-full" />
                            ))}
                          </div>
                        </td>
                      </tr>
                    ) : filteredTickets.length > 0 ? (
                      filteredTickets.slice(0, 6).map((ticket) => {
                        const statusKey = String(ticket.status || "").toLowerCase();
                        const priorityKey = String(ticket.priority || "").toLowerCase();
                        const createdAtLabel = ticket?.createdAt
                          ? new Date(ticket.createdAt as any).toLocaleDateString("pt-BR")
                          : ticket?.openedAt
                          ? new Date(ticket.openedAt as any).toLocaleDateString("pt-BR")
                          : "--";
                        return (
                          <motion.tr
                            key={ticket.id ?? ticket.protocol}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            layout
                            className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors group cursor-pointer"
                          >
                            <td className="p-4 text-sm font-medium text-slate-700 dark:text-slate-200">#{ticket.protocol || ticket.id}</td>
                            <td className="p-4">
                              <div className="font-medium text-slate-900 dark:text-white text-sm">{ticket.description || "Sem assunto"}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                                <Users size={12} /> {ticket.cooperadoName || "Não informado"}
                              </div>
                            </td>
                            <td className="p-4">
                              <StatusBadge status={statusKey} />
                            </td>
                            <td className="p-4">
                              <span className={cn("text-xs font-bold", priorityColors[priorityKey] || "text-slate-500")}>
                                {ticket.priority ? String(ticket.priority).toUpperCase() : "--"}
                              </span>
                            </td>
                            <td className="p-4 text-sm text-slate-500 dark:text-slate-400">{createdAtLabel}</td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button className="p-2 text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg">
                                  <MessageCircle size={16} />
                                </button>
                                <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg">
                                  <MoreVertical size={16} />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500 dark:text-slate-300">
                          Nenhum ticket encontrado.
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </Layout>
  );
}

