"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Wallet,
  TrendingUp,
  Settings,
  ChevronRight,
  BarChart3,
  Home,
  BarChart2,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/finances",
    label: "Finances",
    icon: Wallet,
    description: "Comptes & Budget",
  },
  {
    href: "/investissements",
    label: "Investissements",
    icon: TrendingUp,
    description: "PEA, CTO, Crypto",
  },
  {
    href: "/analyse",
    label: "Analyse",
    icon: BarChart2,
    description: "Diversification & Score",
  },
  {
    href: "/simulateur",
    label: "Simulateur",
    icon: Home,
    description: "Capacité immobilière",
  },
  {
    href: "/settings",
    label: "Paramètres",
    icon: Settings,
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <aside className="fixed left-0 top-0 z-40 h-screen w-64 border-r border-border bg-sidebar text-sidebar-foreground flex flex-col">
      {/* Logo */}
      <div className="flex h-16 items-center gap-3 px-6 border-b border-white/10">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
          <BarChart3 className="h-4 w-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold">FinTrack</p>
          <p className="text-xs text-white/50">Gestion Finances</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 p-3 pt-4">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-white/15 text-white"
                  : "text-white/60 hover:bg-white/10 hover:text-white"
              )}
            >
              <item.icon
                className={cn(
                  "h-4 w-4 flex-shrink-0",
                  isActive ? "text-white" : "text-white/50"
                )}
              />
              <div className="flex-1 min-w-0">
                <p>{item.label}</p>
                {"description" in item && item.description && (
                  <p className="text-xs text-white/40 truncate">
                    {item.description}
                  </p>
                )}
              </div>
              {isActive && (
                <ChevronRight className="h-3 w-3 text-white/40 flex-shrink-0" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-white/10 flex items-center justify-between">
        <p className="text-xs text-white/30">v0.1.0</p>
        <button
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
          title={mounted ? (resolvedTheme === "dark" ? "Mode clair" : "Mode sombre") : "Thème"}
        >
          {mounted && resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
