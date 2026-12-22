import type { CheckoutRefusal } from '@sol/ts/firebase/api-types';

export interface Explanation {
    title: string;
    text: string;
    /** Where it can be fixed, when that isn't this page. */
    link?: { path: string; label: string };
}

const TRY_AGAIN_SAFELY =
    "When you try again, we check for this payment first, so you won't be charged twice.";

/** What went wrong, whether money moved, and what to do. */
export function explainRefusal(
    refusal: CheckoutRefusal,
    names: {
        ofClass: (id: string) => string;
        ofChild: (id: string) => string;
    }
): Explanation {
    switch (refusal.reason) {
        case 'priceChanged':
            return {
                title: 'The price changed',
                text: "You haven't been charged. Check the new total below before you pay.",
            };
        case 'classesUnavailable':
            return {
                title: refusal.classes
                    .map(({ id, isClosed, spotsLeft }) =>
                        isClosed
                            ? `${names.ofClass(id)} has closed`
                            : spotsLeft === 0
                              ? `${names.ofClass(id)} just filled up`
                              : `${names.ofClass(id)} only has ${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`
                    )
                    .join('. '),
                text: "You haven't been charged. Change your classes or who's in them, then come back here.",
                link: { path: '/enroll/classes', label: 'Change classes' },
            };
        case 'alreadyEnrolled':
            return {
                title: `${names.ofChild(refusal.childId)} is already in ${names.ofClass(refusal.classId)}`,
                text: "You haven't been charged. Take that class off, or choose someone else for it.",
                link: { path: '/enroll/who', label: "Change who's in it" },
            };
        case 'notSigned':
            return {
                title: 'The permissions need signing again',
                text: "Something you signed for has changed. You haven't been charged.",
                link: {
                    path: '/enroll/permissions',
                    label: 'Go to permissions',
                },
            };
        case 'detailsMissing':
            return {
                title: 'Some details are missing',
                text: "You haven't been charged. Finish your details, then come back here.",
                link: { path: '/enroll/details', label: 'Go to your details' },
            };
        case 'declined':
            return {
                title: "Your payment didn't go through",
                text: "You haven't been charged. Check the details, or pay another way.",
            };
        case 'cancelled':
            return {
                title: 'Something went wrong on our side',
                text: 'We cancelled your payment and nobody was enrolled. Your bank may show it for a few days before it disappears. Please try again.',
            };
        case 'inProgress':
            return {
                title: 'A payment is still going through',
                text: `Wait a minute or two, then try again. ${TRY_AGAIN_SAFELY}`,
            };
        case 'unsure':
            return {
                title: "We can't tell if your payment went through",
                text: `Wait two minutes, then try again. ${TRY_AGAIN_SAFELY} If this keeps happening, email info@mountainsol.org.`,
            };
    }
}

/** These could have been paid, so the next try must be the same checkout. */
export const mayHavePaid = ({ reason }: CheckoutRefusal): boolean =>
    reason === 'unsure' || reason === 'inProgress';
