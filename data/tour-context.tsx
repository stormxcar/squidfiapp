import { createContext, useCallback, useContext, useMemo, useState } from "react";

type TourContextValue = {
  isOpen: boolean;
  stepIndex: number;
  startTour: () => void;
  nextStep: () => void;
  previousStep: () => void;
  closeTour: () => void;
};

const TourContext = createContext<TourContextValue | undefined>(undefined);

const TOTAL_STEPS = 4;

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const startTour = useCallback(() => { setStepIndex(0); setIsOpen(true); }, []);
  const nextStep = useCallback(() => {
    setStepIndex((current) => {
      if (current >= TOTAL_STEPS - 1) { setIsOpen(false); return current; }
      return current + 1;
    });
  }, []);
  const previousStep = useCallback(() => setStepIndex((current) => Math.max(0, current - 1)), []);
  const closeTour = useCallback(() => setIsOpen(false), []);
  const value = useMemo(() => ({
    isOpen,
    stepIndex,
    startTour,
    nextStep,
    previousStep,
    closeTour,
  }), [closeTour, isOpen, nextStep, previousStep, startTour, stepIndex]);
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour() {
  const context = useContext(TourContext);
  if (!context) throw new Error("useTour must be used inside TourProvider");
  return context;
}
