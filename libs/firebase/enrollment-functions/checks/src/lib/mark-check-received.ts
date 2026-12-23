import { schoolDay } from '@sol/classes/domain';
import { CheckRepository } from '@sol/classes/enrollment/repository';

import { Functions, Role } from '@sol/firebase/functions';
import type { MarkCheckReceivedRequest } from '@sol/ts/firebase/api-types';
import { readCheckoutId } from './read-request';

const LONGEST_NUMBER = 30;

export const markCheckReceived = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<MarkCheckReceivedRequest>(async (request, response) => {
        const { amount, receivedOn, number } = request.body.data ?? {};
        const checkoutId = readCheckoutId(request.body.data?.checkoutId);
        const checkNumber = String(number ?? '').trim();
        if (
            !checkoutId ||
            typeof amount !== 'number' ||
            !isPastDay(receivedOn) ||
            checkNumber.length > LONGEST_NUMBER
        ) {
            response.status(400).send();
            return;
        }
        const { uid, email } = request.caller;
        response.send(
            await CheckRepository.receive(checkoutId, amount, {
                on: receivedOn,
                by: email ?? uid,
                ...(checkNumber && { number: checkNumber }),
            })
        );
    });

/** A real day, up to today. */
function isPastDay(day: unknown): day is string {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        return false;
    }
    const ms = Date.parse(`${day}T12:00:00Z`);
    return (
        !isNaN(ms) &&
        new Date(ms).toISOString().startsWith(day) &&
        day <= schoolDay(Date.now())
    );
}
