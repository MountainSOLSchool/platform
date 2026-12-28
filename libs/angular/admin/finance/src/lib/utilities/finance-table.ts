import {
    formatDate,
    formatMoney,
    type GridColumn,
} from '@sol/angular/data-grid';
import {
    NOT_IN_BRAINTREE,
    netAmount,
    type FinanceTransaction,
} from '@sol/ts/firebase/api-types';

export const FINANCE_COLUMNS: GridColumn<FinanceTransaction>[] = [
    { key: 'date', header: 'Date', value: (t) => formatDate(t.date) },
    {
        key: 'amount',
        header: 'Amount',
        money: true,
        value: (t) => formatMoney(t.amount),
    },
    {
        key: 'refunded',
        header: 'Refunded',
        money: true,
        value: (t) => formatMoney(t.refundedAmount || undefined),
    },
    {
        key: 'net',
        header: 'Net',
        money: true,
        value: (t) => formatMoney(netAmount(t)),
    },
    { key: 'category', header: 'Category', value: (t) => t.categoryName },
    { key: 'payer', header: 'Payer', value: (t) => t.payerName },
    { key: 'email', header: 'Email', value: (t) => t.payerEmail },
    { key: 'details', header: 'Details', value: (t) => t.details },
    {
        key: 'method',
        header: 'Method',
        value: (t) => t.method.replace('_', ' '),
    },
    { key: 'source', header: 'Source', value: (t) => t.sourceLabel },
    {
        key: 'status',
        header: 'Status',
        value: (t) =>
            t.braintreeStatus === NOT_IN_BRAINTREE
                ? 'Not in Braintree'
                : (t.braintreeStatus ?? t.status),
    },
    {
        key: 'invoice',
        header: 'Invoice #',
        value: (t) => t.invoiceNumber ?? '',
    },
    {
        key: 'transactionId',
        header: 'Braintree ID',
        value: (t) => t.transactionId,
    },
];
