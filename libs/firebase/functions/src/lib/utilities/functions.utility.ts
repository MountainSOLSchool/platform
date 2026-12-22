import { decideAccess, valueAt, type Access } from './access.utility';
import { passesAppCheck } from './app-check.utility';
import { NewEnrollmentUtility } from './new-enrollment.utility';
import { visitorAddress, withinPaymentLimits } from './payment-limit.utility';
import type { Caller, Role } from './auth.utility';
import {
    defineSecret,
    defineString,
    type SecretParam,
    type StringParam,
} from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { type Request } from 'firebase-functions/v2/https';
import type * as express from 'express';

const ALLOWED_ORIGINS = defineString('ALLOWED_ORIGINS');

const corsMiddleware = (
    req: Request,
    res: express.Response,
    next: () => void | Promise<void>
) => {
    const origin = req.headers.origin;
    const allowedOrigins = ALLOWED_ORIGINS.value()
        .split(',')
        .map((o) => o.trim());

    if (!origin) {
        res.status(400).json({
            error: 'Bad Request: Origin header is required',
        });
        return;
    }

    if (allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader(
            'Access-Control-Allow-Methods',
            'GET, POST, OPTIONS, PUT, PATCH, DELETE'
        );
        res.setHeader(
            'Access-Control-Allow-Headers',
            'Authorization,Content-Type,X-Firebase-AppCheck'
        );

        if (req.method === 'OPTIONS') {
            res.status(204).send();
            return;
        }

        return next();
    } else {
        res.status(400).json({
            error: 'Bad Request: Origin not allowed by CORS policy',
            origin,
            allowedOrigins,
        });
    }
};

interface Protection {
    appCheck?: string;
    paymentLimit?: { endpoint: string; emailPath?: string };
    newEnrollmentOnly?: boolean;
}

type EndpointRequest<RequestData, QueryData, DeclaredAccess> = Omit<
    Request,
    'body' | 'query'
> & {
    body: { data: RequestData };
    query: QueryData;
    /** Who is calling. Public endpoints have no caller. */
    caller: DeclaredAccess extends { type: 'public' } ? undefined : Caller;
};

/**
 * Builds an HTTP endpoint. An endpoint has to say who may call it before it can
 * be given a handler: `handle` doesn't type-check until one of `publicAccess`,
 * `signedIn`, `restrictedToRoles` or `restrictedToStudentFamily` is called.
 */
class FunctionBuilder<DeclaredAccess extends Access | undefined> {
    constructor(
        private readonly secrets: Record<string, SecretParam>,
        private readonly strings: Record<string, StringParam>,
        private readonly access: DeclaredAccess,
        private readonly protection: Protection = {}
    ) {}

    usingSecrets(...secretNames: Array<string>) {
        const secrets = Object.fromEntries(
            secretNames.map((name) => [name, defineSecret(name)])
        );
        return new FunctionBuilder(
            secrets,
            this.strings,
            this.access,
            this.protection
        );
    }

    usingStrings(...stringNames: Array<string>) {
        const strings = Object.fromEntries([
            ['ALLOWED_ORIGINS', ALLOWED_ORIGINS],
            ...stringNames.map((name) => [name, defineString(name)]),
        ]);
        return new FunctionBuilder(
            this.secrets,
            strings,
            this.access,
            this.protection
        );
    }

    /** Anyone may call it, signed in or not. Say why that's safe. */
    publicAccess(reason: string) {
        return this.withAccess({ type: 'public', reason });
    }

    /**
     * Any account may call it, and anyone can make an account. The handler must
     * only touch what belongs to `request.caller`.
     */
    signedIn() {
        return this.withAccess({ type: 'signedIn' });
    }

    /** The caller must hold every one of these roles. */
    restrictedToRoles(...roles: [Role, ...Array<Role>]) {
        return this.withAccess({ type: 'roles', roles });
    }

    /**
     * Only the student's family or an admin. `studentIdPath` is where the
     * student's ID is in the request data, e.g. `student.id`.
     */
    restrictedToStudentFamily(
        studentIdPath: string,
        { allowNewStudent = false } = {}
    ) {
        return this.withAccess({
            type: 'studentFamily',
            studentIdPath,
            allowNewStudent,
        });
    }

    private withAccess<NewAccess extends Access>(access: NewAccess) {
        return new FunctionBuilder<NewAccess>(
            this.secrets,
            this.strings,
            access,
            this.protection
        );
    }

    /**
     * Requires the call to come from our own site (see `app-check.utility.ts`
     * for how strictly). `endpoint` is the function's name, for the logs.
     */
    withAppCheck(endpoint: string) {
        return new FunctionBuilder(this.secrets, this.strings, this.access, {
            ...this.protection,
            appCheck: endpoint,
        });
    }

    /** Refuses everyone but admins until the new enrollment is switched on. */
    partOfNewEnrollment() {
        return new FunctionBuilder(this.secrets, this.strings, this.access, {
            ...this.protection,
            newEnrollmentOnly: true,
        });
    }

    /**
     * For endpoints that charge a card: App Check, plus a limit on attempts per
     * network address and per person. A person is the caller when signed in,
     * otherwise the email at `emailPath` in the request data.
     */
    takesPayment(endpoint: string, { emailPath }: { emailPath?: string } = {}) {
        return new FunctionBuilder(this.secrets, this.strings, this.access, {
            ...this.protection,
            appCheck: endpoint,
            paymentLimit: { endpoint, emailPath },
        });
    }

    handle<RequestData, QueryData extends ParsedQs = ParsedQs>(
        this: FunctionBuilder<DeclaredAccess & Access>,
        handler: (
            request: EndpointRequest<RequestData, QueryData, DeclaredAccess>,
            response: express.Response,
            secrets: Record<string, string>,
            strings: Record<string, string>
        ) => void | Promise<void>
    ) {
        const { access, secrets, strings, protection } = this;

        const endpoint = onRequest(
            { secrets: Object.values(secrets) },
            (request, response) =>
                corsMiddleware(request, response, async () => {
                    try {
                        const { appCheck, paymentLimit, newEnrollmentOnly } =
                            protection;
                        if (
                            appCheck &&
                            !(await passesAppCheck(request, appCheck))
                        ) {
                            refuse(response, 401, 'UNAUTHENTICATED');
                            return;
                        }
                        const decision = await decideAccess(access, request);
                        if (!decision.granted) {
                            response.status(403).send('Unauthorized');
                            return;
                        }
                        if (
                            newEnrollmentOnly &&
                            !(await NewEnrollmentUtility.isOpenTo(
                                decision.caller
                            ))
                        ) {
                            refuse(response, 403, 'PERMISSION_DENIED');
                            return;
                        }
                        if (
                            paymentLimit &&
                            !(await withinPaymentLimits(paymentLimit.endpoint, {
                                address: visitorAddress(request),
                                person:
                                    decision.caller?.uid ??
                                    valueAt(
                                        request.body?.data,
                                        paymentLimit.emailPath ?? ''
                                    ),
                            }))
                        ) {
                            refuse(response, 429, 'RESOURCE_EXHAUSTED');
                            return;
                        }
                        await handler(
                            Object.assign(request, {
                                caller: decision.caller,
                            }) as unknown as Parameters<typeof handler>[0],
                            {
                                ...response,
                                status: (code: number) => response.status(code),
                                send: (data: unknown) => {
                                    response.send({
                                        data: data === undefined ? null : data,
                                    });
                                },
                            } as express.Response,
                            valuesOf(secrets),
                            valuesOf(strings)
                        );
                    } catch (error) {
                        console.error('Unhandled error in endpoint:', error);
                        if (!response.headersSent) {
                            response.status(500).send();
                        }
                    }
                })
        );
        // The access tests read this to find out what each endpoint promises.
        return Object.assign(endpoint, {
            access: access as Access,
            protection,
        });
    }
}

/** Refuses in the shape the Firebase client SDK understands. */
const refuse = (response: express.Response, code: number, status: string) =>
    response.status(code).json({
        error: { status, message: 'This request could not be accepted.' },
    });

const valuesOf = (params: Record<string, SecretParam | StringParam>) =>
    Object.fromEntries(
        Object.entries(params).map(([name, param]) => [name, param.value()])
    );

/** What `handle` returns. A plain `onRequest` isn't one: it has no access. */
type Endpoint = ReturnType<typeof onRequest> & {
    access: Access;
    protection: Protection;
};

/**
 * One function that answers for several endpoints, so a release has fewer to
 * replace. `/discounts/getDiscount` goes to the route `getDiscount`, which
 * checks access, App Check and limits itself, as it does on its own.
 *
 * Routes share the function's memory and time limit, and its secrets.
 */
function router<Routes extends Record<string, Endpoint>>(routes: Routes) {
    const secrets = Object.values(routes).flatMap(
        ({ __endpoint }) =>
            __endpoint.secretEnvironmentVariables?.map(({ key }) => key) ?? []
    );
    const group = onRequest(
        { secrets: [...new Set(secrets)] },
        async (request, response) => {
            const name = request.path.slice(1);
            if (!Object.hasOwn(routes, name)) {
                response.status(404).send();
                return;
            }
            await routes[name](request, response);
        }
    );
    // The access tests check every route.
    return Object.assign(group, { routes });
}

export class Functions {
    public static endpoint = new FunctionBuilder({}, {}, undefined);
    public static router = router;
}

interface ParsedQs {
    [key: string]: undefined | string | string[] | ParsedQs | ParsedQs[];
}
