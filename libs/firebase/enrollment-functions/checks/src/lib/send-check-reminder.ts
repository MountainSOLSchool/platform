import { CheckRepository, totalOf } from '@sol/classes/enrollment/repository';
import { AuthUtility, Functions, Role } from '@sol/firebase/functions';
import { describeCheck } from '@sol/ts/enrollment-email-template';
import type { CheckRequest } from '@sol/ts/firebase/api-types';
import { readCheckoutId } from './read-request';

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';

export const sendCheckReminder = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<CheckRequest>(async (request, response) => {
        const checkoutId = readCheckoutId(request.body.data?.checkoutId);
        if (!checkoutId) {
            response.status(400).send({ error: 'checkoutId is required' });
            return;
        }
        const instructions = await CheckRepository.getInstructions();
        if (!instructions) {
            response
                .status(400)
                .send({ error: 'Write where to send checks first' });
            return;
        }
        const [first] = await CheckRepository.getByCheckout(checkoutId);
        if (!first) {
            response.status(404).send();
            return;
        }
        // Where their confirmation went.
        const { email } = await AuthUtility.getUser(first.userId);
        const caller = request.caller;
        response.send(
            await CheckRepository.remind(
                checkoutId,
                caller.email ?? caller.uid,
                (owed) => ({
                    to: email ?? first.contactEmail,
                    message: {
                        from: SCHOOL,
                        replyTo: SCHOOL,
                        subject: 'A reminder about your check',
                        // Plain text, so nothing a parent typed acts as HTML.
                        text: [
                            `Hello! We haven't received your check yet for ${names(owed)}.`,
                            describeCheck({
                                ...instructions,
                                total: totalOf(owed),
                                dueOn: first.check.dueOn,
                                isShared: owed.length > 1,
                            }).join('\n'),
                            "If it's already in the mail, thank you, and please ignore this. Questions? Just reply to this email.",
                            'Mountain SOL School',
                        ].join('\n\n'),
                    },
                })
            )
        );
    });

const names = (owed: Array<{ studentName: string }>) =>
    new Intl.ListFormat('en-US').format(
        owed.map(({ studentName }) => studentName)
    );
