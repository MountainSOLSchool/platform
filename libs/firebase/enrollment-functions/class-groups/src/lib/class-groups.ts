import { _toPublicGroup } from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';
import { Semester } from '@sol/firebase/classes/semester';

export const classGroups = Functions.endpoint
    .publicAccess('Families browse classes before signing in.')
    .handle<{
        query: Array<{ id: string; semesterId: string }>;
    }>(async (request, response) => {
        const query = request.body.data.query;

        const groupIdsBySemesterId = query.reduce(
            (acc, { id, semesterId }) => {
                if (!acc[semesterId]) {
                    acc[semesterId] = [];
                }
                acc[semesterId].push(id);
                return acc;
            },
            {} as Record<string, Array<string>>
        );

        const groups = Object.fromEntries(
            await Promise.all(
                Object.entries(groupIdsBySemesterId).map(
                    async ([semesterId, groupIds]) => {
                        const found =
                            await Semester.of(semesterId).groups.getMany(
                                groupIds
                            );
                        return [semesterId, found.map(_toPublicGroup)] as const;
                    }
                )
            )
        );

        response.send({ groups });
    });
