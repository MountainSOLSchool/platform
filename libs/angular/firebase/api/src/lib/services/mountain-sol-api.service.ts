import { Injectable, inject } from '@angular/core';
import {
    declareFunction,
    declareFunctionWithState,
} from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    AdditionalOptionInput,
    AdditionalInfoPanel,
    CreateClassRequest,
    CreateClassResponse,
    UpdateClassRequest,
    UpdateClassResponse,
    UploadClassImageRequest,
    UploadClassImageResponse,
    GetSemesterInfoPanelRequest,
    GetSemesterInfoPanelResponse,
    UpdateSemesterInfoPanelRequest,
    UpdateSemesterInfoPanelResponse,
    GetSemesterEnrollmentEmailContentRequest,
    GetSemesterEnrollmentEmailContentResponse,
    UpdateSemesterEnrollmentEmailContentRequest,
    UpdateSemesterEnrollmentEmailContentResponse,
    UploadSemesterEmailAttachmentRequest,
    UploadSemesterEmailAttachmentResponse,
    DeleteSemesterEmailAttachmentRequest,
    DeleteSemesterEmailAttachmentResponse,
    SendTestEnrollmentEmailRequest,
    SendTestEnrollmentEmailResponse,
    SemesterEmailAttachment,
    CreateMedicClassRequest,
    CreateMedicClassResponse,
    UpdateMedicClassRequest,
    UpdateMedicClassResponse,
    GetMedicClassesResponse,
    GetMedicClassesAdminResponse,
    MedicEnrollRequest,
    MedicEnrollResponse,
    GetMedicEnrollmentsRequest,
    GetMedicEnrollmentsResponse,
    GetDiscountsResponse,
    PaymentCategory,
    PaymentCategoryInput,
    GetPaymentCategoriesResponse,
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
    SetTransactionCategoryRequest,
    SetTransactionCategoryResponse,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
    GetDiscountRequest,
    GetDiscountResponse,
    GetActiveMultiClassDiscountResponse,
    CreateDiscountRequest,
    CreateDiscountResponse,
    UpdateDiscountRequest,
    UpdateDiscountResponse,
    DeleteDiscountRequest,
    DeleteDiscountResponse,
    GetEnrollmentMessagesResponse,
    GetEnrollmentMessagesAdminResponse,
    UpdateEnrollmentMessagesRequest,
    UpdateEnrollmentMessagesResponse,
    GetClassGroupsForAdminRequest,
    GetClassGroupsForAdminResponse,
    CreateClassGroupRequest,
    CreateClassGroupResponse,
    UpdateClassGroupRequest,
    UpdateClassGroupResponse,
    DeleteClassGroupRequest,
    DeleteClassGroupResponse,
    RevokeEnrollmentRequest,
    RevokeEnrollmentResponse,
    PreviewPartialRevokeRequest,
    PreviewPartialRevokeResponse,
    AudienceSelector,
    AudienceContact,
    ContactAudienceRequest,
    ContactAudienceResponse,
    GetFamilyResponse,
    RemoveChildRequest,
    SaveChildRequest,
    SaveChildResponse,
    SaveFamilyProgressRequest,
    SaveFamilyRequest,
    SaveFamilyResponse,
} from '@sol/ts/firebase/api-types';

// Re-export types for consumers
export type {
    AdditionalOptionInput,
    AdditionalInfoPanel,
    CreateClassRequest,
    CreateClassResponse,
    UpdateClassRequest,
    UpdateClassResponse,
    UploadClassImageRequest,
    UploadClassImageResponse,
    GetSemesterInfoPanelRequest,
    GetSemesterInfoPanelResponse,
    UpdateSemesterInfoPanelRequest,
    UpdateSemesterInfoPanelResponse,
    GetSemesterEnrollmentEmailContentRequest,
    GetSemesterEnrollmentEmailContentResponse,
    UpdateSemesterEnrollmentEmailContentRequest,
    UpdateSemesterEnrollmentEmailContentResponse,
    UploadSemesterEmailAttachmentRequest,
    UploadSemesterEmailAttachmentResponse,
    DeleteSemesterEmailAttachmentRequest,
    DeleteSemesterEmailAttachmentResponse,
    SendTestEnrollmentEmailRequest,
    SendTestEnrollmentEmailResponse,
    SemesterEmailAttachment,
    CreateMedicClassRequest,
    CreateMedicClassResponse,
    UpdateMedicClassRequest,
    UpdateMedicClassResponse,
    GetMedicClassesResponse,
    GetMedicClassesAdminResponse,
    MedicEnrollRequest,
    MedicEnrollResponse,
    GetMedicEnrollmentsRequest,
    GetMedicEnrollmentsResponse,
    GetDiscountsResponse,
    PaymentCategory,
    PaymentCategoryInput,
    GetPaymentCategoriesResponse,
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
    SetTransactionCategoryRequest,
    SetTransactionCategoryResponse,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
    GetDiscountRequest,
    GetDiscountResponse,
    GetActiveMultiClassDiscountResponse,
    CreateDiscountRequest,
    CreateDiscountResponse,
    UpdateDiscountRequest,
    UpdateDiscountResponse,
    DeleteDiscountRequest,
    DeleteDiscountResponse,
    GetEnrollmentMessagesResponse,
    GetEnrollmentMessagesAdminResponse,
    UpdateEnrollmentMessagesRequest,
    UpdateEnrollmentMessagesResponse,
    GetClassGroupsForAdminRequest,
    GetClassGroupsForAdminResponse,
    CreateClassGroupRequest,
    CreateClassGroupResponse,
    UpdateClassGroupRequest,
    UpdateClassGroupResponse,
    DeleteClassGroupRequest,
    DeleteClassGroupResponse,
    RevokeEnrollmentRequest,
    RevokeEnrollmentResponse,
    PreviewPartialRevokeRequest,
    PreviewPartialRevokeResponse,
    AudienceSelector,
    AudienceContact,
    ContactAudienceRequest,
    ContactAudienceResponse,
};

/**
 * Central API service for all Mountain SOL Firebase Cloud Functions.
 *
 * This service provides typed, callable methods for all Firebase functions
 * used throughout the application. All function calls are strongly typed
 * with their request and response interfaces.
 *
 * @example
 * ```typescript
 * // Inject the service
 * readonly #api = inject(MountainSolApiService);
 *
 * // Call a function
 * this.#api.createClass({
 *     semesterId: '...',
 *     name: 'Math 101',
 *     // ...
 * }).subscribe(response => {
 *     console.log('Created class:', response.classId);
 * });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class MountainSolApiService {
    readonly #functions = inject(FirebaseFunctionsService);

    // =========================================================================
    // Class Management
    // =========================================================================

    /**
     * Creates a new class in the specified semester.
     * Requires Admin role.
     */
    readonly createClass = declareFunction<
        CreateClassRequest,
        CreateClassResponse
    >(this.#functions, 'createClass');

    /**
     * Updates an existing class.
     * Requires Admin role.
     */
    readonly updateClass = declareFunction<
        UpdateClassRequest,
        UpdateClassResponse
    >(this.#functions, 'updateClass');

    /**
     * Uploads a class thumbnail image to Firebase Storage.
     * Returns the public URL of the uploaded image.
     * Requires Admin role.
     */
    readonly uploadClassImage = declareFunction<
        UploadClassImageRequest,
        UploadClassImageResponse
    >(this.#functions, 'uploadClassImage');

    // =========================================================================
    // Semester Info Panel
    // =========================================================================

    readonly getSemesterInfoPanel = declareFunction<
        GetSemesterInfoPanelRequest,
        GetSemesterInfoPanelResponse
    >(this.#functions, 'getSemesterInfoPanel');

    readonly updateSemesterInfoPanel = declareFunction<
        UpdateSemesterInfoPanelRequest,
        UpdateSemesterInfoPanelResponse
    >(this.#functions, 'updateSemesterInfoPanel');

    // =========================================================================
    // Semester Enrollment Email Content
    // =========================================================================

    readonly getSemesterEnrollmentEmailContent = declareFunction<
        GetSemesterEnrollmentEmailContentRequest,
        GetSemesterEnrollmentEmailContentResponse
    >(this.#functions, 'getSemesterEnrollmentEmailContent');

    readonly updateSemesterEnrollmentEmailContent = declareFunction<
        UpdateSemesterEnrollmentEmailContentRequest,
        UpdateSemesterEnrollmentEmailContentResponse
    >(this.#functions, 'updateSemesterEnrollmentEmailContent');

    readonly uploadSemesterEmailAttachment = declareFunction<
        UploadSemesterEmailAttachmentRequest,
        UploadSemesterEmailAttachmentResponse
    >(this.#functions, 'uploadSemesterEmailAttachment');

    readonly deleteSemesterEmailAttachment = declareFunction<
        DeleteSemesterEmailAttachmentRequest,
        DeleteSemesterEmailAttachmentResponse
    >(this.#functions, 'deleteSemesterEmailAttachment');

    readonly sendTestEnrollmentEmail = declareFunction<
        SendTestEnrollmentEmailRequest,
        SendTestEnrollmentEmailResponse
    >(this.#functions, 'sendTestEnrollmentEmail');

    // =========================================================================
    // Medic Class Management
    // =========================================================================

    readonly createMedicClass = declareFunction<
        CreateMedicClassRequest,
        CreateMedicClassResponse
    >(this.#functions, 'createMedicClass');

    readonly updateMedicClass = declareFunction<
        UpdateMedicClassRequest,
        UpdateMedicClassResponse
    >(this.#functions, 'updateMedicClass');

    readonly getMedicClasses = declareFunction<void, GetMedicClassesResponse>(
        this.#functions,
        'getMedicClasses'
    );

    readonly getMedicClassesAdmin = declareFunction<
        void,
        GetMedicClassesAdminResponse
    >(this.#functions, 'getMedicClassesAdmin');

    readonly enrollMedic = declareFunctionWithState<
        MedicEnrollRequest,
        MedicEnrollResponse
    >(this.#functions, 'enrollMedic');

    readonly getMedicEnrollments = declareFunction<
        GetMedicEnrollmentsRequest,
        GetMedicEnrollmentsResponse
    >(this.#functions, 'getMedicEnrollments');

    // =========================================================================
    // Discount Management
    // =========================================================================

    readonly getDiscounts = declareFunction<void, GetDiscountsResponse>(
        this.#functions,
        'discounts/getDiscounts'
    );

    readonly getPaymentCategories = declareFunction<
        void,
        GetPaymentCategoriesResponse
    >(this.#functions, 'getPaymentCategories');

    readonly savePaymentCategories = declareFunction<
        SavePaymentCategoriesRequest,
        SavePaymentCategoriesResponse
    >(this.#functions, 'savePaymentCategories');

    readonly getFinanceTransactions = declareFunction<
        GetFinanceTransactionsRequest,
        GetFinanceTransactionsResponse
    >(this.#functions, 'getFinanceTransactions');

    readonly setTransactionCategory = declareFunction<
        SetTransactionCategoryRequest,
        SetTransactionCategoryResponse
    >(this.#functions, 'setTransactionCategory');

    readonly getDiscount = declareFunction<
        GetDiscountRequest,
        GetDiscountResponse
    >(this.#functions, 'discounts/getDiscount');

    readonly createDiscount = declareFunction<
        CreateDiscountRequest,
        CreateDiscountResponse
    >(this.#functions, 'discounts/createDiscount');

    readonly updateDiscount = declareFunction<
        UpdateDiscountRequest,
        UpdateDiscountResponse
    >(this.#functions, 'discounts/updateDiscount');

    readonly deleteDiscount = declareFunction<
        DeleteDiscountRequest,
        DeleteDiscountResponse
    >(this.#functions, 'discounts/deleteDiscount');

    readonly getActiveMultiClassDiscount = declareFunction<
        void,
        GetActiveMultiClassDiscountResponse
    >(this.#functions, 'getActiveMultiClassDiscount');

    // =========================================================================
    // Enrollment Messages
    // =========================================================================

    readonly getEnrollmentMessages = declareFunction<
        void,
        GetEnrollmentMessagesResponse
    >(this.#functions, 'getEnrollmentMessages');

    readonly getEnrollmentMessagesAdmin = declareFunction<
        void,
        GetEnrollmentMessagesAdminResponse
    >(this.#functions, 'getEnrollmentMessagesAdmin');

    readonly updateEnrollmentMessages = declareFunction<
        UpdateEnrollmentMessagesRequest,
        UpdateEnrollmentMessagesResponse
    >(this.#functions, 'updateEnrollmentMessages');

    // =========================================================================
    // Class Group Management
    // =========================================================================

    readonly getClassGroupsForAdmin = declareFunction<
        GetClassGroupsForAdminRequest,
        GetClassGroupsForAdminResponse
    >(this.#functions, 'getClassGroupsForAdmin');

    readonly createClassGroup = declareFunction<
        CreateClassGroupRequest,
        CreateClassGroupResponse
    >(this.#functions, 'createClassGroup');

    readonly updateClassGroup = declareFunction<
        UpdateClassGroupRequest,
        UpdateClassGroupResponse
    >(this.#functions, 'updateClassGroup');

    readonly deleteClassGroup = declareFunction<
        DeleteClassGroupRequest,
        DeleteClassGroupResponse
    >(this.#functions, 'deleteClassGroup');

    // =========================================================================
    // Enrollment Management
    // =========================================================================

    readonly revokeEnrollment = declareFunction<
        RevokeEnrollmentRequest,
        RevokeEnrollmentResponse
    >(this.#functions, 'revokeEnrollment');

    readonly previewPartialRevoke = declareFunction<
        PreviewPartialRevokeRequest,
        PreviewPartialRevokeResponse
    >(this.#functions, 'previewPartialRevoke');

    // =========================================================================
    // Contact Audiences
    // =========================================================================

    readonly contactAudiences = declareFunction<
        ContactAudienceRequest,
        ContactAudienceResponse
    >(this.#functions, 'contactAudiences');

    // =========================================================================
    // Family
    // =========================================================================

    readonly getFamily = declareFunction<void, GetFamilyResponse>(
        this.#functions,
        'getFamily'
    );

    readonly saveFamily = declareFunction<
        SaveFamilyRequest,
        SaveFamilyResponse
    >(this.#functions, 'saveFamily');

    readonly saveFamilyProgress = declareFunction<
        SaveFamilyProgressRequest,
        { success: true }
    >(this.#functions, 'saveFamilyProgress');

    readonly saveChild = declareFunction<SaveChildRequest, SaveChildResponse>(
        this.#functions,
        'saveChild'
    );

    readonly removeChild = declareFunction<
        RemoveChildRequest,
        { success: true }
    >(this.#functions, 'removeChild');
}
