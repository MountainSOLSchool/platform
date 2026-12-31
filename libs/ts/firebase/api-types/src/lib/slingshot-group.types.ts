/** A teacher or group leader who wants to take part in the Slingshot Challenge. */
export interface SlingshotGroup {
    name: string;
    email: string;
    phone: string;
    organization: string;
    address: string;
    questions: string;
    videos: string;
}

export interface RegisterSlingshotGroupResponse {
    /** False on dev and in the emulator, where nothing reaches the school. */
    wasSent: boolean;
}
