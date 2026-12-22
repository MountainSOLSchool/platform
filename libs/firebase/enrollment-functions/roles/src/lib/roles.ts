import { AuthUtility, Functions } from '@sol/firebase/functions';

export const roles = Functions.endpoint
    .signedIn()
    .handle(async (request, response) => {
        const user = request.caller;
        const roles = await AuthUtility.getUserRoles(user);

        response.send(roles);
    });
