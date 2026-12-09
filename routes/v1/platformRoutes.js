import express from 'express';
import { protect } from '../../middlewares/auth.js';
import {
  createPlatform,
  deletePlatform,
  listPlatforms,
  testPlatformConnection,
  updatePlatform,
} from '../../controllers/v1/platformController.js';

const router = express.Router();

router.use(protect);

router.get('/', listPlatforms);
router.post('/', createPlatform);
router.patch('/:id', updatePlatform);
router.delete('/:id', deletePlatform);
router.post('/:id/test', testPlatformConnection);

export default router;
