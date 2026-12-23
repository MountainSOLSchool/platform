import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { of } from 'rxjs';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    ClassGroupFormDialogComponent,
    ClassGroupFormDialogData,
} from './class-group-form-dialog.component';

const classes = [
    { id: 'c1', name: 'Morning', cost: 300 },
    { id: 'c2', name: 'Afternoon', cost: 250 },
    { id: 'c3', name: 'Evening', cost: 200 },
];

describe('ClassGroupFormDialogComponent', () => {
    let fixture: ComponentFixture<ClassGroupFormDialogComponent>;
    let component: ClassGroupFormDialogComponent;
    let createClassGroup: jest.Mock;
    let updateClassGroup: jest.Mock;
    let dialogClose: jest.Mock;

    async function build(data: ClassGroupFormDialogData): Promise<void> {
        createClassGroup = jest.fn(() => of({}));
        updateClassGroup = jest.fn(() => of({}));
        dialogClose = jest.fn();
        TestBed.configureTestingModule({
            imports: [ClassGroupFormDialogComponent, NoopAnimationsModule],
            providers: [
                { provide: DIALOG_DATA, useValue: data },
                { provide: DialogRef, useValue: { close: dialogClose } },
                {
                    provide: MountainSolApiService,
                    useValue: { createClassGroup, updateClassGroup },
                },
            ],
        });
        fixture = TestBed.createComponent(ClassGroupFormDialogComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
    }

    function submitButton(): HTMLButtonElement {
        const buttons: HTMLButtonElement[] = Array.from(
            fixture.nativeElement.querySelectorAll('.dialog-actions button')
        );
        return buttons[buttons.length - 1];
    }

    function checkClass(index: number): void {
        const inputs: HTMLInputElement[] = Array.from(
            fixture.nativeElement.querySelectorAll(
                'mat-checkbox input[type="checkbox"]'
            )
        );
        inputs[index].click();
        fixture.detectChanges();
    }

    async function typeInto(index: number, value: string): Promise<void> {
        const input: HTMLInputElement =
            fixture.nativeElement.querySelectorAll('input[matInput]')[index];
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        await fixture.whenStable();
    }

    afterEach(() => {
        TestBed.resetTestingModule();
    });

    describe('creating a group', () => {
        beforeEach(() => build({ semesterId: 's1', classes }));

        it('enables save once name, cost and two classes are entered', async () => {
            expect(component.canSave()).toBe(false);
            expect(submitButton().disabled).toBe(true);

            await typeInto(0, 'Full Day');
            await typeInto(1, '500');
            checkClass(0);
            expect(component.canSave()).toBe(false);

            checkClass(1);
            expect(component.canSave()).toBe(true);
            expect(submitButton().disabled).toBe(false);
            expect(fixture.nativeElement.textContent).toContain(
                '$50 savings vs. individual prices ($550)'
            );
        });

        it('waits for a price, though it can be 0', async () => {
            await typeInto(0, 'Full Day');
            checkClass(0);
            checkClass(1);
            expect(submitButton().disabled).toBe(true);

            await typeInto(1, '0');
            expect(submitButton().disabled).toBe(false);
        });

        it('disables save again when a class is unchecked', async () => {
            await typeInto(0, 'Full Day');
            await typeInto(1, '500');
            checkClass(0);
            checkClass(1);
            expect(component.canSave()).toBe(true);

            checkClass(1);
            expect(component.canSave()).toBe(false);
        });

        it('submits the selected class ids', async () => {
            await typeInto(0, '  Full Day  ');
            await typeInto(1, '500');
            checkClass(0);
            checkClass(2);

            submitButton().click();

            expect(createClassGroup).toHaveBeenCalledWith({
                semesterId: 's1',
                name: 'Full Day',
                cost: 500,
                classIds: ['c1', 'c3'],
            });
            expect(dialogClose).toHaveBeenCalledWith('saved');
        });
    });

    describe('editing a group', () => {
        beforeEach(() =>
            build({
                semesterId: 's1',
                classes,
                existingGroup: {
                    id: 'g1',
                    name: 'Full Day',
                    cost: 500,
                    classIds: ['c1', 'c2'],
                },
            })
        );

        it('pre-selects the existing classes and can save immediately', () => {
            expect(component.selectedClasses().map((c) => c.id)).toEqual([
                'c1',
                'c2',
            ]);
            expect(component.canSave()).toBe(true);
            expect(submitButton().disabled).toBe(false);
        });

        it('updates with the changed selection', () => {
            checkClass(2);
            submitButton().click();

            expect(updateClassGroup).toHaveBeenCalledWith({
                semesterId: 's1',
                groupId: 'g1',
                name: 'Full Day',
                cost: 500,
                classIds: ['c1', 'c2', 'c3'],
            });
        });
    });
});
