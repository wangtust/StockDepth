import { z } from 'zod';

/**
 * Shared validation for the admin mutation services. A positive integer id is
 * the common shape for configId/userId/jobId params across domains.
 */
export const userIdSchema = z.coerce.number().int().positive();