import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BreakpointObserver } from '@angular/cdk/layout';
import { BehaviorSubject } from 'rxjs';
import { SolToastService } from '@sol/angular/toast';
import { DataGridComponent } from './data-grid.component';
import {
    GridActionsDirective,
    GridCardDirective,
    GridCellDirective,
} from './data-grid-templates';
import { formatMoney, GridColumn } from './grid-data';

interface Row {
    name: string;
    cost: number;
}

@Component({
    imports: [
        DataGridComponent,
        GridActionsDirective,
        GridCardDirective,
        GridCellDirective,
    ],
    template: `<sol-data-grid
        label="People"
        fileName="people"
        emptyText="Nobody."
        isSortable
        [rowsAtATime]="atATime()"
        [rows]="rows()"
        [columns]="columns"
    >
        <ng-template solGridCell="name" let-r>~{{ r.name }}~</ng-template>
        <ng-template solGridActions let-r
            ><button class="act">Act on {{ r.name }}</button></ng-template
        >
        <ng-template solGridCard let-r>Card for {{ r.name }}</ng-template>
    </sol-data-grid>`,
})
class HostComponent {
    readonly atATime = signal(Infinity);
    readonly rows = signal<Array<Row>>([
        { name: 'Wren', cost: 9 },
        { name: 'Ada', cost: 100 },
        { name: 'Fern', cost: 20 },
    ]);
    readonly columns: Array<GridColumn<Row>> = [
        { key: 'name', header: 'Name', value: (r) => r.name },
        {
            key: 'cost',
            header: 'Cost',
            money: true,
            value: (r) => formatMoney(r.cost),
        },
    ];
}

describe('DataGridComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let el: HTMLElement;
    let writeText: jest.Mock;
    const width = new BehaviorSubject({ matches: false });

    beforeEach(() => {
        width.next({ matches: false });
        writeText = jest.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { clipboard: { writeText } });
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [
                { provide: SolToastService, useValue: { add: jest.fn() } },
                {
                    provide: BreakpointObserver,
                    useValue: { observe: () => width },
                },
            ],
        });
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        el = fixture.nativeElement;
    });

    const cell = (row: number, col: number) =>
        el.querySelectorAll('tbody tr')[row].querySelectorAll('td')[col];
    const button = (text: string) => {
        const found = [...el.querySelectorAll('button')].find((b) =>
            b.textContent?.includes(text)
        );
        if (!found) throw new Error(`No button: ${text}`);
        return found;
    };
    const click = (text: string) => {
        button(text).click();
        fixture.detectChanges();
    };
    const mouse = (type: string, on: Element, init: MouseEventInit = {}) => {
        on.dispatchEvent(new MouseEvent(type, { bubbles: true, ...init }));
        fixture.detectChanges();
    };
    const key = (init: KeyboardEventInit) => {
        el.querySelector('.grid')?.dispatchEvent(
            new KeyboardEvent('keydown', init)
        );
        fixture.detectChanges();
    };

    it('copies the cells dragged across, without the page markup', () => {
        mouse('mousedown', cell(0, 0));
        mouse('mouseenter', cell(1, 1));
        mouse('mouseup', cell(1, 1));
        mouse('mouseenter', cell(2, 1));
        expect(el.querySelectorAll('.sel')).toHaveLength(4);
        expect(cell(0, 0).textContent).toContain('~Wren~');
        click('Copy selection (4)');
        expect(writeText).toHaveBeenCalledWith('Wren\t9.00\nAda\t100.00');
    });

    it('takes focus when clicked, so Ctrl/⌘+C reaches it', () => {
        document.body.append(el);
        mouse('mousedown', cell(0, 0));
        expect(document.activeElement).toBe(el.querySelector('.grid'));
    });

    it('moves and extends with the arrow keys, and selects all', () => {
        mouse('mousedown', cell(0, 0));
        key({ key: 'ArrowDown' });
        key({ key: 'ArrowRight', shiftKey: true });
        click('Copy selection (2)');
        expect(writeText).toHaveBeenLastCalledWith('Ada\t100.00');
        key({ key: 'a', ctrlKey: true });
        expect(el.querySelectorAll('.sel')).toHaveLength(6);
        key({ key: 'Escape' });
        expect(el.querySelectorAll('.sel')).toHaveLength(0);
    });

    it('sorts from the heading, and copies in that order', () => {
        click('Cost');
        click('Copy all 3 rows');
        expect(writeText).toHaveBeenLastCalledWith(
            'Name\tCost\nWren\t9.00\nFern\t20.00\nAda\t100.00'
        );
        expect(
            el.querySelector('th[aria-sort=ascending]')?.textContent
        ).toContain('Cost');
    });

    it('draws some rows of a long list, but copies and sorts them all', () => {
        fixture.componentInstance.atATime.set(2);
        fixture.detectChanges();
        const drawn = () => el.querySelectorAll('tbody tr').length;
        expect(drawn()).toBe(2);
        click('Name');
        expect(cell(0, 0).textContent).toContain('Ada');
        expect(cell(1, 0).textContent).toContain('Fern');
        click('Copy all 3 rows');
        expect(writeText).toHaveBeenLastCalledWith(
            'Name\tCost\nAda\t100.00\nFern\t20.00\nWren\t9.00'
        );
        key({ key: 'a', ctrlKey: true });
        click('Copy selection (6)');
        click('Show 1 more');
        expect(drawn()).toBe(3);
        expect(el.textContent).not.toContain('Showing');
    });

    it('drops the selection when the rows change', () => {
        mouse('mousedown', cell(0, 0));
        fixture.componentInstance.rows.set([]);
        fixture.detectChanges();
        expect(el.textContent).toContain('Nobody.');
        expect(button('Copy selection').disabled).toBe(true);
        key({ key: 'a', ctrlKey: true });
        expect(button('Copy selection').disabled).toBe(true);
    });

    it('shows cards instead on a phone, and can still copy everything', () => {
        width.next({ matches: true });
        fixture.detectChanges();
        expect(el.querySelector('table')).toBeNull();
        expect(el.querySelectorAll('li')).toHaveLength(3);
        expect(el.textContent).toContain('Card for Wren');
        click('Copy all 3 rows');
        expect(writeText).toHaveBeenCalled();
    });
});
