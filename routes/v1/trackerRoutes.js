import express from 'express';
import { protect } from '../../middlewares/auth.js';
import {
  generateOutreach,
  sendApplicationEmail,
  updateTrackerMatch,
} from '../../controllers/v1/trackerController.js';

const router = express.Router();

router.use(protect);

router.patch('/:matchId', updateTrackerMatch);
router.post('/:matchId/outreach', generateOutreach);
router.post('/:matchId/send-email', sendApplicationEmail);

export default router;
