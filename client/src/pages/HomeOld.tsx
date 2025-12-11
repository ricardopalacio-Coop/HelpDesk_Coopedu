import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  Ticket, 
  Moon, 
  Sun, 
  TrendingUp, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  MoreVertical,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  MessageCircle,
  ShieldCheck,
  Calendar as CalendarIcon,
  ChevronDown,
  X
} from 'lucide-react';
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
  LabelList
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

// --- MOCK DATA FOR CHARTS ---
// Gerando dados para as 24h do dia
const generateDailyData = () => {
  const data = [];
  for (let i = 0; i < 24; i++) {
    // Simulando um pico comercial entre 8h e 18h
    let tickets = Math.floor(Math.random() * 5); // Madrugada calma
    if (i >= 8 && i <= 18) {
      tickets = Math.floor(Math.random() * 15) + 5; // Horário comercial movimentado
    }
    const hour = i.toString().padStart(2, '0') + 'h';
    data.push({ name: hour, tickets });
  }
  return data;
};

const chartData = {
  diario: generateDailyData(),
  semanal: [
    { name: 'Seg', tickets: 12 },
    { name: 'Ter', tickets: 19 },
    { name: 'Qua', tickets: 15 },
    { name: 'Qui', tickets: 25 },
    { name: 'Sex', tickets: 32 },
    { name: 'Sáb', tickets: 10 },
    { name: 'Dom', tickets: 5 },
  ],
  quinzenal: [
    { name: '01-03', tickets: 20 },
    { name: '04-06', tickets: 35 },
    { name: '07-09', tickets: 28 },
    { name: '10-12', tickets: 45 },
    { name: '13-15', tickets: 30 },
  ],
  mensal: [
    { name: 'Sem 1', tickets: 45 },
    { name: 'Sem 2', tickets: 52 },
    { name: 'Sem 3', tickets: 38 },
    { name: 'Sem 4', tickets: 60 },
  ],
  anual: [
    { name: 'Jan', tickets: 120 },
    { name: 'Fev', tickets: 135 },
    { name: 'Mar', tickets: 160 },
    { name: 'Abr', tickets: 140 },
    { name: 'Mai', tickets: 180 },
    { name: 'Jun', tickets: 195 },
    { name: 'Jul', tickets: 210 },
    { name: 'Ago', tickets: 200 },
    { name: 'Set', tickets: 230 },
    { name: 'Out', tickets: 250 },
    { name: 'Nov', tickets: 240 },
    { name: 'Dez', tickets: 280 },
  ],
  personalizado: [
     { name: 'Dia 1', tickets: 10 }, 
     { name: 'Dia 2', tickets: 15 }, 
     { name: 'Dia 3', tickets: 8 },
     { name: 'Dia 4', tickets: 22 },
  ]
};

const dataStatus = [
  { name: 'Abertos', value: 12, color: '#3B82F6' }, // Blue
  { name: 'Aguardando', value: 8, color: '#F59E0B' }, // Amber
  { name: 'Resolvidos', value: 37, color: '#10B981' }, // Emerald
];

const initialTickets = [
  { id: '#20251211-4344', status: 'fechado', priority: 'media', subject: 'Atendimento via WhatsApp (QR)', client: 'TechSolutions Ltd', date: '10/12/2025' },
  { id: '#20251210-3475', status: 'aberto', priority: 'alta', subject: 'Erro no servidor de banco de dados', client: 'Cooperativa Alpha', date: '10/12/2025' },
  { id: '#20251210-8782', status: 'aguardando', priority: 'baixa', subject: 'Solicitação de novo contrato', client: 'João Silva', date: '09/12/2025' },
  { id: '#20251209-1122', status: 'resolvido', priority: 'media', subject: 'Dúvida sobre fatura', client: 'Marina Costa', date: '08/12/2025' },
  { id: '#20251208-9988', status: 'aberto', priority: 'alta', subject: 'Sistema fora do ar', client: 'Logística Express', date: '08/12/2025' },
];

// --- COMPONENTS ---

const DateFilter = ({ selected, onChange, darkMode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showCustomRange, setShowCustomRange] = useState(false);
  const menuRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
        if (selected !== 'personalizado') setShowCustomRange(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuRef, selected]);

  const options = [
    { id: 'diario', label: 'Diário (Hoje)' },
    { id: 'semanal', label: 'Semanal' },
    { id: 'quinzenal', label: 'Quinzenal' },
    { id: 'mensal', label: 'Mensal' },
    { id: 'anual', label: 'Anual' },
    { id: 'personalizado', label: 'Personalizado' },
  ];

  const handleSelect = (id) => {
    if (id === 'personalizado') {
      setShowCustomRange(true);
      setIsOpen(false); // Fecha o menu principal, mas abre o modal/popover de data
    } else {
      onChange(id);
      setIsOpen(false);
      setShowCustomRange(false);
    }
  };

  const currentLabel = options.find(opt => opt.id === selected)?.label;

  return (
    <div className="relative" ref={menuRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all shadow-sm min-w-[160px] justify-between"
      >
        <div className="flex items-center gap-2">
          <CalendarIcon size={18} className="text-blue-500" />
          <span className="text-sm font-medium">{currentLabel}</span>
        </div>
        <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute top-full right-0 mt-2 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50"
          >
            <div className="py-1">
              {options.map((option) => (
                <button
                  key={option.id}
                  onClick={() => handleSelect(option.id)}
                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-2
                    ${selected === option.id 
                      ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium' 
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  {selected === option.id && <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                  {option.label}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Date Range Popover */}
      <AnimatePresence>
        {showCustomRange && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute top-full right-0 mt-2 p-4 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 z-50 w-72"
          >
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">Período Personalizado</h4>
              <button onClick={() => setShowCustomRange(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Data Início</label>
                <input type="date" className="w-full text-sm p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Data Fim</label>
                <input type="date" className="w-full text-sm p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <button 
                onClick={() => {
                  onChange('personalizado');
                  setShowCustomRange(false);
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 rounded-lg transition-colors"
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

const AnimatedCounter = ({ value }) => {
  const [count, setCount] = useState(0);
  
  useEffect(() => {
    let start = 0;
    const end = parseInt(value.toString().substring(0, 3));
    if (start === end) return;

    let timer = setInterval(() => {
      start += 1;
      setCount(start);
      if (start === end) clearInterval(timer);
    }, 20);

    return () => clearInterval(timer);
  }, [value]);

  return <span>{count}</span>;
};

const StatCard = ({ title, value, subtext, icon: Icon, color, trend, delay }) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: delay }}
      className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 relative overflow-hidden group hover:shadow-lg transition-all duration-300"
    >
      <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity duration-300 text-${color}-500 transform group-hover:scale-110`}>
        <Icon size={80} />
      </div>
      
      <div className="relative z-10">
        <div className="flex justify-between items-start mb-4">
          <div className={`p-3 rounded-xl bg-${color}-100 dark:bg-${color}-900/30 text-${color}-600 dark:text-${color}-400`}>
            <Icon size={24} />
          </div>
          {trend && (
            <div className={`flex items-center text-xs font-bold ${trend > 0 ? 'text-emerald-500' : 'text-rose-500'} bg-slate-50 dark:bg-slate-700 px-2 py-1 rounded-full`}>
              {trend > 0 ? <ArrowUpRight size={14} className="mr-1" /> : <ArrowDownRight size={14} className="mr-1" />}
              {Math.abs(trend)}%
            </div>
          )}
        </div>
        
        <h3 className="text-slate-500 dark:text-slate-400 text-sm font-medium uppercase tracking-wider">{title}</h3>
        <div className="text-3xl font-bold text-slate-800 dark:text-white mt-1 mb-1">
          <AnimatedCounter value={value} />
        </div>
        <p className="text-xs text-slate-400 dark:text-slate-500">{subtext}</p>
      </div>
    </motion.div>
  );
};

const StatusBadge = ({ status }) => {
  const styles = {
    aberto: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800',
    fechado: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-600',
    resolvido: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
    aguardando: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  };

  const labels = {
    aberto: 'Em Aberto',
    fechado: 'Fechado',
    resolvido: 'Resolvido',
    aguardando: 'Aguardando',
  };

  const style = styles[status.toLowerCase()] || styles.fechado;
  const label = labels[status.toLowerCase()] || status;

  return (
    <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${style}`}>
      {label}
    </span>
  );
};

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [timeFilter, setTimeFilter] = useState('diario');

  // Toggle Dark Mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Logic for Dynamic Welcome Message
  const getWelcomeText = () => {
    const texts = {
      diario: 'resumo de hoje',
      semanal: 'resumo semanal',
      quinzenal: 'resumo quinzenal',
      mensal: 'resumo mensal',
      anual: 'resumo anual',
      personalizado: 'resumo do período',
    };
    return texts[timeFilter] || 'resumo de hoje';
  };

  // Filter Logic
  const filteredTickets = initialTickets.filter(ticket => {
    const matchesStatus = filterStatus === 'all' || 
                          (filterStatus === 'abertos' && (ticket.status === 'aberto' || ticket.status === 'aguardando')) ||
                          (filterStatus === 'finalizados' && (ticket.status === 'fechado' || ticket.status === 'resolvido'));
    
    return matchesStatus;
  });

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-800'} font-sans`}>
      
      {/* MAIN CONTENT */}
      <main className="w-full max-w-[1400px] mx-auto p-4 md:p-8 min-h-screen">
        
        {/* HEADER */}
        <header className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
               <div className="bg-blue-600 p-1.5 rounded-lg inline-flex md:hidden">
                  <LayoutDashboard className="text-white" size={18} />
               </div>
               Dashboard Geral
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm">
              Bem-vindo de volta! Aqui está o <span className="font-medium text-blue-600 dark:text-blue-400">{getWelcomeText()}</span>.
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto flex-wrap md:flex-nowrap">
            {/* NEW FILTER COMPONENT */}
            <DateFilter selected={timeFilter} onChange={setTimeFilter} darkMode={darkMode} />

            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden md:block"></div>

            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
            >
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </header>

        {/* STATS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard 
            title="Tickets Abertos" 
            value="12" 
            subtext="Em atendimento" 
            icon={Ticket} 
            color="blue" 
            trend={12} 
            delay={0.1} 
          />
          <StatCard 
            title="Aguardando" 
            value="8" 
            subtext="Pendentes de resposta" 
            icon={Clock} 
            color="amber" 
            trend={-5} 
            delay={0.2} 
          />
          <StatCard 
            title="Resolvidos" 
            value="37" 
            subtext="Finalizados esta semana" 
            icon={CheckCircle2} 
            color="emerald" 
            trend={24} 
            delay={0.3} 
          />
          <StatCard 
            title="Tickets Válidos" 
            value="35" 
            subtext="Auditados e aprovados" 
            icon={ShieldCheck} 
            color="violet" 
            delay={0.4} 
          />
        </div>

        {/* CHARTS SECTION */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Main Chart */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="lg:col-span-2 bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-lg text-slate-800 dark:text-white flex items-center gap-2">
                Fluxo de Atendimentos
                <span className="text-xs font-normal text-slate-400 bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded-md capitalize">
                   {timeFilter}
                </span>
              </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData[timeFilter] || chartData['diario']} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorTickets" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={darkMode ? '#334155' : '#e2e8f0'} />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: darkMode ? '#94a3b8' : '#64748b'}} 
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: darkMode ? '#94a3b8' : '#64748b'}}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: darkMode ? '#1e293b' : '#fff', borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Area type="monotone" dataKey="tickets" stroke="#3B82F6" strokeWidth={3} fillOpacity={1} fill="url(#colorTickets)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Donut Chart */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.6 }}
            className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col items-center justify-center"
          >
             <h3 className="font-bold text-lg text-slate-800 dark:text-white self-start mb-4">Status Atual</h3>
             <div className="w-full h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dataStatus}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                      label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                    >
                      {dataStatus.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: darkMode ? '#1e293b' : '#fff', borderRadius: '8px', border: 'none' }}/>
                    <Legend verticalAlign="bottom" height={36} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
             </div>
             <div className="mt-4 text-center">
                <p className="text-3xl font-bold text-slate-800 dark:text-white">57</p>
                <p className="text-sm text-slate-500">Total de Tickets</p>
             </div>
          </motion.div>
        </div>

        {/* TICKET LIST SECTION */}
        <motion.div 
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ duration: 0.5, delay: 0.7 }}
           className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden"
        >
          <div className="p-6 border-b border-slate-100 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-lg text-slate-800 dark:text-white flex items-center gap-2">
                Tickets Recentes
                <span className="text-xs font-normal bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded-full">Ao vivo</span>
              </h3>
              <p className="text-sm text-slate-500">Últimos atendimentos registrados no sistema</p>
            </div>
            
            <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
              <button 
                onClick={() => setFilterStatus('all')}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${filterStatus === 'all' ? 'bg-white dark:bg-slate-600 text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
              >
                Todos
              </button>
              <button 
                onClick={() => setFilterStatus('abertos')}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${filterStatus === 'abertos' ? 'bg-white dark:bg-slate-600 text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
              >
                Abertos
              </button>
              <button 
                onClick={() => setFilterStatus('finalizados')}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${filterStatus === 'finalizados' ? 'bg-white dark:bg-slate-600 text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
              >
                Finalizados
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider">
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
                  {filteredTickets.map((ticket) => (
                    <motion.tr 
                      key={ticket.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      layout
                      className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors group cursor-pointer"
                    >
                      <td className="p-4 text-sm font-medium text-slate-600 dark:text-slate-300">
                        {ticket.id}
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-slate-800 dark:text-white text-sm">{ticket.subject}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                          <Users size={12} /> {ticket.client}
                        </div>
                      </td>
                      <td className="p-4">
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td className="p-4">
                        <span className={`text-xs font-bold ${
                          ticket.priority === 'alta' ? 'text-rose-500' : 
                          ticket.priority === 'media' ? 'text-amber-500' : 'text-slate-400'
                        }`}>
                          {ticket.priority.toUpperCase()}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-slate-500 dark:text-slate-400">
                        {ticket.date}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button className="p-2 text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg">
                            <MessageCircle size={16} />
                          </button>
                          <button className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg">
                            <MoreVertical size={16} />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
                {filteredTickets.length === 0 && (
                   <tr>
                     <td colSpan="6" className="p-8 text-center text-slate-500">
                        Nenhum ticket encontrado com estes filtros.
                     </td>
                   </tr>
                )}
              </tbody>
            </table>
          </div>
          
          <div className="p-4 border-t border-slate-100 dark:border-slate-700 flex justify-center">
            <button className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1 transition-transform hover:translate-y-1">
              Ver todos os registros <ArrowUpRight size={14} />
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

