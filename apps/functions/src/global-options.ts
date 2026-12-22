import { setGlobalOptions } from 'firebase-functions/v2';

/**
 * One instance answers up to 80 requests at once, far more than we ever get.
 * Without a cap, each function may scale to Google's default, and a release
 * that replaces many functions can run out of the project's CPU quota.
 *
 * The default 256 MiB is too little for that one instance: `allStudents` has
 * used 99% of it.
 */
setGlobalOptions({ maxInstances: 1, memory: '512MiB' });
