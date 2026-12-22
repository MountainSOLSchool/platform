// `emulators:exec` sets the first two. Set the third as well to run beside
// emulators that already hold the usual ports.
const env = process.env;

export const EMULATOR_CONFIG = {
    projectId: 'mountain-sol-platform',
    functionsHost: env['FUNCTIONS_EMULATOR_URL'] ?? 'http://localhost:5001',
    firestoreHost: env['FIRESTORE_EMULATOR_HOST'] ?? 'localhost:8080',
    authHost: env['FIREBASE_AUTH_EMULATOR_HOST'] ?? 'localhost:9099',
    region: 'us-central1',
    origin: 'http://localhost:4200',
} as const;

export function getFunctionUrl(functionName: string): string {
    const { functionsHost, projectId, region } = EMULATOR_CONFIG;
    return `${functionsHost}/${projectId}/${region}/${functionName}`;
}
