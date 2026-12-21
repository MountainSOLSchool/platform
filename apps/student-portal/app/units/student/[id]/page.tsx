import React from 'react';
import type { Metadata } from 'next';
import { StudentUnitsPage } from '../../../../components/units/student/StudentUnitsPage';

// Anyone with the link can open this page, so keep the link itself private.
export const metadata: Metadata = {
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

type PageProps = { params: Promise<{ id: string }> };

export default async function Page({ params }: PageProps) {
    const { id } = await params;

    return <StudentUnitsPage studentId={id} />;
}
