import type { SlingshotGroup } from '@sol/ts/firebase/api-types';

const FORM =
    'https://docs.google.com/forms/d/e/1FAIpQLScprNI1fR1v13m_s9GoH4DVTFviBf2ZW8vU6_HlRg5goUFjXg/formResponse';

/** The school's own questions. They change if someone replaces a question there. */
const QUESTION_IDS: Record<keyof SlingshotGroup, string> = {
    name: '1412387472',
    email: '2030344816',
    phone: '1536881306',
    organization: '478013981',
    address: '1546303880',
    questions: '2053301800',
    videos: '275219904',
};

/**
 * Adds a registration to the school's Google Form, so staff keep one list of
 * responses. Google refuses an incomplete one with a 400, and sends a closed
 * form to another address.
 */
export async function sendToForm(group: SlingshotGroup): Promise<void> {
    const body = new URLSearchParams();
    for (const [field, id] of Object.entries(QUESTION_IDS)) {
        body.set(`entry.${id}`, group[field as keyof SlingshotGroup]);
    }
    const { ok, status, url } = await fetch(FORM, { method: 'POST', body });
    if (!ok || new URL(url).pathname !== new URL(FORM).pathname) {
        throw new Error(`Google Form refused a registration (${status})`);
    }
}
