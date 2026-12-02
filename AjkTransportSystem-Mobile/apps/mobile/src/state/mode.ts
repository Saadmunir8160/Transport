import { KEYS, prefs } from '@/lib/storage';
import type { Mode } from '@/services';

/** The mode picked on the "Passenger or Driver?" screen; sign-in and sign-up follow it. */
export const getChosenMode = () => prefs.get<Mode>(KEYS.chosenMode, 'passenger');
export const setChosenMode = (mode: Mode) => prefs.set(KEYS.chosenMode, mode);
