import { DatabaseUtility } from '@sol/firebase/database';

/** Each student's primary contact, by student ID. */
export async function _getContactNames(
    studentIds: string[]
): Promise<Map<string, string>> {
    const ids = [...new Set(studentIds)];
    if (!ids.length) {
        return new Map();
    }
    const db = DatabaseUtility.getDatabase();
    const docs = await db.getAll(
        ...ids.map((id) => db.collection('students').doc(id)),
        { fieldMask: ['primary_first_name', 'primary_last_name'] }
    );
    return new Map(
        docs.map((doc) => [
            doc.id,
            [doc.get('primary_first_name'), doc.get('primary_last_name')]
                .filter(Boolean)
                .join(' '),
        ])
    );
}
