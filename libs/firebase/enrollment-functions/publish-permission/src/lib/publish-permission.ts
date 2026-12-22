import { Functions, Role } from '@sol/firebase/functions';
import { checkWording } from '@sol/student/domain';
import { PermissionRepository } from '@sol/student/permissions';
import type {
    PublishPermissionRequest,
    PublishPermissionResponse,
} from '@sol/ts/firebase/api-types';

/** New wording for parents to sign from now on. Earlier signatures keep theirs. */
export const publishPermission = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<PublishPermissionRequest>(async (request, response) => {
        const { replaces, wording: typed } = request.body.data ?? {};
        const { wording, problems } = checkWording(typed);
        const published =
            replaces && problems.length === 0
                ? await PermissionRepository.publish(
                      replaces,
                      wording,
                      request.caller.uid
                  )
                : undefined;
        const answer: PublishPermissionResponse = published
            ? { published }
            : {
                  problems:
                      problems.length > 0
                          ? problems
                          : [
                                {
                                    field: 'replaces',
                                    message:
                                        'Someone published newer wording. Reload the page to see it.',
                                },
                            ],
              };
        response.send(answer);
    });
