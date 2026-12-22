import { Functions } from '@sol/firebase/functions';
import { createDiscount } from '@sol/firebase/enrollment-functions/create-discount';
import { deleteDiscount } from '@sol/firebase/enrollment-functions/delete-discount';
import { getDiscount } from '@sol/firebase/enrollment-functions/get-discount';
import { getDiscounts } from '@sol/firebase/enrollment-functions/get-discounts';
import { updateDiscount } from '@sol/firebase/enrollment-functions/update-discount';

/** Everything the staff discount pages call. */
export const discounts = Functions.router({
    getDiscounts,
    getDiscount,
    createDiscount,
    updateDiscount,
    deleteDiscount,
});
