export const colors = {
  ink: "#172126",
  inkMuted: "#65706F",
  paper: "#F7F9F8",
  surface: "#FFFFFF",
  tide: "#176B62",
  tideSoft: "#DDE7E4",
  mist: "#E8EEEC",
  coral: "#B64B45",
  coralSoft: "#F5E5E3",
  white: "#FFFFFF",
  hero: "#172126",
  heroText: "#F5F8F7",
  heroMuted: "#A9B7B4",
  heroDivider: "#3C494B",
  overlay: "rgba(10, 20, 18, 0.68)",
} as const;

export const darkColors = {
  ink: "#E8F0EE",
  inkMuted: "#AAB8B5",
  paper: "#101817",
  surface: "#182321",
  tide: "#6CC2B5",
  tideSoft: "#23433F",
  mist: "#2B3937",
  coral: "#F08A80",
  coralSoft: "#482D2C",
  white: "#F5F8F7",
  hero: "#0B1513",
  heroText: "#F5F8F7",
  heroMuted: "#9FB5B1",
  heroDivider: "#29413D",
  overlay: "rgba(2, 8, 7, 0.78)",
} as const;

export type AppColors = { [Key in keyof typeof colors]: string };

export const radius = { field: 12, card: 16, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
