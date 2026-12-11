import { Router } from 'express';
import { z } from 'zod';
import {
  addRoomTemplate,
  applyTemplateToBuilding,
  createBuilding,
  createUnit,
  deleteBuilding,
  deleteRoomTemplate,
  deleteUnit,
  getBuildingPortfolio,
  listMyBuildings,
  updateBuilding,
  updateUnit,
} from '../controllers/building.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const createBuildingSchema = z.object({
  buildingName: z.string().min(2).max(140),
  address: z.object({
    street: z.string().min(2),
    city: z.string().min(2),
    state: z.string().min(2),
    pincode: z.string().min(4).max(10),
  }),
  location: z
    .object({
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    })
    .optional(),
});

const updateBuildingSchema = z.object({
  buildingName: z.string().min(2).max(140).optional(),
  address: z
    .object({
      street: z.string().min(2).optional(),
      city: z.string().min(2).optional(),
      state: z.string().min(2).optional(),
      pincode: z.string().min(4).max(10).optional(),
    })
    .optional(),
  location: z
    .object({
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    })
    .optional(),
});

const templateSchema = z.object({
  templateName: z.string().min(2).max(100),
  rooms: z
    .array(
      z.object({
        roomName: z.string().min(1),
        inventory: z.array(
          z.object({
            itemId: z.string().optional(),
            itemName: z.string().min(1),
            quantity: z.number().int().min(1).default(1),
            approxAgeYears: z.number().min(0).default(0),
          })
        ),
      })
    )
    .min(1),
});

const createUnitSchema = z.object({
  unitNumber: z.string().min(1).max(40),
  securityDepositAmount: z.number().min(0),
  preAgreedCleaningCharge: z.number().min(0).max(500).default(0),
  maxOccupants: z.number().int().min(1).max(10).default(1),
});

const updateUnitSchema = z.object({
  unitNumber: z.string().min(1).max(40).optional(),
  securityDepositAmount: z.number().min(0).optional(),
  preAgreedCleaningCharge: z.number().min(0).max(500).optional(),
  maxOccupants: z.number().int().min(1).max(10).optional(),
  rooms: templateSchema.shape.rooms.optional(),
});

const applyTemplateSchema = z.object({
  templateId: z.string().min(1),
  unitIds: z.array(z.string()).optional(),
});

router.use(requireAuth);

router.post('/', validateBody(createBuildingSchema), createBuilding);
router.get('/', listMyBuildings);
router.patch('/:id', validateBody(updateBuildingSchema), updateBuilding);
router.delete('/:id', deleteBuilding);
router.post('/:id/templates', validateBody(templateSchema), addRoomTemplate);
router.delete('/:id/templates/:templateId', deleteRoomTemplate);
router.post('/:id/units', validateBody(createUnitSchema), createUnit);
router.patch('/:id/units/:unitId', validateBody(updateUnitSchema), updateUnit);
router.delete('/:id/units/:unitId', deleteUnit);
router.post('/:id/apply-template', validateBody(applyTemplateSchema), applyTemplateToBuilding);
router.get('/:id/portfolio', getBuildingPortfolio);

export default router;
