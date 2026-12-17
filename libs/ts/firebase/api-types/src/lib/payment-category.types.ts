export interface PaymentCategory {
    id: string;
    name: string;
    description?: string;
    active: boolean;
    order: number;
    /** Offered in the public Make Payment form's category dropdown. */
    showOnPaymentForm: boolean;
    /** Assigned automatically by a flow (donations, tuition, medic sign-up); cannot be deactivated. */
    system: boolean;
}

export interface GetPaymentCategoriesResponse {
    categories: PaymentCategory[];
}

export type PaymentCategoryInput = Omit<PaymentCategory, 'id' | 'system'> & {
    id?: string;
};

export interface SavePaymentCategoriesRequest {
    categories: PaymentCategoryInput[];
}

export interface SavePaymentCategoriesResponse {
    categories: PaymentCategory[];
}
