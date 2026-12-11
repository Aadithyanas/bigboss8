import { AnimatePresence, motion } from "framer-motion";

interface PopperBurstProps {
  burstKey: number;
  variant?: "avatar" | "button";
}

interface ParticleSpec {
  id: number;
  angleDeg: number;
  distance: number;
  color: string;
  shape: "ribbon" | "diamond" | "dot" | "star";
  size: number;
  rotate: number;
  delay: number;
}

const POPPER_PARTICLES: ParticleSpec[] = [
  { id: 0, angleDeg: -95, distance: 58, color: "#D4AF37", shape: "ribbon", size: 8, rotate: 140, delay: 0 },
  { id: 1, angleDeg: -65, distance: 66, color: "#F3E5AB", shape: "star", size: 9, rotate: 90, delay: 0.02 },
  { id: 2, angleDeg: -35, distance: 60, color: "#E50914", shape: "ribbon", size: 8, rotate: -130, delay: 0.01 },
  { id: 3, angleDeg: -5, distance: 54, color: "#2dd4bf", shape: "diamond", size: 6, rotate: 110, delay: 0.03 },
  { id: 4, angleDeg: 25, distance: 52, color: "#D4AF37", shape: "dot", size: 5, rotate: 60, delay: 0.02 },
  { id: 5, angleDeg: 55, distance: 46, color: "#ffffff", shape: "star", size: 8, rotate: -95, delay: 0.04 },
  { id: 6, angleDeg: 110, distance: 44, color: "#F3E5AB", shape: "ribbon", size: 7, rotate: 160, delay: 0.03 },
  { id: 7, angleDeg: 145, distance: 50, color: "#E50914", shape: "dot", size: 5, rotate: 45, delay: 0.01 },
  { id: 8, angleDeg: 175, distance: 56, color: "#D4AF37", shape: "diamond", size: 6, rotate: -120, delay: 0.02 },
  { id: 9, angleDeg: -155, distance: 62, color: "#2dd4bf", shape: "ribbon", size: 8, rotate: 125, delay: 0 },
  { id: 10, angleDeg: -125, distance: 64, color: "#ffffff", shape: "star", size: 8, rotate: -80, delay: 0.03 },
  { id: 11, angleDeg: -80, distance: 42, color: "#D4AF37", shape: "diamond", size: 5, rotate: 180, delay: 0.04 },
  { id: 12, angleDeg: -110, distance: 48, color: "#E50914", shape: "dot", size: 4.5, rotate: 90, delay: 0.02 },
  { id: 13, angleDeg: -45, distance: 44, color: "#F3E5AB", shape: "dot", size: 4.5, rotate: -60, delay: 0.05 },
];

export function PopperBurst({ burstKey, variant = "button" }: PopperBurstProps) {
  const spreadScale = variant === "avatar" ? 1.05 : 0.85;
  const ringClass =
    variant === "avatar" ? "h-20 w-20 sm:h-24 sm:w-24" : "h-10 w-24";

  return (
    <AnimatePresence>
      {burstKey > 0 && (
        <span
          key={burstKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-visible"
        >
          {/* Expanding gold shockwave ring */}
          <motion.span
            initial={{ scale: 0.55, opacity: 0.9 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute rounded-full border-2 border-[#D4AF37] shadow-[0_0_18px_rgba(212,175,55,0.65)] ${ringClass}`}
          />

          {/* Secondary soft glow pulse */}
          <motion.span
            initial={{ scale: 0.5, opacity: 0.65 }}
            animate={{ scale: 1.65, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, delay: 0.04, ease: "easeOut" }}
            className="absolute h-10 w-10 rounded-full bg-[#F3E5AB]/55 blur-sm"
          />

          {/* Confetti & Star Popper Particles */}
          {POPPER_PARTICLES.map((p) => {
            const rad = (p.angleDeg * Math.PI) / 180;
            const dist = p.distance * spreadScale;
            const peakX = Math.cos(rad) * dist * (variant === "button" ? 0.8 : 1);
            const peakY = Math.sin(rad) * dist - (variant === "button" ? 20 : 0);
            const endY = peakY + 12;

            return (
              <motion.span
                key={p.id}
                initial={{
                  x: 0,
                  y: 0,
                  scale: 0.2,
                  opacity: 1,
                  rotate: 0,
                }}
                animate={{
                  x: [0, peakX * 0.88, peakX],
                  y: [0, peakY, endY],
                  scale: [0.3, 1.15, 0.75, 0],
                  opacity: [1, 1, 0.85, 0],
                  rotate: p.rotate,
                }}
                transition={{
                  duration: 0.7,
                  delay: p.delay,
                  ease: [0.18, 0.89, 0.32, 1],
                }}
                className="absolute flex items-center justify-center"
              >
                {p.shape === "star" ? (
                  <svg
                    width={p.size}
                    height={p.size}
                    viewBox="0 0 12 12"
                    fill={p.color}
                  >
                    <path d="M6 0L7.6 4.4L12 6L7.6 7.6L6 12L4.4 7.6L0 6L4.4 4.4Z" />
                  </svg>
                ) : p.shape === "ribbon" ? (
                  <span
                    style={{
                      width: `${p.size}px`,
                      height: `${Math.max(3, p.size * 0.42)}px`,
                      backgroundColor: p.color,
                    }}
                    className="block rounded-full shadow-sm"
                  />
                ) : p.shape === "diamond" ? (
                  <span
                    style={{
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      backgroundColor: p.color,
                    }}
                    className="block rotate-45 rounded-[1px]"
                  />
                ) : (
                  <span
                    style={{
                      width: `${p.size}px`,
                      height: `${p.size}px`,
                      backgroundColor: p.color,
                    }}
                    className="block rounded-full"
                  />
                )}
              </motion.span>
            );
          })}
        </span>
      )}
    </AnimatePresence>
  );
}
