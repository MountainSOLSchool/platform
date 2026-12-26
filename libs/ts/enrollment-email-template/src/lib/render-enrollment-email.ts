import {
    describeDates,
    describeWhen,
    type SemesterClass,
} from '@sol/classes/domain';
import { marked } from 'marked';

type ClassMeeting = Pick<
    SemesterClass,
    'weekday' | 'dailyTimes' | 'startMs' | 'endMs' | 'location'
>;

/** Older classes can lack any of when and where they meet. */
export interface EmailEnrollmentClass extends Partial<ClassMeeting> {
    title: string;
    semesterId: string;
    baseCost: number;
    isExistingClass: boolean;
    options: Array<{ description: string; cost: number }>;
}

export interface EmailSemester {
    id: string;
    name: string;
    enrollmentEmailContent?: string;
}

export interface EmailDiscount {
    description: string;
    amount: number;
}

export interface EmailAttachment {
    name: string;
    url: string;
}

export interface RenderEnrollmentEmailInput {
    studentName: string;
    transactionId?: string;
    finalCost: number;
    discounts: Array<EmailDiscount>;
    classes: Array<EmailEnrollmentClass>;
    /**
     * Distinct semesters referenced by this enrollment, in the order they
     * should appear in the per-semester "what to bring" sections.
     */
    semesters: Array<EmailSemester>;
    /**
     * Difference between final cost and (sum of class costs - sum of discounts).
     * Renders as an "Other Adjustments" row when non-zero.
     */
    costAdjustment: number;
    isAddendum: boolean;
    /** Where to add another class for this student, when that's possible. */
    addClassUrl?: string;
    attachments?: Array<EmailAttachment>;
    /** They're sending a check, so nothing has been paid. */
    check?: EmailCheck;
}

export interface EmailCheck {
    /** For every child enrolled together. */
    total: number;
    payTo: string;
    mailTo: string;
    /** `yyyy-mm-dd` */
    dueOn: string;
    isShared: boolean;
}

export interface EnrollmentEmailContent {
    html: string;
    text: string;
}

const STYLES = `
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { padding: 8px; text-align: left; border-bottom: 1px solid #ddd; }
    th { background-color: #f5f5f5; }
    .indent { padding-left: 20px; color: #666; }
    .total-row td { font-weight: bold; border-top: 2px solid #333; }
    .discount-row { color: #2d862d; }
    .existing-class { color: #666; font-style: italic; }
    .attachments { margin: 16px 0; }
    .attachments li { margin: 4px 0; }
`;

/** On each cell, because some email apps drop the styles above. */
const CELL = 'padding: 8px; text-align: left; border-bottom: 1px solid #ddd;';

function renderSemesterContentHtml(
    semester: EmailSemester,
    showSemesterHeader: boolean
): string {
    if (!semester.enrollmentEmailContent?.trim()) {
        return '';
    }
    const heading = showSemesterHeader
        ? `<h3 style="margin-bottom: 4px;">${escapeHtml(semester.name)}</h3>`
        : '';
    const rendered = marked.parse(semester.enrollmentEmailContent, {
        async: false,
    }) as string;
    return `${heading}<div>${rendered}</div>`;
}

function renderSemesterContentText(
    semester: EmailSemester,
    showSemesterHeader: boolean
): string {
    if (!semester.enrollmentEmailContent?.trim()) {
        return '';
    }
    const heading = showSemesterHeader ? `${semester.name}\n` : '';
    return `${heading}${semester.enrollmentEmailContent.trim()}\n`;
}

function renderAttachmentsHtml(attachments: Array<EmailAttachment>): string {
    if (!attachments.length) return '';
    const items = attachments
        .map(
            (a) =>
                `<li><a href="${a.url}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a></li>`
        )
        .join('');
    return `
        <div class="content-section">
            <h3 style="margin-bottom: 4px;">Attached documents</h3>
            <p>The following documents are attached to this email and also available at these links:</p>
            <ul class="attachments">${items}</ul>
        </div>`;
}

function renderAttachmentsText(attachments: Array<EmailAttachment>): string {
    if (!attachments.length) return '';
    const items = attachments.map((a) => `• ${a.name}: ${a.url}`).join('\n');
    return `\nAttached documents (also linked below for reference):\n${items}\n`;
}

/** Also used by the reminder, so both say the same. */
export function describeCheck({
    total,
    payTo,
    mailTo,
    dueOn,
    isShared,
}: EmailCheck): Array<string> {
    const due = new Date(`${dueOn}T12:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    });
    return [
        `Check due by ${due}: $${total.toFixed(2)}`,
        ...(isShared
            ? ['One check covers everyone you enrolled together.']
            : []),
        `Make it out to: ${payTo}`,
        `Mail it to:\n${mailTo}`,
    ];
}

/** Some older classes were typed straight into the database. */
const asText = (value: unknown) =>
    typeof value === 'string' ? value.trim() : '';

function describeMeeting(aClass: EmailEnrollmentClass): Array<string> {
    const { startMs = 0, endMs = 0 } = aClass;
    return [
        describeWhen({
            weekday: asText(aClass.weekday),
            dailyTimes: asText(aClass.dailyTimes),
        }),
        describeDates({ startMs, endMs }),
        asText(aClass.location),
    ].filter(Boolean);
}

const escapeHtml = (text: string | undefined) =>
    String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');

export function renderEnrollmentEmail(
    input: RenderEnrollmentEmailInput
): EnrollmentEmailContent {
    const {
        studentName,
        transactionId,
        finalCost,
        discounts,
        classes,
        semesters,
        costAdjustment,
        isAddendum,
        addClassUrl,
        attachments = [],
        check,
    } = input;

    const semesterNamesById = semesters.reduce(
        (acc, s) => ({ ...acc, [s.id]: s.name }),
        {} as Record<string, string>
    );

    const classesContent = classes.map((c) => ({
        title: c.title,
        semester: semesterNamesById[c.semesterId] ?? '--',
        baseCost: c.baseCost,
        isExistingClass: c.isExistingClass,
        options: c.options,
    }));

    const meetings = classes.map((c) => ({
        title: c.title,
        note: isAddendum
            ? ` (${c.isExistingClass ? 'already enrolled' : 'new'})`
            : '',
        lines: describeMeeting(c),
    }));
    const hasMeetings = meetings.some(({ lines }) => lines.length > 0);

    const introText = isAddendum
        ? `<p>This is a confirmation of changes to ${escapeHtml(studentName)}'s enrollment.</p>`
        : `<p>Hey there! Thanks for signing up ${escapeHtml(studentName)} for classes!</p>`;

    const semestersWithContent = semesters.filter((s) =>
        s.enrollmentEmailContent?.trim()
    );
    const showSemesterHeaders = semestersWithContent.length > 1;
    const semesterSectionsHtml = isAddendum
        ? ''
        : semestersWithContent
              .map((s) => renderSemesterContentHtml(s, showSemesterHeaders))
              .join('');
    const backpackSection = isAddendum
        ? ''
        : `${semesterSectionsHtml}
                <p>Got questions? Just reply to this email or reach out to your instructor directly!</p>`;

    const attachmentsHtml = renderAttachmentsHtml(attachments);

    const receiptIntro = check
        ? `Here's what ${studentName}'s classes cost. Nothing has been paid yet:`
        : `Here's your ${isAddendum ? 'Additional charges' : 'receipt'}:`;
    const totalLabel = check
        ? `Due for ${studentName}`
        : isAddendum
          ? 'Amount Due'
          : 'Total';
    const [checkDue, ...checkDetails] = check ? describeCheck(check) : [];

    const html = `
        <!DOCTYPE html>
        <html>
            <head>
                <meta charset="utf-8">
                <style>${STYLES}</style>
            </head>
            <body>
                ${introText}
                ${
                    checkDue
                        ? `
                <div style="margin: 20px 0; padding: 14px; border: 2px solid #006633; border-radius: 10px;">
                    <p style="margin: 0;"><b>${checkDue}</b></p>
                    ${checkDetails.map((line) => `<p style="margin: 8px 0 0;">${escapeHtml(line)}</p>`).join('')}
                </div>`
                        : ''
                }

                ${
                    hasMeetings
                        ? `
                <h3 style="margin: 20px 0 0;">When and where</h3>
                ${meetings
                    .map(
                        ({ title, note, lines }) =>
                            `<p style="margin: 8px 0 16px;">${[`<b>${escapeHtml(title)}</b>${note}`, ...lines.map(escapeHtml)].join('<br>')}</p>`
                    )
                    .join('')}`
                        : ''
                }

                <p>You can check out all your enrollments anytime by logging in here:
                    <a href="https://enrollment.mountainsol.org/account/enrollments" style="word-break: break-word;">https://enrollment.mountainsol.org/account/enrollments</a>
                </p>

                ${backpackSection}

                ${attachmentsHtml}

                ${
                    addClassUrl
                        ? `
                <p><b>Want to add another class for ${escapeHtml(studentName)}?</b><br>
                    Everything is on file. Just pick and pay.</p>
                <p><a href="${addClassUrl}" style="display: inline-block; padding: 14px 24px; border-radius: 10px; background-color: #006633; color: #ffffff; font-weight: bold; text-decoration: none;">Add a class</a></p>`
                        : ''
                }

                <p>${escapeHtml(receiptIntro)}</p>

                <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                <thead>
                <tr>
                    <th style="${CELL}">Class</th>
                    <th style="${CELL}">Semester</th>
                    <th style="${CELL}">Details</th>
                    <th style="${CELL}">Cost</th>
                </tr>
                </thead>
                <tbody>
                    ${classesContent
                        .map(
                            (c) => `
                    ${
                        c.isExistingClass
                            ? `<tr class="existing-class">
                        <td style="${CELL}">${escapeHtml(c.title)}</td>
                        <td style="${CELL}">${escapeHtml(c.semester)}</td>
                        <td style="${CELL}">Already enrolled</td>
                        <td style="${CELL}">--</td>
                    </tr>`
                            : `<tr>
                        <td style="${CELL}">${escapeHtml(c.title)}</td>
                        <td style="${CELL}">${escapeHtml(c.semester)}</td>
                        <td style="${CELL}">Base registration</td>
                        <td style="${CELL}">$${c.baseCost.toFixed(2)}</td>
                    </tr>`
                    }
                    ${c.options
                        .map(
                            (opt) => `
                    <tr>
                        <td style="${CELL}"></td>
                        <td style="${CELL}"></td>
                        <td class="indent" style="${CELL}">+ ${escapeHtml(opt.description)}</td>
                        <td style="${CELL}">+$${opt.cost.toFixed(2)}</td>
                    </tr>`
                        )
                        .join('')}`
                        )
                        .join('')}
                ${discounts
                    .map(
                        (d) => `
                    <tr class="discount-row">
                        <td colspan="3" style="${CELL}">${escapeHtml(d.description)}</td>
                        <td style="${CELL}">-$${d.amount.toFixed(2)}</td>
                    </tr>`
                    )
                    .join('')}
                ${
                    costAdjustment !== 0
                        ? `
                    <tr class="discount-row">
                        <td colspan="3" style="${CELL}">Other Adjustments</td>
                        <td style="${CELL}">${costAdjustment > 0 ? '+' : '-'}$${Math.abs(costAdjustment).toFixed(2)}</td>
                    </tr>`
                        : ''
                }
                <tr class="total-row">
                    <td colspan="3" style="${CELL}">${escapeHtml(totalLabel)}</td>
                    <td style="${CELL}">$${finalCost.toFixed(2)}</td>
                </tr>
                </tbody>
                </table>

                ${check ? '' : `<p>Transaction ID: ${transactionId || 'N/A'}</p>`}
            </body>
        </html>`;

    const introTextPlain = isAddendum
        ? `This is a confirmation of changes to ${studentName}'s enrollment.`
        : `Hey there! Thanks for signing up ${studentName} for classes!`;

    const semesterSectionsPlain = isAddendum
        ? ''
        : semestersWithContent
              .map((s) => renderSemesterContentText(s, showSemesterHeaders))
              .join('\n');
    const backpackSectionPlain = isAddendum
        ? ''
        : `
${semesterSectionsPlain}
Got questions? Just reply to this email or reach out to your instructor directly!
`;

    const attachmentsTextSection = renderAttachmentsText(attachments);

    const text = `${introTextPlain}
${checkDue ? `\n${[checkDue, ...checkDetails].join('\n')}\n` : ''}${
        hasMeetings
            ? `\nWhen and where\n${meetings
                  .map(
                      ({ title, note, lines }) =>
                          `\n${[`${title}${note}`, ...lines].join('\n')}\n`
                  )
                  .join('')}`
            : ''
    }
You can check out all your enrollments anytime by logging in here:
https://enrollment.mountainsol.org/account/enrollments
${backpackSectionPlain}${attachmentsTextSection}${
        addClassUrl
            ? `\nWant to add another class for ${studentName}? Everything is on file. Just pick and pay:\n${addClassUrl}\n`
            : ''
    }
${receiptIntro}

${classesContent
    .map(
        (c) => `
${c.title}
Semester: ${c.semester}
${c.isExistingClass ? 'Already enrolled' : `Base registration: $${c.baseCost.toFixed(2)}`}${c.options
            .map((opt) => `\n+ ${opt.description}: +$${opt.cost.toFixed(2)}`)
            .join('')}
`
    )
    .join('\n')}
${discounts.map((d) => `${d.description}: -$${d.amount.toFixed(2)}`).join('\n')}
${
    costAdjustment !== 0
        ? `Other Adjustments: ${costAdjustment > 0 ? '+' : '-'}$${Math.abs(costAdjustment).toFixed(2)}`
        : ''
}

${totalLabel}: $${finalCost.toFixed(2)}
${
    check
        ? ''
        : `
Transaction ID: ${transactionId || 'N/A'}`
}`;

    return { html, text };
}

/**
 * Render a preview of the enrollment confirmation email using sample data.
 * Used by the admin editor so staff see exactly what parents will see.
 *
 * The single-semester case is what most enrollments hit. The multi-semester
 * "section per semester" rendering is documented in the editor copy and
 * exercised by the real trigger when applicable; the preview keeps things
 * simple by always showing one semester (the one being edited).
 */
export function previewEnrollmentEmail(args: {
    semesterName: string;
    enrollmentEmailContent: string;
    attachments?: Array<EmailAttachment>;
}): EnrollmentEmailContent {
    return renderEnrollmentEmail({
        studentName: 'Sample Student',
        transactionId: 'PREVIEW',
        finalCost: 130,
        discounts: [],
        classes: [
            {
                title: 'Sample Class',
                semesterId: 'preview-semester',
                baseCost: 130,
                isExistingClass: false,
                options: [],
                weekday: 'W',
                dailyTimes: '4pm-5:30pm',
                startMs: Date.parse('2027-01-13T17:00:00Z'),
                endMs: Date.parse('2027-03-03T17:00:00Z'),
                location: 'Sample Park',
            },
        ],
        semesters: [
            {
                id: 'preview-semester',
                name: args.semesterName || 'This Semester',
                enrollmentEmailContent: args.enrollmentEmailContent,
            },
        ],
        costAdjustment: 0,
        isAddendum: false,
        attachments: args.attachments,
    });
}
