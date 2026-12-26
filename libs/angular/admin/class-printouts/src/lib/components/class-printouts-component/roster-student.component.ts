import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { callLink } from '@sol/student/domain';
import type {
    RosterStudent,
    RosterStudentContact,
} from '@sol/ts/firebase/api-types';

/** What staff need about one child during class, most urgent first. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-roster-student',
    template: `
        @let s = student();
        <h3>
            {{ s.lastName }}, {{ s.firstName }}
            @if (s.age !== null) {
                <span class="muted">age {{ s.age }}</span>
            }
        </h3>
        @if (s.hasLifeThreateningAllergies) {
            <p class="danger">
                Life-threatening allergy{{
                    s.allergies ? ': ' + s.allergies : ''
                }}
            </p>
        }
        @if (s.additionalOptions.length > 0) {
            <p class="extras">
                @for (option of s.additionalOptions; track option) {
                    <span>{{ option }}</span>
                }
            </p>
        }
        <dl>
            @if (s.allergies && !s.hasLifeThreateningAllergies) {
                <div>
                    <dt>Allergies</dt>
                    <dd>{{ s.allergies }}</dd>
                </div>
            }
            <div>
                <dt>Medications</dt>
                <dd>{{ s.medications.join(', ') || 'None' }}</dd>
            </div>
            <div>
                <dt>Code word</dt>
                <dd class="code">{{ s.codeWord || 'Not set' }}</dd>
            </div>
            @for (group of contacts(); track group.label) {
                <div>
                    <dt>{{ group.label }}</dt>
                    @for (person of group.people; track $index) {
                        <dd>
                            {{ person.name }}
                            @if (person.relationship) {
                                <span class="muted"
                                    >({{ person.relationship }})</span
                                >
                            }
                            @if (callLink(person.phone); as link) {
                                <a
                                    [href]="link"
                                    [attr.aria-label]="
                                        'Call ' +
                                        person.name +
                                        ', ' +
                                        person.phone
                                    "
                                    >{{ person.phone }}</a
                                >
                            } @else if (person.phone) {
                                <span>{{ person.phone }}</span>
                            }
                            @if (person.email) {
                                <a [href]="'mailto:' + person.email">{{
                                    person.email
                                }}</a>
                            }
                        </dd>
                    } @empty {
                        <dd>{{ group.nobody }}</dd>
                    }
                </div>
            }
        </dl>
    `,
    styles: `
        :host {
            display: block;
            padding: 14px;
            border: 1px solid #d5dfd0;
            border-radius: 14px;
            background: #fff;
            font-size: 16px;
            line-height: 1.5;
        }
        h3,
        p,
        dl,
        dd {
            margin: 0;
        }
        h3 {
            font: 700 18px/1.3 var(--sol-font-body);
        }
        .muted {
            color: #4b5a45;
            font-weight: 400;
        }
        .danger {
            margin-top: 8px;
            padding: 8px 12px;
            border-radius: 8px;
            background: #fee2e2;
            color: #991b1b;
            font-weight: 700;
            overflow-wrap: anywhere;
        }
        .extras {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 8px;
        }
        .extras span {
            padding: 2px 10px;
            border-radius: 12px;
            background: var(--sol-primary);
            color: #fff;
            font-size: 14px;
        }
        dl {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: 10px 20px;
            margin-top: 10px;
        }
        dt {
            color: #4b5a45;
            font-size: 14px;
        }
        dd {
            overflow-wrap: anywhere;
        }
        .code {
            font-weight: 700;
        }
        a {
            display: flex;
            align-items: center;
            min-height: 44px;
            color: var(--sol-primary);
            font-weight: 700;
        }
    `,
})
export class RosterStudentComponent {
    readonly student = input.required<RosterStudent>();

    protected contacts(): Array<{
        label: string;
        people: Array<RosterStudentContact>;
        nobody: string;
    }> {
        const { guardians, emergencyContacts, authorizedPickUp } =
            this.student();
        return [
            {
                label: 'Parents and guardians',
                people: guardians,
                nobody: 'None listed',
            },
            {
                label: 'Emergency contacts',
                people: emergencyContacts,
                nobody: 'None listed',
            },
            {
                label: 'Others who may pick up',
                people: authorizedPickUp,
                nobody: 'Nobody else listed',
            },
        ];
    }

    protected readonly callLink = callLink;
}
