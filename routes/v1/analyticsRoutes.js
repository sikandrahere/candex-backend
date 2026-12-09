import express from 'express';
import { protect } from '../../middlewares/auth.js';
import { getAnalyticsOverview } from '../../controllers/v1/analyticsController.js';

const router = express.Router();

router.use(protect);

router.get('/overview', getAnalyticsOverview);

export default router;
