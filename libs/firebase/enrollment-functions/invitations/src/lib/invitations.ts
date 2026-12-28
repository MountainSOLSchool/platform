import { CheckRepository } from '@sol/classes/enrollment/repository';
import { resolveAudience } from '@sol/firebase/enrollment-functions/contact-audiences';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    GetInvitationRequest,
    GetInvitationResponse,
    GetSentInvitationsResponse,
    LeaveOutOfInvitationsRequest,
    MarkInvitationSentRequest,
} from '@sol/ts/firebase/api-types';
import { InvitationRepository } from './invitation-repository';
import { whoToInvite } from './who-to-invite';

const getInvitation = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<GetInvitationRequest>(async (request, response) => {
        const semesterId = readSemesterId(request.body.data?.semesterId);
        if (!semesterId) {
            response.status(400).send({ error: 'semesterId is required' });
            return;
        }
        const [recent, enrolled, leftOut, checks] = await Promise.all([
            resolveAudience({ type: 'recentYears', years: 1 }, false),
            // Either parent may have enrolled the child.
            resolveAudience({ type: 'semester', semesterId }, true),
            InvitationRepository.getLeftOut(),
            CheckRepository.getSavedInstructions(),
        ]);
        const answer: GetInvitationResponse = {
            ...whoToInvite(recent.contacts, enrolled.contacts, leftOut),
            mailingAddress: checks.mailTo,
        };
        response.send(answer);
    });

const getSent = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<void>(async (_request, response) => {
        const answer: GetSentInvitationsResponse = {
            sent: await InvitationRepository.getSent(),
        };
        response.send(answer);
    });

/** Staff send it from Gmail, so only they know that it went. */
const markSent = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<MarkInvitationSentRequest>(async (request, response) => {
        const { families, isSent } = request.body.data ?? {};
        const semesterId = readSemesterId(request.body.data?.semesterId);
        if (
            !semesterId ||
            typeof isSent !== 'boolean' ||
            !Number.isInteger(families) ||
            families < 0
        ) {
            response.status(400).send();
            return;
        }
        if (isSent) {
            await InvitationRepository.markSent({
                semesterId,
                families,
                sentAt: new Date().toISOString(),
            });
        } else {
            await InvitationRepository.undoSent(semesterId);
        }
        response.send({ isDone: true });
    });

const leaveOut = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<LeaveOutOfInvitationsRequest>(async (request, response) => {
        const { email, isLeftOut } = request.body.data ?? {};
        if (
            typeof email !== 'string' ||
            !email.includes('@') ||
            email.length > LONGEST_EMAIL ||
            typeof isLeftOut !== 'boolean'
        ) {
            response.status(400).send();
            return;
        }
        await InvitationRepository.leaveOut(
            email.trim().toLowerCase(),
            isLeftOut
        );
        response.send({ isDone: true });
    });

/** Everything the staff Invite Families page calls. */
export const invitations = Functions.router({
    getInvitation,
    getSent,
    markSent,
    leaveOut,
});

const LONGEST_EMAIL = 254;

const readSemesterId = (value: unknown): string | undefined =>
    typeof value === 'string' && /^[\w-]{1,60}$/.test(value)
        ? value
        : undefined;
