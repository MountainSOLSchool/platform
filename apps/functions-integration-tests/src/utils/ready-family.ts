import type { ChildDetails, Family } from '@sol/student/domain';
import type { GetFamilyResponse } from '@sol/ts/firebase/api-types';
import type { TestUser } from './auth-helper';
import { callFunction } from './http-client';

const family: Family = {
    contact: {
        firstName: 'Robin',
        lastName: 'Alder',
        email: 'robin@test.com',
        phone: '304-555-0142',
    },
    address: {
        street: '12 Sample St',
        city: 'Morgantown',
        state: 'WV',
        zip: '26505',
    },
    guardians: [
        {
            name: 'Robin Alder',
            relationship: 'Mother',
            phone: '304-555-0142',
            email: 'robin@test.com',
        },
    ],
    pickup: { codeWord: 'heron', people: [] },
    emergencyContacts: [
        { name: 'May Alder', relationship: 'Aunt', phone: '304-555-0118' },
        { name: 'Ben Finch', relationship: 'Neighbor', phone: '304-555-0163' },
    ],
    doctor: { name: 'Dr. Sample', phone: '304-555-0190' },
    insurance: { isInsured: false, company: '', memberId: '' },
};
export const childNamed = (firstName: string): ChildDetails => ({
    basics: { firstName, lastName: 'Alder', birthDate: '2018-03-09' },
    about: {
        pronouns: 'they/them',
        school: 'Sample Elementary',
        tshirtSize: 'S',
        email: '',
        phone: '',
        notes: '',
    },
    livesWith: [{ name: 'Robin Alder', lives: true }],
    health: {
        hasLifeThreateningAllergy: true,
        allergies: 'Bees',
        medications: [],
        mayGiveMedication: false,
        heightFeet: 4,
        heightInches: 0,
        weightPounds: 61,
        medicalNotes: '',
    },
    outdoors: {
        sunscreen: true,
        naturalBugSpray: true,
        deetBugSpray: false,
        photos: 'no',
    },
});

/** Adds these children through the new enrollment, ready to pay for. */
export async function setUpReadyFamily(
    user: TestUser,
    names: Array<string>
): Promise<Array<string>> {
    const call = <T>(functionName: string, data?: object) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    await call('saveFamily', { changes: family });
    const ids: Array<string> = [];
    for (const name of names) {
        const changes = childNamed(name);
        const { data } = await call<GetFamilyResponse>('saveChild', {
            changes: { basics: changes.basics },
        });
        const child = data!.children.find((c) => c.firstName === name)!;
        await call('saveChild', { childId: child.id, changes });
        ids.push(child.id);
    }
    await call('signPermissions', {
        name: 'Robin Alder',
        childIds: ids,
        permissions: [
            { id: 'medical', version: 1 },
            { id: 'liability', version: 1 },
        ],
    });
    return ids;
}
