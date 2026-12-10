import { writable } from "svelte/store"

// Redesign › Projectors: the guided setup of a projector wall (blend group).
// Holds the output id the setup was opened from, or null when closed.
export const projectorSetupOutput = writable<string | null>(null)

export type SetupStep = "find" | "order" | "seams" | "corners" | "brightness"
export const SETUP_STEPS: SetupStep[] = ["find", "order", "seams", "corners", "brightness"]

/** −/+ move 1 px, or 10 with Shift */
export const nudgeStep = (e: MouseEvent | KeyboardEvent) => (e.shiftKey ? 10 : 1)

/** the seam "brightness" slider is the projector gamma: lower leaves a darker band, higher a lighter one */
export const GAMMA_MIN = 1
export const GAMMA_MAX = 3
export const gammaToPercent = (gamma: number) => ((gamma - GAMMA_MIN) / (GAMMA_MAX - GAMMA_MIN)) * 100
export const percentToGamma = (percent: number) => Math.round((GAMMA_MIN + (Math.max(0, Math.min(100, percent)) / 100) * (GAMMA_MAX - GAMMA_MIN)) * 100) / 100
