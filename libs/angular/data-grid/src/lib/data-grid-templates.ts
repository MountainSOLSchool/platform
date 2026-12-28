import { Directive, inject, input, TemplateRef } from '@angular/core';

/** How to show one column's cells, when plain text isn't enough. */
@Directive({ selector: 'ng-template[solGridCell]' })
export class GridCellDirective {
    readonly key = input.required<string>({ alias: 'solGridCell' });
    readonly template = inject(TemplateRef);
}

/** Buttons at the end of each row. They're never copied or exported. */
@Directive({ selector: 'ng-template[solGridActions]' })
export class GridActionsDirective {
    readonly template = inject(TemplateRef);
}

/** One row as a card. With this, phones show cards instead of the table. */
@Directive({ selector: 'ng-template[solGridCard]' })
export class GridCardDirective {
    readonly template = inject(TemplateRef);
}
