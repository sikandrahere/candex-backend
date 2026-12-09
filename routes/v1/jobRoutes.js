import express from 'express';
import { protect } from '../../middlewares/auth.js';
import { aiActionLimiter } from '../../middlewares/rateLimiter.js';
import {
  getJobMatchById,
  importManualJob,
  listJobMatches,
} from '../../controllers/v1/jobController.js';

const router = express.Router();

router.use(protect);

router.get('/', listJobMatches);
router.get('/:matchId', getJobMatchById);
router.post('/import-manual', aiActionLimiter, importManualJob);

export default router;
