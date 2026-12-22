import type { MedicationAuthorization } from './models/student-db-entry.type';

/** Whether the parent said staff may give medication. No answer means no. */
export const mayGiveMedication = (
    answer: MedicationAuthorization | undefined
): boolean => answer === 'Yes' || answer === true;
