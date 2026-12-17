import type { PaymentCategory } from '@sol/ts/firebase/api-types';

/** Safe as a Firestore document id: no slashes, bounded length. */
export const PAYMENT_CATEGORY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const SystemPaymentCategory = {
    Donation: 'donation',
    Tuition: 'tuition',
    MedicalClass: 'medical-class',
} as const;

export const DEFAULT_PAYMENT_CATEGORIES: readonly PaymentCategory[] = [
    {
        id: SystemPaymentCategory.Donation,
        name: 'Donation',
        active: true,
        order: 0,
        showOnPaymentForm: false,
        system: true,
    },
    {
        id: 'outfitter',
        name: 'Outfitter / merch (commission)',
        description: 'Sales where Mountain SOL keeps a commission',
        active: true,
        order: 1,
        showOnPaymentForm: true,
        system: false,
    },
    {
        id: SystemPaymentCategory.MedicalClass,
        name: 'Medical / first-aid class',
        active: true,
        order: 2,
        showOnPaymentForm: true,
        system: true,
    },
    {
        id: 'fundraiser-event',
        name: 'Fundraiser event',
        description: 'Donations or purchases made at a fundraiser',
        active: true,
        order: 3,
        showOnPaymentForm: true,
        system: false,
    },
    {
        id: SystemPaymentCategory.Tuition,
        name: 'Class tuition',
        active: true,
        order: 4,
        showOnPaymentForm: false,
        system: true,
    },
    {
        id: 'other-service',
        name: 'Other service',
        active: true,
        order: 5,
        showOnPaymentForm: true,
        system: false,
    },
];
