import { customType } from 'drizzle-orm/pg-core';

import { safeCents, AmountRangeError } from '../../paper/amount';

// Safe JSON-number contract, with exact driver decoding for every cents reader.
// Internal to the schema modules; deliberately not re-exported by @core/db/schema.
export const cents = customType<{ data: number; driverData: string }>({
  dataType: () => 'bigint',
  fromDriver: value => safeCents(BigInt(value)),
  toDriver: value => {
    if (!Number.isSafeInteger(value)) throw new AmountRangeError('Unsafe cents value.');
    return BigInt(value).toString();
  },
});
