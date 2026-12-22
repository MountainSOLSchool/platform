import { computed, inject, Injectable } from '@angular/core';
import { FamilyStore } from './details/family.store';
import { EnrollStore } from './enroll.store';
import { findUnassigned, toCheckoutChildren } from './pay/order';
import type { Explanation } from './pay/refusals';

/** What's left to do before paying. Provided on the enroll route. */
@Injectable()
export class EnrollSteps {
    private readonly family = inject(FamilyStore);
    private readonly enroll = inject(EnrollStore);

    readonly order = computed(() =>
        toCheckoutChildren(
            this.enroll.picks(),
            this.family.going(),
            this.family.taking()
        )
    );

    /**
     * Signed during this enrollment, or earlier for the same semesters. The
     * server decides again when they pay.
     */
    readonly isSigned = computed(
        () =>
            !!this.family.signature() ||
            (this.order().length > 0 &&
                this.order().every(({ childId, classes }) => {
                    const child = this.family
                        .going()
                        .find(({ id }) => id === childId);
                    return (
                        classes.length > 0 &&
                        classes.every(({ semesterId }) =>
                            child?.signedSemesterIds.includes(semesterId)
                        )
                    );
                }))
    );

    /** The first thing that has to happen on an earlier step, if any. */
    readonly before = computed<Explanation | undefined>(() => {
        const classes = this.enroll.pickedClasses();
        const going = this.family.going();
        if (this.enroll.pickCount() === 0) {
            return {
                title: 'Pick a class first',
                text: "There's nothing to pay for yet.",
                link: { path: '/enroll/classes', label: 'Pick classes' },
            };
        }
        // Nothing can be said about classes we don't have yet.
        if (!this.enroll.catalog.hasValue()) return undefined;
        const [unassigned] = findUnassigned(
            classes,
            going,
            this.family.taking()
        );
        if (going.length === 0 || unassigned) {
            return {
                title: "Choose who's going",
                text: unassigned ? `${unassigned}.` : 'Nobody is chosen yet.',
                link: { path: '/enroll/who', label: "Choose who's going" },
            };
        }
        for (const [
            index,
            { firstName, enrolledClassIds },
        ] of going.entries()) {
            const again = classes.find(
                ({ id }) =>
                    enrolledClassIds.includes(id) &&
                    this.order()[index].classes.some((c) => c.id === id)
            );
            if (again) {
                return {
                    title: `${firstName} is already in ${again.title}`,
                    text: 'Take it off to go on.',
                    link: { path: '/enroll/classes', label: 'Change classes' },
                };
            }
        }
        if (this.family.nextEntry()) {
            return {
                title: 'Finish your details first',
                text: 'We need them before anyone can come to class.',
                link: { path: '/enroll/details', label: 'Go to your details' },
            };
        }
        return this.isSigned()
            ? undefined
            : {
                  title: 'Sign the permissions first',
                  text: 'It takes a minute, and covers everyone going.',
                  link: {
                      path: '/enroll/permissions',
                      label: 'Go to permissions',
                  },
              };
    });
}
