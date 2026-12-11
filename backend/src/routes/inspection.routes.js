import { Router } from 'express';
import { z } from 'zod';
import {
  getInspection,
  reviewInspection,
  saveInspectionItems,
  submitInspection,
} from '../controllers/inspection.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { idempotencyGuard } from '../middlewares/idempotency.middleware.js';

const router = Router();
const idemp = idempotencyGuard();

const saveItemsSchema = z.object({
  items: z.array(
    z.object({
      itemId: z.string().min(1),
      condition: z.enum(['GOOD', 'MINOR_WEAR', 'DAMAGED']).optional(),
      tenantNotes: z.string().max(500).optional(),
      media: z
        .array(
          z.object({
            publicId: z.string().min(1),
            rawUrl: z.string().url(),
            watermarkedUrl: z.string().url().optional(),
            sha256Hash: z.string().optional(),
            photoLocation: z
              .object({
                lat: z.number(),
                lng: z.number(),
              })
              .nullable()
              .optional(),
          })
        )
        .optional(),
    })
  ),
});

const reviewSchema = z.object({
  reviews: z
    .array(
      z.object({
        roomName: z.string().min(1),
        isApproved: z.boolean(),
        rejectionReason: z.string().max(300).optional(),
      })
    )
    .min(1),
});

router.use(requireAuth);

router.get('/:id', getInspection);
router.patch('/:id/items', validateBody(saveItemsSchema), saveInspectionItems);
router.post('/:id/submit', idemp, submitInspection);
router.post('/:id/review', idemp, validateBody(reviewSchema), reviewInspection);

export default router;
