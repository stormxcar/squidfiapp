import Svg, { Circle, Ellipse, Path } from "react-native-svg";

const VIEWBOX = "0 0 256 256";

export type WalletArtProps = {
  size: number;
  teal: string;
  tealDeep: string;
  dark: string;
  light: string;
  coral: string;
};

/**
 * Circular wallet badge artwork.
 *
 * The badge uses a dark offset core, a teal face, a readable wallet silhouette,
 * a high-contrast wave and a separate clasp so it remains recognizable at 32px.
 */
export function WalletBadge({
  size,
  teal,
  tealDeep,
  dark,
  light,
  coral,
}: WalletArtProps) {
  return (
    <Svg pointerEvents="none" width={size} height={size} viewBox={VIEWBOX}>
      {/* Dark offset core gives the round mark physical depth. */}
      <Circle cx={128} cy={136} r={109} fill={dark} opacity={0.38} />
      <Circle cx={128} cy={128} r={109} fill={tealDeep} />
      <Circle cx={128} cy={128} r={101} fill={teal} />
      <Circle cx={128} cy={128} r={101} fill="none" stroke={light} strokeWidth={2} opacity={0.22} />
      <Path d="M53 91c17-31 43-47 76-47 25 0 47 8 65 25-21-11-43-16-66-16-29 0-54 13-75 38Z" fill={light} opacity={0.08} />

      {/* Wallet silhouette: body, mouth and front panel. */}
      <Path d="M60 91c0-17 13-29 31-29h70c20 0 32 11 35 29H95c-10 0-17 6-17 16v72c0 17 11 27 29 27h50c19 0 31-11 31-30v-52c0-10-7-16-18-16h-62c-8 0-13-5-13-11s6-11 15-11h72c-5-9-14-14-28-14H91c-19 0-31 12-31 29Z" fill={dark} opacity={0.38} />
      <Path d="M55 84c0-17 13-29 31-29h70c20 0 32 11 35 29H90c-10 0-17 6-17 16v72c0 17 11 27 29 27h50c19 0 31-11 31-30v-52c0-10-7-16-18-16h-62c-8 0-13-5-13-11s6-11 15-11h72c-5-9-14-14-28-14H86c-19 0-31 12-31 29Z" fill={tealDeep} />
      <Path d="M64 84h86c8 0 15 3 20 8H91c-14 0-24 8-24 22v60c0 8 2 14 5 19-6-6-8-14-8-25V98c0-6 0-10 0-14Z" fill={teal} opacity={0.78} />

      {/* Card slot and top seam make the wallet read at a glance. */}
      <Path d="M69 78h91c8 0 14 3 18 8H90c-9 0-16-3-21-8Z" fill={light} opacity={0.92} />
      <Path d="M75 101h68" stroke={light} strokeWidth={3} strokeLinecap="round" opacity={0.28} />

      {/* White wave, retained from the original logo DNA. */}
      <Path d="M63 160c18-2 29-12 43-23 14-12 27-20 42-20 19 0 32 10 37 26 2 6 0 11-5 13-5 1-8-3-12-7-4-5-10-7-16-5-8 2-13 9-13 17 0 14 16 25 37 25 10 0 20-3 29-9" fill="none" stroke={light} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />

      {/* Floating clasp and coral indicator. */}
      <Path d="M157 105h47c7 0 12 5 12 12v26c0 7-5 12-12 12h-47c-14 0-24-11-24-25s10-25 24-25Z" fill={dark} />
      <Path d="M161 111h40c4 0 7 3 7 7v21c0 4-3 7-7 7h-40c-10 0-18-8-18-18s8-17 18-17Z" fill={dark} opacity={0.7} />
      <Circle cx={158} cy={130} r={10} fill={coral} />
      <Circle cx={155} cy={127} r={3} fill={light} opacity={0.42} />
    </Svg>
  );
}

/** Thick coral sweep used as the loading signal around the badge. */
export function WalletBadgeArc({ size, dark, light, coral }: Pick<WalletArtProps, "size" | "dark" | "light" | "coral">) {
  return (
    <Svg pointerEvents="none" width={size} height={size} viewBox={VIEWBOX}>
      <Circle cx={128} cy={128} r={115} fill="none" stroke={light} strokeWidth={2} opacity={0.25} />
      <Circle cx={128} cy={128} r={115} fill="none" stroke={dark} strokeWidth={15} strokeLinecap="round" strokeDasharray={[132, 590]} opacity={0.42} />
      <Circle cx={128} cy={128} r={115} fill="none" stroke={coral} strokeWidth={11} strokeLinecap="round" strokeDasharray={[132, 590]} />
      <Circle cx={128} cy={128} r={115} fill="none" stroke={light} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[132, 590]} opacity={0.5} />
    </Svg>
  );
}

/** Soft ellipse shadow sized for the circular mark. */
export function WalletBadgeShadow({ size, dark }: Pick<WalletArtProps, "size" | "dark">) {
  return (
    <Svg pointerEvents="none" width={size} height={size} viewBox={VIEWBOX}>
      <Ellipse cx={128} cy={239} rx={76} ry={8} fill={dark} opacity={0.18} />
    </Svg>
  );
}
