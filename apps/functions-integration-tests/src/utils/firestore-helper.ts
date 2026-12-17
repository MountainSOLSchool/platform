import { EMULATOR_CONFIG } from './emulator-config';

const FIRESTORE_URL = `http://${EMULATOR_CONFIG.firestoreHost}`;

export class FirestoreRef {
    constructor(public readonly path: string) {}
}

export class FirestoreTimestamp {
    constructor(public readonly date: Date) {}
}

export async function clearFirestoreEmulator(): Promise<void> {
    const url = `${FIRESTORE_URL}/emulator/v1/projects/${EMULATOR_CONFIG.projectId}/databases/(default)/documents`;
    await fetch(url, { method: 'DELETE' });
}

export async function setFirestoreDoc(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>
): Promise<void> {
    const url = `${FIRESTORE_URL}/v1/projects/${EMULATOR_CONFIG.projectId}/databases/(default)/documents/${collectionPath}/${docId}`;

    const fields = convertToFirestoreFields(data);

    const response = await fetch(url, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer owner',
        },
        body: JSON.stringify({ fields }),
    });

    if (!response.ok) {
        throw new Error(
            `Failed to set Firestore doc ${collectionPath}/${docId}: ${await response.text()}`
        );
    }
}

function convertToFirestoreFields(
    data: Record<string, unknown>
): Record<string, unknown> {
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
        fields[key] = convertValue(value);
    }
    return fields;
}

function convertValue(value: unknown): unknown {
    if (value === null || value === undefined) {
        return { nullValue: null };
    }
    if (value instanceof FirestoreRef) {
        return {
            referenceValue: `projects/${EMULATOR_CONFIG.projectId}/databases/(default)/documents/${value.path}`,
        };
    }
    if (value instanceof FirestoreTimestamp) {
        return { timestampValue: value.date.toISOString() };
    }
    if (value instanceof Date) {
        return { timestampValue: value.toISOString() };
    }
    if (typeof value === 'string') {
        return { stringValue: value };
    }
    if (typeof value === 'number') {
        if (Number.isInteger(value)) {
            return { integerValue: String(value) };
        }
        return { doubleValue: value };
    }
    if (typeof value === 'boolean') {
        return { booleanValue: value };
    }
    if (Array.isArray(value)) {
        return {
            arrayValue: {
                values: value.map(convertValue),
            },
        };
    }
    if (typeof value === 'object') {
        return {
            mapValue: {
                fields: convertToFirestoreFields(
                    value as Record<string, unknown>
                ),
            },
        };
    }
    return { stringValue: String(value) };
}

export interface FirestoreDoc {
    id: string;
    data: Record<string, unknown>;
}

export async function getFirestoreDoc(
    collectionPath: string,
    docId: string
): Promise<Record<string, unknown> | undefined> {
    const url = `${FIRESTORE_URL}/v1/projects/${EMULATOR_CONFIG.projectId}/databases/(default)/documents/${collectionPath}/${docId}`;
    const response = await fetch(url, {
        headers: { Authorization: 'Bearer owner' },
    });
    if (response.status === 404) {
        return undefined;
    }
    if (!response.ok) {
        throw new Error(
            `Failed to read Firestore doc ${collectionPath}/${docId}: ${await response.text()}`
        );
    }
    const doc = (await response.json()) as {
        fields?: Record<string, unknown>;
    };
    return convertFromFirestoreFields(doc.fields ?? {});
}

export async function listFirestoreDocs(
    collectionPath: string
): Promise<FirestoreDoc[]> {
    const url = `${FIRESTORE_URL}/v1/projects/${EMULATOR_CONFIG.projectId}/databases/(default)/documents/${collectionPath}?pageSize=300`;
    const response = await fetch(url, {
        headers: { Authorization: 'Bearer owner' },
    });
    if (!response.ok) {
        throw new Error(
            `Failed to list Firestore collection ${collectionPath}: ${await response.text()}`
        );
    }
    const body = (await response.json()) as {
        documents?: Array<{ name: string; fields?: Record<string, unknown> }>;
    };
    return (body.documents ?? []).map((doc) => ({
        id: doc.name.split('/').pop() ?? '',
        data: convertFromFirestoreFields(doc.fields ?? {}),
    }));
}

function convertFromFirestoreFields(
    fields: Record<string, unknown>
): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
        data[key] = convertFromValue(value as Record<string, unknown>);
    }
    return data;
}

function convertFromValue(value: Record<string, unknown>): unknown {
    if ('stringValue' in value) return value['stringValue'];
    if ('integerValue' in value) return Number(value['integerValue']);
    if ('doubleValue' in value) return value['doubleValue'];
    if ('booleanValue' in value) return value['booleanValue'];
    if ('nullValue' in value) return null;
    if ('timestampValue' in value)
        return new Date(value['timestampValue'] as string);
    if ('referenceValue' in value) return value['referenceValue'];
    if ('arrayValue' in value) {
        const values =
            (value['arrayValue'] as { values?: unknown[] }).values ?? [];
        return values.map((v) =>
            convertFromValue(v as Record<string, unknown>)
        );
    }
    if ('mapValue' in value) {
        return convertFromFirestoreFields(
            (value['mapValue'] as { fields?: Record<string, unknown> })
                .fields ?? {}
        );
    }
    return undefined;
}
