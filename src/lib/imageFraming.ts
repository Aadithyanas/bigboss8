import type { CSSProperties } from "react";

export function getContestantImagePosition(_imageUrl: string | null): string {
  return "object-center";
}

export function getContestantImageStyle(
  imageUrl: string | null
): CSSProperties | undefined {
  if (!imageUrl) return undefined;
  const lower = imageUrl.toLowerCase();

  // Transparent PNG cutouts carry uneven canvas padding, so explicit
  // translate + scale centers each face in the upper 55% of the card.
  if (lower.includes("azif2.png")) {
    return {
      transformOrigin: "center center",
      transform: "translate(0%, -14%) scale(1.22)",
    };
  }
  if (lower.includes("komban1.png")) {
    return {
      transformOrigin: "center center",
      transform: "translate(-18%, -4%) scale(1.32)",
    };
  }
  if (lower.includes("neha1.png")) {
    return {
      transformOrigin: "center center",
      transform: "translate(0%, -22%) scale(1.24)",
    };
  }
  if (lower.includes("nobi1.png")) {
    return {
      transformOrigin: "center center",
      transform: "translate(3%, -6%) scale(1.08)",
    };
  }
  if (lower.includes("shijin2.png")) {
    return {
      transformOrigin: "center center",
      transform: "translate(-18%, -4%) scale(1.32)",
    };
  }
  return undefined;
}

export function getContestantFallbackUrl(contestantNumber: number): string {
  return `/placeholders/contestant-${((contestantNumber - 1) % 5) + 1}.svg`;
}
