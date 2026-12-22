import { convertToParamMap } from '@angular/router';
import { afterSignIn, keepAdding } from './after-sign-in';

describe('afterSignIn', () => {
    it.each([
        [{}, ['/enroll/who']],
        [{ add: '' }, ['/enroll/add']],
        [{ add: 'abc123' }, ['/enroll/add', 'abc123']],
        [{ add: '../../admin' }, ['/enroll/add']],
        [{ add: 'https://elsewhere.test' }, ['/enroll/add']],
    ])('%j goes to %j', (params, path) => {
        expect(afterSignIn(convertToParamMap(params))).toEqual(path);
    });

    it('carries over nothing else', () => {
        expect(
            keepAdding(convertToParamMap({ add: 'abc', oobCode: 'secret' }))
        ).toEqual({ add: 'abc' });
        expect(keepAdding(convertToParamMap({ oobCode: 'x' }))).toEqual({});
    });
});
