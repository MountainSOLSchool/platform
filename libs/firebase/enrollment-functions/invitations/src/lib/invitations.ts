import { CheckRepository } from '@sol/classes/enrollment/repository';
import { resolveAudience } from '@sol/firebase/enrollment-functions/contact-audiences';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    GetInvitationRequest,
    GetInvitationResponse,
    GetSentInvitationsResponse,
    LeaveOutOfInvitationsRequest,
    MarkInvitationSentRequest,
    OutreachProgress,
} from '@sol/ts/firebase/api-types';
import { InvitationRepository } from './invitation-repository';
import { whoToInvite } from './who-to-invite';

const LONGEST_EMAIL = 254;
const LONGEST_NAME = 60;

const getInvitation = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<GetInvitationRequest>(async (request, response) => {
        const { semesterId, fromSemesterId } = request.body.data ?? {};
        if (!isId(semesterId) || !isIdOrMissing(fromSemesterId)) {
            response.status(400).send({ error: 'semesterId is required' });
            return;
        }
        const [recent, enrolled, leftOut, checks] = await Promise.all([
            resolveAudience(
                fromSemesterId
                    ? { type: 'semester', semesterId: fromSemesterId }
                    : { type: 'recentYears', years: 1 },
                false
            ),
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
        const [sent, progress] = await Promise.all([
            InvitationRepository.getSent(),
            InvitationRepository.getProgress(),
        ]);
        const answer: GetSentInvitationsResponse = { sent, progress };
        response.send(answer);
    });

/** Staff send it from Gmail, so only they know that it went. */
const markSent = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<MarkInvitationSentRequest>(async (request, response) => {
        const { semesterId, fromSemesterId, families, isSent } =
            request.body.data ?? {};
        if (
            !isId(semesterId) ||
            !isIdOrMissing(fromSemesterId) ||
            typeof isSent !== 'boolean' ||
            !Number.isInteger(families) ||
            families < 0
        ) {
            response.status(400).send();
            return;
        }
        const invited = {
            semesterId,
            ...(fromSemesterId && { fromSemesterId }),
        };
        if (isSent) {
            await InvitationRepository.markSent({
                ...invited,
                families,
                sentAt: new Date().toISOString(),
            });
        } else {
            await InvitationRepository.undoSent(invited);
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

const saveProgress = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<OutreachProgress>(async (request, response) => {
        const { taskId, who, isDone } = request.body.data ?? {};
        if (
            !isId(taskId) ||
            typeof who !== 'string' ||
            who.length > LONGEST_NAME ||
            typeof isDone !== 'boolean'
        ) {
            response.status(400).send();
            return;
        }
        await InvitationRepository.saveProgress({
            taskId,
            who: who.trim(),
            isDone,
        });
        response.send({ isDone: true });
    });

/** What the Invite Families page and the Reaching families card call. */
export const invitations = Functions.router({
    getInvitation,
    getSent,
    markSent,
    leaveOut,
    saveProgress,
});

const isId = (value: unknown): value is string =>
    typeof value === 'string' && /^[\w-]{1,60}$/.test(value);

const isIdOrMissing = (value: unknown): value is string | undefined =>
    value === undefined || isId(value);
