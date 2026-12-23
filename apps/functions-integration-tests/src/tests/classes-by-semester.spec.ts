import { callFunction, clearFirestoreEmulator } from '../utils';

const ask = (data: unknown) =>
    callFunction({ functionName: 'classesBySemester', data });

describe('classesBySemester request checks', () => {
    beforeEach(clearFirestoreEmulator);

    it.each([
        ['an empty semester id', ['']],
        ['an empty id among real ones', ['winter', '']],
        ['an id with a slash', ['winter/classes']],
        ['an id that is not text', [7]],
        ['no list', {}],
        ['a single id outside a list', 'winter'],
    ])('refuses %s as a bad request', async (_, data) => {
        const { status, error } = await ask(data);
        expect(status).toBe(400);
        expect(error).toBe('A list of semester ids is required');
    });

    it('still answers for semesters it does not know', async () => {
        const { status, data } = await ask(['nowhere']);
        expect(status).toBe(200);
        expect(data).toEqual({ nowhere: { classes: [], groups: [] } });
    });

    it('still answers an empty list', async () => {
        const { status, data } = await ask([]);
        expect(status).toBe(200);
        expect(data).toEqual({});
    });
});
