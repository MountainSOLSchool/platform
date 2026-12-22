import { decideAccess, type Access } from './access.utility';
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
            'Authorization,Content-Type'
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
        private readonly access: DeclaredAccess
    ) {}

    usingSecrets(...secretNames: Array<string>) {
        const secrets = Object.fromEntries(
            secretNames.map((name) => [name, defineSecret(name)])
        );
        return new FunctionBuilder(secrets, this.strings, this.access);
    }

    usingStrings(...stringNames: Array<string>) {
        const strings = Object.fromEntries([
            ['ALLOWED_ORIGINS', ALLOWED_ORIGINS],
            ...stringNames.map((name) => [name, defineString(name)]),
        ]);
        return new FunctionBuilder(this.secrets, strings, this.access);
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
            access
        );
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
        const { access, secrets, strings } = this;

        const endpoint = onRequest(
            { secrets: Object.values(secrets) },
            (request, response) =>
                corsMiddleware(request, response, async () => {
                    try {
                        const decision = await decideAccess(access, request);
                        if (!decision.granted) {
                            response.status(403).send('Unauthorized');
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
        return Object.assign(endpoint, { access: access as Access });
    }
}

const valuesOf = (params: Record<string, SecretParam | StringParam>) =>
    Object.fromEntries(
        Object.entries(params).map(([name, param]) => [name, param.value()])
    );

export class Functions {
    public static endpoint = new FunctionBuilder({}, {}, undefined);
}

interface ParsedQs {
    [key: string]: undefined | string | string[] | ParsedQs | ParsedQs[];
}
