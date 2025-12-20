import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Ticket,
  Users,
  FileText,
  Building2,
  MessageSquare,
  Settings,
  BarChart3,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  User,
  UserCog,
  Briefcase,
  MessageCircle,
  Upload,
  Plug,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSupabaseAuth } from "@/_core/hooks/useSupabaseAuth";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type NavItem = {
  name: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
  inDevelopment?: boolean;
  submenu?: NavItem[];
};

const navigation: NavItem[] = [
  {
    name: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    roles: ["admin", "SuperAdmin", "gerente", "atendente"],
  },
  {
    name: "Tickets",
    href: "/tickets",
    icon: Ticket,
    roles: ["admin", "SuperAdmin", "gerente", "atendente"],
    inDevelopment: true,
  },
  {
    name: "WhatsApp",
    href: "/whatsapp-chat",
    icon: MessageSquare,
    roles: ["admin", "SuperAdmin", "gerente", "atendente"],
  },
  {
    name: "Cooperados",
    href: "/cooperados",
    icon: Users,
    roles: ["admin", "SuperAdmin", "gerente"],
  },
  {
    name: "Contratos",
    href: "/contratos",
    icon: FileText,
    roles: ["admin", "SuperAdmin", "gerente"],
  },
  {
    name: "Departamentos",
    href: "/departamentos",
    icon: Building2,
    roles: ["admin", "SuperAdmin"],
  },
  {
    name: "Relatórios",
    href: "/relatorios",
    icon: BarChart3,
    roles: ["admin", "SuperAdmin", "gerente"],
    inDevelopment: true,
  },
  {
    name: "Configurações",
    icon: Settings,
    roles: ["admin", "SuperAdmin"],
    submenu: [
      {
        name: "Cadastros",
        icon: Briefcase,
        submenu: [
          {
            name: "Cooperativa",
            href: "/settings/cooperativa",
            icon: Building2,
          },
          {
            name: "Usuários",
            href: "/settings/usuarios",
            icon: Users,
          },
        ],
      },
      {
        name: "Comunicações",
        icon: MessageCircle,
        submenu: [
          {
            name: "Setup WhatsApp",
            href: "/settings/setup-whatsapp",
            icon: Plug,
          },
          {
            name: "Setup E-mails",
            href: "/settings/setup-emails",
            icon: Plug,
          },
          {
            name: "APIs",
            href: "/settings/apis",
            icon: Plug,
            inDevelopment: true,
          },
        ],
      },
      {
        name: "Perfil do Usuário",
        href: "/settings/perfil-usuario",
        icon: UserCog,
        inDevelopment: true,
      },
      {
        name: "Mensagens Automáticas",
        href: "/settings/mensagens-automaticas",
        icon: MessageCircle,
      },
      {
        name: "Setup dos Tickets",
        href: "/settings/setup-tickets",
        icon: Settings,
      },
      {
        name: "Importações",
        href: "/settings/importacoes",
        icon: Upload,
      },
    ],
  },
];

type SidebarContextValue = {
  expanded: boolean;
  setExpanded: (v: boolean) => void;
  activeItem: string;
  setActiveItem: (v: string) => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

const customStyles = `
  @keyframes spin-slow {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  .animate-spin-slow {
    animation: spin-slow 25s linear infinite;
  }
  .animate-spin-slower {
    animation: spin-slow 40s linear infinite reverse;
  }
`;

function useSidebarContext() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("SidebarContext não encontrado");
  return ctx;
}

export default function Sidebar() {
  const [location] = useLocation();
  const { user, logout, loading } = useSupabaseAuth();
  const { data: backendUser } = trpc.auth.me.useQuery(undefined, { refetchOnWindowFocus: false });

  const [expanded, setExpanded] = useState(true);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [activeItem, setActiveItem] = useState("Dashboard");

  const displayName =
    backendUser?.fullName?.trim() ||
    ((user?.user_metadata?.name as string | undefined)?.trim() ?? "") ||
    user?.email ||
    "Usuário";
  const displayInitial = displayName.charAt(0).toUpperCase() || "U";
  const allowedRoles = ["admin", "SuperAdmin", "gerente", "atendente", "user"];
  const pickRole = (...roles: (string | undefined)[]) => {
    for (const r of roles) {
      if (r && allowedRoles.includes(r)) return r;
    }
    return "atendente";
  };
  const backendRole = (backendUser as any)?.role as string | undefined;
  const effectiveRole = pickRole(
    backendUser?.profileRole,
    backendRole,
    user?.user_metadata?.role as string | undefined,
    user?.role !== "authenticated" ? (user?.role as string | undefined) : undefined
  );

  const sidebarNickname = backendUser?.nickname?.trim() || backendUser?.fullName?.trim() || displayName;
  const sidebarProfileLabel =
    backendUser?.profileName ||
    (backendUser?.profileRole ? backendUser.profileRole.charAt(0).toUpperCase() + backendUser.profileRole.slice(1) : effectiveRole);
  const sidebarSubtitle = [sidebarProfileLabel, backendUser?.departmentName].filter(Boolean).join(" - ");
  const sidebarAvatar = backendUser?.avatarUrl;

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      toast.error("Erro ao fazer logout");
    }
  };

  const filteredNavigation = useMemo(
    () => navigation.filter((item) => item.roles.includes(effectiveRole)),
    [effectiveRole]
  );

  useEffect(() => {
    const matchParent = filteredNavigation.find((item) => item.href && item.href === location);
    if (matchParent) {
      setActiveItem(matchParent.name);
      setOpenSubmenu(null);
      return;
    }
    const matchWithSub = filteredNavigation.find(
      (item) =>
        item.submenu &&
        item.submenu.some(
          (sub) => sub.href === location || sub.submenu?.some((child) => child.href === location)
        )
    );
    if (matchWithSub) {
      setActiveItem(matchWithSub.name);
      setOpenSubmenu(matchWithSub.name);
    }
  }, [location, filteredNavigation]);

  return (
    <div className="relative h-screen">
      <style>{customStyles}</style>
      <SidebarContext.Provider value={{ expanded, setExpanded, activeItem, setActiveItem }}>
        <aside
          className={cn(
            "h-full relative flex flex-col bg-[#0f172a] text-slate-300 transition-all duration-300 ease-in-out border-r border-slate-800 shadow-2xl overflow-hidden",
            expanded ? "w-72" : "w-20"
          )}
        >
          <BackgroundFX />

          {/* Header */}
          <div className="relative h-32 flex items-center justify-center z-10">
            <HeaderLogo expanded={expanded} />
            <button
              onClick={() => setExpanded((c) => !c)}
              className="p-1.5 rounded-full bg-[#0b2f63] hover:bg-[#0a2753] text-white transition-all absolute -right-3 top-1/2 -translate-y-1/2 shadow-lg shadow-[#061a33]/70 border border-[#13407d] z-20 hover:scale-110"
              aria-label="Alternar menu"
            >
              {expanded ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>
          </div>

          {/* Lista */}
          <ul className="relative z-10 flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
            {filteredNavigation.map((item) => {
              const hasSubmenu = !!item.submenu?.length;
              const isOpen = openSubmenu === item.name;
              const isActive = activeItem === item.name && !hasSubmenu ? true : item.href === location;
              const isSubActive = !!item.submenu?.some(
                (sub) => sub.href === location || sub.submenu?.some((child) => child.href === location)
              );

              return (
                <SidebarItem
                  key={item.name}
                  item={item}
                  isOpen={isOpen}
                  isActive={isActive || isSubActive}
                  onToggle={() => setOpenSubmenu(isOpen ? null : item.name)}
                  hasSubmenu={hasSubmenu}
                >
                  {item.submenu?.map((sub) =>
                    sub.submenu?.length ? (
                      <NestedSubmenu key={sub.name} item={sub} currentPath={location} />
                    ) : (
                      <SubItem key={sub.name} item={sub} isActive={location === sub.href} />
                    )
                  )}
                </SidebarItem>
              );
            })}
          </ul>

          {/* Footer */}
          <div className={cn("relative z-10 border-t border-slate-800 p-3 transition-all duration-300", expanded ? "" : "flex justify-center")}>
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl p-2 cursor-pointer hover:bg-slate-800/50 transition-colors group",
                expanded ? "" : "justify-center"
              )}
            >
              <div className="relative">
                <img
                  src={sidebarAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(sidebarNickname)}&background=0ea5e9&color=fff`}
                  alt="Avatar"
                  className="w-10 h-10 rounded-full border-2 border-slate-700 shadow-sm group-hover:border-blue-500 transition-colors object-cover"
                />
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-[#0f172a] rounded-full" />
              </div>

              <div className={cn("flex justify-between items-center overflow-hidden transition-all duration-300", expanded ? "w-40 opacity-100 ml-1" : "w-0 opacity-0")}>
                <div className="leading-4">
                  <h4 className="font-semibold text-white text-sm truncate">{sidebarNickname}</h4>
                  <span className="text-xs text-slate-400 truncate">{sidebarSubtitle || effectiveRole}</span>
                </div>
                <Settings size={16} className="text-slate-500 group-hover:text-white transition-colors" />
              </div>
            </div>

            <button
              className={cn(
                "mt-3 w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700/70 text-slate-300 hover:text-white hover:border-slate-500 px-3 py-2 transition-all",
                expanded ? "" : "p-2 w-10 h-10"
              )}
              onClick={handleLogout}
              disabled={loading}
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
              {expanded && <span className="text-sm font-medium">Sair</span>}
            </button>
          </div>
        </aside>
      </SidebarContext.Provider>
    </div>
  );
}

function BackgroundFX() {
  return (
    <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
      <svg className="absolute -top-10 -left-10 w-64 h-64 text-cyan-400/40 animate-spin-slow blur-xl" viewBox="0 0 100 100" fill="currentColor">
        <path d="M50 0 L100 100 L0 100 Z" />
      </svg>
      <svg className="absolute top-1/3 -right-20 w-80 h-80 text-green-500/30 animate-spin-slower blur-xl" viewBox="0 0 100 100" fill="currentColor">
        <path d="M50 0 L100 100 L0 100 Z" />
      </svg>
      <svg className="absolute -bottom-20 -left-10 w-96 h-96 text-blue-600/30 animate-spin-slow blur-2xl" viewBox="0 0 100 100" fill="currentColor">
        <path d="M50 0 L100 100 L0 100 Z" />
      </svg>
    </div>
  );
}

function HeaderLogo({ expanded }: { expanded: boolean }) {
  return (
    <>
      <div
        className={cn(
          "flex flex-col gap-2 overflow-hidden transition-all duration-300 absolute left-6 top-1/2 -translate-y-1/2",
          expanded ? "opacity-100 w-[calc(100%-32px)] delay-100" : "opacity-0 w-0 pointer-events-none"
        )}
      >
        <img
          src="https://aedirlkgmglxotajdnqt.supabase.co/storage/v1/object/sign/image/logo-coopedu%20branco.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV83NjJmMDg0OS01ZTU4LTRmNGItOTMzMS03ZjQ2YmJhYjA4ZjAiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZS9sb2dvLWNvb3BlZHUgYnJhbmNvLnBuZyIsImlhdCI6MTc2NTQ2MjcwNiwiZXhwIjozMzMwMTQ2MjcwNn0.-CiQioalPSmjf0rj52vTvUF2-QGzHOmggofPzPGzXto"
          alt="Coopedu Logo"
          className="h-16 object-contain self-start brightness-125 drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]"
        />
        <span className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-white to-blue-200 uppercase tracking-widest whitespace-nowrap pl-1 drop-shadow-sm">
          Help Desk Cooperativas
        </span>
      </div>

      <div
        className={cn(
          "transition-all duration-300 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
          !expanded ? "opacity-100 scale-100 delay-200" : "opacity-0 scale-0 w-0 pointer-events-none"
        )}
      >
        <img
          src="https://aedirlkgmglxotajdnqt.supabase.co/storage/v1/object/sign/image/favicon.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV83NjJmMDg0OS01ZTU4LTRmNGItOTMzMS03ZjQ2YmJhYjA4ZjAiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZS9mYXZpY29uLnBuZyIsImlhdCI6MTc2NTQ2Mjc0MSwiZXhwIjozMzMwMTQ2Mjc0MX0.zLKNlvPufJvqHUAHYxdd6I-Es1pymlkAHOY9HuR7ifc"
          alt="Coopedu Icon"
          className="h-10 w-10 object-contain drop-shadow-lg brightness-110"
        />
      </div>
    </>
  );
}

function SidebarItem({
  item,
  isOpen,
  isActive,
  onToggle,
  hasSubmenu,
  children,
}: {
  item: NavItem;
  isOpen: boolean;
  isActive: boolean;
  onToggle: () => void;
  hasSubmenu: boolean;
  children?: React.ReactNode;
}) {
  const { expanded, setExpanded, setActiveItem } = useSidebarContext();
  const baseClasses =
    "relative group flex items-center py-2.5 px-3 my-1 font-medium rounded-xl cursor-pointer transition-all duration-300 ease-in-out";

  const handleClick = () => {
    if (hasSubmenu) {
      if (!expanded) {
        setExpanded(true);
        setTimeout(() => onToggle(), 150);
      } else {
        onToggle();
      }
      setActiveItem(item.name);
    }
  };

  const content = (
    <div
      className={cn(
        baseClasses,
        isActive
          ? "bg-gradient-to-r from-yellow-600 to-yellow-700 text-white shadow-lg shadow-yellow-900/30"
          : "text-slate-300 hover:bg-slate-800/50 hover:text-white",
        !expanded && "justify-center"
      )}
      onClick={handleClick}
      title={!expanded ? item.name : undefined}
    >
      <span className={cn(isActive ? "text-white" : "text-slate-300 group-hover:text-yellow-400", "transition-colors duration-200")}>
        <item.icon className="h-5 w-5" />
      </span>
      <span className={cn("overflow-hidden transition-all duration-300 ease-in-out", expanded ? "w-44 ml-3 opacity-100" : "w-0 ml-0 opacity-0")}>
        {item.name}
      </span>

      {expanded && (
        <div className="absolute right-3 flex items-center gap-2">
          {item.inDevelopment && !hasSubmenu && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider bg-yellow-500/20 text-yellow-400">DEV</span>
          )}
          {hasSubmenu && (
            <ChevronDown size={14} className={cn("transition-transform duration-300", isOpen ? "rotate-180 text-yellow-400" : "text-slate-400")} />
          )}
        </div>
      )}
    </div>
  );

  if (hasSubmenu) {
    return (
      <>
        <li>{content}</li>
        <div
          className={cn(
            "overflow-hidden transition-all duration-300 ease-in-out",
            expanded && isOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0"
          )}
        >
          <ul className="pl-4 ml-3 border-l-2 border-slate-800 space-y-1 my-1 pb-2">{children}</ul>
        </div>
      </>
    );
  }

  return (
    <li>
      <Link
        href={item.href || "#"}
        onClick={() => setActiveItem(item.name)}
        className="block"
      >
        {content}
      </Link>
    </li>
  );
}

function NestedSubmenu({ item, currentPath }: { item: NavItem; currentPath: string }) {
  const { expanded } = useSidebarContext();
  const [open, setOpen] = useState(item.submenu?.some((sub) => sub.href === currentPath) || false);

  return (
    <li>
      <button
        type="button"
        className={cn(
          "w-full flex items-center justify-between p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/50 text-sm transition-colors group",
          open && "bg-slate-800/60 text-white"
        )}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-3">
          <span className="text-slate-500 group-hover:text-yellow-400 transition-colors">
            <item.icon className="h-4 w-4" />
          </span>
          <span className={cn(!expanded && "sr-only")}>{item.name}</span>
        </div>
        <ChevronDown
          size={14}
          className={cn(
            "transition-transform duration-300",
            open ? "rotate-180 text-yellow-400" : "text-slate-400"
          )}
        />
      </button>
      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          open ? "max-h-64 opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <ul className="pl-4 ml-2 mt-1 space-y-1 border-l border-slate-800/60">
          {item.submenu?.map((sub) => (
            <SubItem key={sub.name} item={sub} isActive={currentPath === sub.href} />
          ))}
        </ul>
      </div>
    </li>
  );
}

function SubItem({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const { expanded, setActiveItem } = useSidebarContext();

  return (
    <li>
      <Link
        href={item.href || "#"}
        onClick={(e) => {
          if (item.inDevelopment) {
            e.preventDefault();
            toast.info("Em Desenvolvimento");
            return;
          }
          setActiveItem(item.name);
        }}
        className={cn(
          "flex items-center justify-between p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/50 cursor-pointer text-sm transition-colors group",
          isActive && "bg-slate-800/60 text-white"
        )}
      >
        <div className="flex items-center gap-3">
          <span className="text-slate-500 group-hover:text-yellow-400 transition-colors">
            <item.icon className="h-4 w-4" />
          </span>
          <span className={cn(!expanded && "sr-only")}>{item.name}</span>
        </div>
        {item.inDevelopment && (
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-500 uppercase">DEV</span>
        )}
      </Link>
    </li>
  );
}
