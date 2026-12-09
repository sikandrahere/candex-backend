import express from 'express';
import { protect, requireRole } from '../../middlewares/auth.js';
import {
  createGlobalPlatform,
  deleteGlobalJob,
  deleteGlobalPlatform,
  deleteUserByAdmin,
  getAdminOverview,
  retryQueueJobs,
  updateGlobalPlatform,
  updateUserPlan,
} from '../../controllers/v1/adminController.js';

const router = express.Router();

router.use(protect, requireRole('admin'));

router.get('/overview', getAdminOverview);
router.patch('/users/:id/plan', updateUserPlan);
router.delete('/users/:id', deleteUserByAdmin);
router.post('/platforms', createGlobalPlatform);
router.patch('/platforms/:id', updateGlobalPlatform);
router.delete('/platforms/:id', deleteGlobalPlatform);
router.delete('/jobs/:id', deleteGlobalJob);
router.post('/queues/:name/retry', retryQueueJobs);

export default router;
