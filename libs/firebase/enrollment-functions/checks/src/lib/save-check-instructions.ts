import { CheckRepository } from '@sol/classes/enrollment/repository';
import { Functions, Role } from '@sol/firebase/functions';
import type { CheckInstructions } from '@sol/ts/firebase/api-types';

const LONGEST = 300;

/** Leaving either one empty stops families from choosing a check. */
export const saveCheckInstructions = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<CheckInstructions>(async (request, response) => {
        const { payTo, mailTo } = request.body.data ?? {};
        if (!isText(payTo) || !isText(mailTo)) {
            response.status(400).send();
            return;
        }
        await CheckRepository.saveInstructions({
            payTo: payTo.trim(),
            mailTo: mailTo.trim(),
        });
        response.send({ isDone: true });
    });

const isText = (value: unknown): value is string =>
    typeof value === 'string' && value.length <= LONGEST;
