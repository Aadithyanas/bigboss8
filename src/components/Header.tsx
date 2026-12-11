import { useEffect, useState } from "react";
import { BarChart3, Flame, Home, LogIn, ShieldCheck, User } from "lucide-react";
import { LimelightNav, type NavItem } from "@/components/ui/limelight-nav";
import type { Profile } from "../types/database";

interface HeaderProps {
  isAuthenticated: boolean;
  profile: Profile | null;
  votingEnabled: boolean;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
}

export function Header({
  isAuthenticated,
  profile,
  onOpenAuth,
  onOpenProfile,
  onOpenAdmin,
}: HeaderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const isAdmin = profile?.role === "admin";

  useEffect(() => {
    const sections = ["home", "vote", "results"];

    const handleScroll = () => {
      const scrollY = window.scrollY + 180;
      let current = 0;
      for (let i = 0; i < sections.length; i += 1) {
        const el = document.getElementById(sections[i]);
        if (el && scrollY >= el.offsetTop) {
          current = i;
        }
      }
      setActiveIndex((prev) => (prev <= 2 ? current : prev));
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (id: string, idx: number) => {
    setActiveIndex(idx);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  const navItems: NavItem[] = [
    {
      id: "home",
      icon: <Home />,
      label: "Home",
      href: "#home",
      onClick: () => scrollToSection("home", 0),
    },
    {
      id: "vote",
      icon: <Flame />,
      label: "Vote",
      href: "#vote",
      onClick: () => scrollToSection("vote", 1),
    },
    {
      id: "results",
      icon: <BarChart3 />,
      label: "Results",
      href: "#results",
      onClick: () => scrollToSection("results", 2),
    },
    ...(isAdmin
      ? [
          {
            id: "admin",
            icon: <ShieldCheck />,
            label: "Admin",
            onClick: onOpenAdmin,
          },
        ]
      : []),
    isAuthenticated
      ? {
          id: "profile",
          icon: <User />,
          label: "Profile",
          onClick: onOpenProfile,
        }
      : {
          id: "login",
          icon: <LogIn />,
          label: "Login",
          onClick: onOpenAuth,
        },
  ];

  return (
    <header className="pointer-events-none sticky top-0 z-40 px-4 pt-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl justify-end">
        <LimelightNav
          items={navItems}
          activeIndex={activeIndex}
          onTabChange={setActiveIndex}
          className="pointer-events-auto border-white/10 bg-[#111114]/90 shadow-[0_12px_32px_rgba(0,0,0,0.8)]"
          limelightClassName="bg-[#D4AF37] shadow-[0_14px_20px_#D4AF37]"
        />
      </div>
    </header>
  );
}
