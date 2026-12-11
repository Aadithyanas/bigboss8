import React, {
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  cloneElement,
} from "react";

const DefaultHomeIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    {...props}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

const DefaultCompassIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    {...props}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z" />
  </svg>
);

const DefaultBellIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg
    {...props}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

export type NavItem = {
  id: string | number;
  icon: React.ReactElement<{ className?: string }>;
  label?: string;
  href?: string;
  onClick?: () => void;
};

const defaultNavItems: NavItem[] = [
  { id: "default-home", icon: <DefaultHomeIcon />, label: "Home" },
  { id: "default-explore", icon: <DefaultCompassIcon />, label: "Explore" },
  { id: "default-notifications", icon: <DefaultBellIcon />, label: "Notifications" },
];

type LimelightNavProps = {
  items?: NavItem[];
  defaultActiveIndex?: number;
  activeIndex?: number;
  onTabChange?: (index: number) => void;
  className?: string;
  limelightClassName?: string;
  iconContainerClassName?: string;
  iconClassName?: string;
};

/**
 * Compact adaptive-width navigation bar with a "limelight" beam over the active item.
 */
export const LimelightNav = ({
  items = defaultNavItems,
  defaultActiveIndex = 0,
  activeIndex: controlledIndex,
  onTabChange,
  className = "",
  limelightClassName = "",
  iconContainerClassName = "",
  iconClassName = "",
}: LimelightNavProps) => {
  const [internalIndex, setInternalIndex] = useState(defaultActiveIndex);
  const activeIndex =
    controlledIndex !== undefined ? controlledIndex : internalIndex;
  const [isReady, setIsReady] = useState(false);
  const navItemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const limelightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeIndex >= items.length && items.length > 0) {
      setInternalIndex(0);
    }
  }, [activeIndex, items.length]);

  useLayoutEffect(() => {
    if (items.length === 0) return;

    const updatePosition = () => {
      const limelight = limelightRef.current;
      const activeItem = navItemRefs.current[activeIndex];

      if (limelight && activeItem) {
        const newLeft =
          activeItem.offsetLeft +
          activeItem.offsetWidth / 2 -
          limelight.offsetWidth / 2;
        limelight.style.left = `${newLeft}px`;

        if (!isReady) {
          setTimeout(() => setIsReady(true), 50);
        }
      }
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [activeIndex, isReady, items]);

  if (items.length === 0) {
    return null;
  }

  const handleItemClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    index: number,
    href?: string,
    itemOnClick?: () => void
  ) => {
    if (!href) {
      e.preventDefault();
    }
    if (controlledIndex === undefined) {
      setInternalIndex(index);
    }
    onTabChange?.(index);
    itemOnClick?.();
  };

  return (
    <nav
      className={`relative inline-flex h-10 max-w-full items-center overflow-hidden rounded-xl border border-white/10 bg-card/85 px-1 text-foreground backdrop-blur-xl sm:h-11 sm:px-1.5 ${className}`}
    >
      {items.map(({ id, icon, label, href, onClick }, index) => (
        <a
          key={id}
          href={href ?? "#"}
          ref={(el) => {
            navItemRefs.current[index] = el;
          }}
          className={`relative z-20 flex h-full cursor-pointer items-center justify-center gap-1.5 px-2.5 sm:px-3.5 ${iconContainerClassName}`}
          onClick={(e) => handleItemClick(e, index, href, onClick)}
          aria-label={label}
          title={label}
        >
          {cloneElement(icon, {
            className: `h-4 w-4 transition-all duration-150 ease-in-out ${
              activeIndex === index
                ? "opacity-100 text-[#F3E5AB]"
                : "opacity-45 text-zinc-300 hover:opacity-85"
            } ${icon.props.className || ""} ${iconClassName}`,
          })}
          {label && (
            <span
              className={`hidden text-[11px] font-bold uppercase tracking-wider sm:inline ${
                activeIndex === index ? "text-[#F3E5AB]" : "text-zinc-400"
              }`}
            >
              {label}
            </span>
          )}
        </a>
      ))}

      <div
        ref={limelightRef}
        className={`pointer-events-none absolute top-0 z-10 h-[3px] w-8 rounded-full bg-primary shadow-[0_14px_20px_var(--primary)] ${
          isReady ? "transition-[left] duration-300 ease-in-out" : ""
        } ${limelightClassName}`}
        style={{ left: "-999px" }}
      >
        <div className="pointer-events-none absolute left-[-35%] top-[3px] h-10 w-[170%] bg-gradient-to-b from-primary/35 via-primary/10 to-transparent [clip-path:polygon(5%_100%,25%_0,75%_0,95%_100%)]" />
      </div>
    </nav>
  );
};
