/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ink: "#172126",
        paper: "#F7F9F8",
        surface: "#FFFFFF",
        tide: "#176B62",
        mist: "#DDE7E4",
        coral: "#B64B45",
      },
      borderRadius: { field: "12px", card: "16px" },
    },
  },
  plugins: [],
};
