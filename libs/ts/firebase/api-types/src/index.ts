// Class Management
export type {
    AdditionalOptionInput,
    CreateClassRequest,
    CreateClassResponse,
    UpdateClassRequest,
    UpdateClassResponse,
    UploadClassImageRequest,
    UploadClassImageResponse,
    AdminClassGroup,
    GetClassGroupsForAdminRequest,
    GetClassGroupsForAdminResponse,
    CreateClassGroupRequest,
    CreateClassGroupResponse,
    UpdateClassGroupRequest,
    UpdateClassGroupResponse,
    DeleteClassGroupRequest,
    DeleteClassGroupResponse,
} from './lib/class-management.types';

// Semester Info Panel
export type {
    AdditionalInfoPanel,
    GetSemesterInfoPanelRequest,
    GetSemesterInfoPanelResponse,
    UpdateSemesterInfoPanelRequest,
    UpdateSemesterInfoPanelResponse,
} from './lib/semester-info-panel.types';

// Semester Enrollment Email Content
export type {
    SemesterEmailAttachment,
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
} from './lib/semester-enrollment-email-content.types';

// Class Roster (structured, for admin report expandable rows)
export type {
    RosterStudentContact,
    RosterStudent,
    ClassRosterRequest,
    ClassRosterResponse,
} from './lib/class-roster.types';

// Medic Class Management
export type {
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
} from './lib/medic.types';

// Discount Management
export type {
    DiscountType,
    DiscountAdmin,
    GetDiscountsResponse,
    CreateDiscountRequest,
    CreateDiscountResponse,
    UpdateDiscountRequest,
    UpdateDiscountResponse,
    DeleteDiscountRequest,
    DeleteDiscountResponse,
    GetDiscountRequest,
    GetDiscountResponse,
    ActiveMultiClassDiscount,
    GetActiveMultiClassDiscountResponse,
} from './lib/discount.types';

// Enrollment Management
export type {
    RevokeEnrollmentRequest,
    RevokeEnrollmentResponse,
    RevokeRefusal,
    PreviewPartialRevokeRequest,
    PreviewPartialRevokeResponse,
} from './lib/enrollment.types';

// Enrollment Messages
export type {
    EnrollmentMessageSeverity,
    EnrollmentMessage,
    GetEnrollmentMessagesResponse,
    GetEnrollmentMessagesAdminResponse,
    UpdateEnrollmentMessagesRequest,
    UpdateEnrollmentMessagesResponse,
} from './lib/enrollment-message.types';

// Contact Audiences
export type {
    AudienceSelector,
    AudienceContact,
    ContactAudienceRequest,
    ContactAudienceResponse,
} from './lib/contact-audiences.types';

// Invitations
export type {
    GetInvitationRequest,
    GetInvitationResponse,
    InviteReason,
    PastFamily,
    SentInvitation,
    OutreachProgress,
    GetSentInvitationsResponse,
    MarkInvitationSentRequest,
    LeaveOutOfInvitationsRequest,
} from './lib/invitations.types';

// Units & Paths
export type {
    UnitSummary,
    PathSummary,
    FullUnitsAndPathsResponse,
    GetStudentCompletedUnitsRequest,
    GetStudentCompletedUnitsResponse,
    UnitPlanRequest,
    UnitPlanResponse,
    AllCompletedUnitsResponse,
    ChangeCompletedUnitsRequest,
    SetClassUnitsRequest,
    SetUnitsNotLearnedRequest,
    ChangeCompletedUnitsResponse,
    CompletedUnitsChange,
    GetCompletedUnitsRequest,
    GetCompletedUnitsResponse,
    RepeatableCompletion,
    UpdateCompletedUnitsRequest,
} from './lib/units.types';

// Payment Categories
export type {
    PaymentCategory,
    PaymentCategoryInput,
    GetPaymentCategoriesResponse,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
} from './lib/payment-category.types';

// Finance
export type {
    FinanceRecordSource,
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
    SetTransactionCategoryRequest,
    SetTransactionCategoryResponse,
} from './lib/finance.types';
export {
    NOT_IN_BRAINTREE,
    UNCOLLECTED_STATUSES,
    netAmount,
} from './lib/finance.types';

// Checkout (one payment for several children)
export type {
    CheckoutChild,
    CheckoutPrice,
    CheckoutRefusal,
    CheckoutRequest,
    CheckoutResponse,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from './lib/checkout.types';

// Checks (paying by check)
export type {
    CheckAnswer,
    CheckDue,
    CheckInstructions,
    CheckRequest,
    FamilyCheck,
    GetChecksResponse,
    MarkCheckReceivedRequest,
} from './lib/check.types';

// Family (shared details for all of a parent's children)
export { LONGEST_ENROLLMENT_COMMENT } from './lib/family.types';
export type {
    GetFamilyResponse,
    GetNewEnrollmentStatusResponse,
    GetPermissionsResponse,
    PublishPermissionRequest,
    PublishPermissionResponse,
    SendEnrollmentCommentRequest,
    SendEnrollmentCommentResponse,
    RefusedAnswers,
    RemoveChildRequest,
    SaveChildRequest,
    SaveChildResponse,
    SaveFamilyProgressRequest,
    SaveFamilyRequest,
    SaveFamilyResponse,
    SignPermissionsRequest,
    SignPermissionsResponse,
} from './lib/family.types';
export * from './lib/browser-error.types';

// My enrollments (what a parent sees in their account)
export type {
    EnrolledChild,
    EnrolledClass,
    FamilyPayment,
    MyEnrollmentsResponse,
} from './lib/my-enrollments.types';

export {
    LONGEST_TEACHING_IDEA,
    TEACHING_DAYS,
    TEACHING_REPLIES,
} from './lib/teaching.types';
export type {
    AskTeachersRequest,
    AskTeachersResponse,
    TeachingAnswer,
    TeachingDay,
    TeachingReply,
} from './lib/teaching.types';

export {
    LONGEST_CLASS_NAME,
    LONGEST_DRAFT_TEXT,
    MOST_DRAFT_CLASSES,
    MOST_DRAFTS,
} from './lib/semester-drafts.types';
export type {
    MakeDraftClassesRequest,
    MakeDraftClassesResponse,
    SemesterDraftsRequest,
    SemesterDraftsResponse,
} from './lib/semester-drafts.types';
export type {
    RegisterSlingshotGroupResponse,
    SlingshotGroup,
} from './lib/slingshot-group.types';
