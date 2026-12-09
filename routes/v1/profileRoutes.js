import express from 'express';
import { protect } from '../../middlewares/auth.js';
import {
  createProfile,
  deleteProfile,
  listProfiles,
  runProfileNow,
  updateProfile,
} from '../../controllers/v1/profileController.js';

const router = express.Router();

router.use(protect);

router.get('/', listProfiles);
router.post('/', createProfile);
router.patch('/:id', updateProfile);
router.delete('/:id', deleteProfile);
router.post('/:id/run-now', runProfileNow);

export default router;
