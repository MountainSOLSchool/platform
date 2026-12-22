import { convertToParamMap } from '@angular/router';
import { comingBackTo, nextPage } from './next-page';

describe('nextPage', () => {
    it('goes back to where they were headed', () => {
        const params = convertToParamMap(comingBackTo('/admin/report?a=1'));
        expect(nextPage(params)).toBe('/admin/report?a=1');
    });

    it.each([
        undefined,
        '',
        'admin',
        '//elsewhere.test',
        '/\\elsewhere.test',
        'https://elsewhere.test',
        'javascript:alert(1)',
        // Would come straight back here.
        '/user/login',
    ])('goes to the start instead of %s', (next) => {
        expect(nextPage(convertToParamMap(next ? { next } : {}))).toBe('/');
    });
});
