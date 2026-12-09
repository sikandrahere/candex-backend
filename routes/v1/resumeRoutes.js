import express from 'express';
import { protect } from '../../middlewares/auth.js';
import { resumeUpload } from '../../middlewares/upload.js';
import { aiActionLimiter } from '../../middlewares/rateLimiter.js';
import {
  deleteMasterResume,
  downloadTailoredDocx,
  downloadTailoredPdf,
  generateTailoredInterviewPrep,
  getTailoredResumeById,
  listMasterResumes,
  listTailoredResumes,
  tailorResume,
  updateMasterResume,
  updateTailoredResume,
  uploadMasterResume,
} from '../../controllers/v1/resumeController.js';

const router = express.Router();

router.use(protect);

router.get('/master', listMasterResumes);
router.post('/master', resumeUpload.single('file'), uploadMasterResume);
router.patch('/master/:id', updateMasterResume);
router.delete('/master/:id', deleteMasterResume);

router.get('/tailored', listTailoredResumes);
router.get('/tailored/:id', getTailoredResumeById);
router.post('/tailor', aiActionLimiter, tailorResume);
router.patch('/tailored/:id', updateTailoredResume);
router.post('/tailored/:id/interview-prep', aiActionLimiter, generateTailoredInterviewPrep);
router.get('/tailored/:id/pdf', downloadTailoredPdf);
router.get('/tailored/:id/docx', downloadTailoredDocx);

export default router;
