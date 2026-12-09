import MasterResume from '../../models/MasterResume.js';
import TailoredResume from '../../models/TailoredResume.js';
import JobPosting from '../../models/JobPosting.js';
import AppError from '../../utils/AppError.js';
import { downloadBuffer, uploadBuffer, deleteStoredFile } from '../../config/storage.js';
import { extractTextFromBuffer, parseResumeToProfile } from '../../services/resume/resumeParser.js';
import { renderResumePdfBuffer } from '../../services/resume/pdfGenerator.js';
import { renderResumeDocxBuffer } from '../../services/resume/docxGenerator.js';
import { computeAtsScore } from '../../services/resume/atsScorer.js';
import { generateInterviewPrep } from '../../services/ai/interviewPrep.js';
import { enqueueResumeTailor } from '../../workers/queueManager.js';

export async function listMasterResumes(req, res, next) {
  try {
    const resumes = await MasterResume.find({ userId: req.user._id }).sort({
      isDefault: -1,
      createdAt: -1,
    });
    return res.json({ success: true, resumes });
  } catch (err) {
    return next(err);
  }
}

export async function uploadMasterResume(req, res, next) {
  try {
    if (!req.file && !req.body?.rawText) {
      return next(new AppError('Upload a PDF/DOCX file or provide resume text.', 400));
    }

    let rawText = String(req.body?.rawText || '').trim();
    let uploaded = { driver: 'local', key: '', url: '' };
    let originalFileName = 'pasted-resume.txt';

    if (req.file) {
      originalFileName = req.file.originalname;
      rawText = await extractTextFromBuffer(
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname
      );
      const storageKey = `master-resumes/${req.user._id}/${Date.now()}-${req.file.originalname.replace(/\s+/g, '_')}`;
      uploaded = await uploadBuffer({
        buffer: req.file.buffer,
        key: storageKey,
        contentType: req.file.mimetype,
      });
    }

    const parsedProfile = await parseResumeToProfile(rawText, req.user);
    const existingCount = await MasterResume.countDocuments({ userId: req.user._id });
    const isDefault = req.body?.isDefault === 'true' || existingCount === 0;

    if (isDefault) {
      await MasterResume.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
    }

    const masterResume = await MasterResume.create({
      userId: req.user._id,
      label: String(req.body?.label || originalFileName).trim(),
      isDefault,
      originalFileName,
      storageDriver: uploaded.driver,
      originalFileKey: uploaded.key,
      originalFileUrl: uploaded.url,
      rawText,
      parsedProfile,
    });

    return res.status(201).json({ success: true, resume: masterResume });
  } catch (err) {
    return next(err);
  }
}

export async function updateMasterResume(req, res, next) {
  try {
    const resume = await MasterResume.findOne({ _id: req.params.id, userId: req.user._id });
    if (!resume) return next(new AppError('Master resume not found.', 404));

    if (req.body.isDefault) {
      await MasterResume.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
      resume.isDefault = true;
    }
    if (req.body.label) resume.label = String(req.body.label).trim();
    if (req.body.parsedProfile) resume.parsedProfile = req.body.parsedProfile;

    await resume.save();
    return res.json({ success: true, resume });
  } catch (err) {
    return next(err);
  }
}

export async function deleteMasterResume(req, res, next) {
  try {
    const resume = await MasterResume.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!resume) return next(new AppError('Master resume not found.', 404));
    await deleteStoredFile(resume.originalFileKey, resume.storageDriver);
    return res.json({ success: true, message: 'Master resume deleted.' });
  } catch (err) {
    return next(err);
  }
}

export async function listTailoredResumes(req, res, next) {
  try {
    const tailored = await TailoredResume.find({ userId: req.user._id })
      .populate('jobId', 'title company location applyUrl')
      .sort({ createdAt: -1 });
    return res.json({ success: true, tailored });
  } catch (err) {
    return next(err);
  }
}

export async function getTailoredResumeById(req, res, next) {
  try {
    const doc = await TailoredResume.findOne({
      _id: req.params.id,
      userId: req.user._id,
    })
      .populate('jobId')
      .populate('masterResumeId', 'label parsedProfile');

    if (!doc) return next(new AppError('Tailored resume not found.', 404));
    if (!doc.atsAnalysis?.score && doc.jobId) {
      doc.atsAnalysis = computeAtsScore(doc.tailoredProfile, doc.jobId);
      await doc.save();
    }
    return res.json({ success: true, tailoredResume: doc });
  } catch (err) {
    return next(err);
  }
}

export async function tailorResume(req, res, next) {
  try {
    const { jobId, masterResumeId, templateId = 'ats_classic' } = req.body;
    if (!jobId) return next(new AppError('jobId is required.', 400));

    const job = await JobPosting.findById(jobId);
    if (!job) return next(new AppError('Job posting not found.', 404));

    const masterResume = masterResumeId
      ? await MasterResume.findOne({ _id: masterResumeId, userId: req.user._id })
      : await MasterResume.findOne({ userId: req.user._id }).sort({ isDefault: -1, createdAt: -1 });

    if (!masterResume) {
      return next(new AppError('Please upload or create a Master Resume first.', 400));
    }

    const result = await enqueueResumeTailor({
      user: req.user,
      job,
      masterResume,
      templateId,
    });

    return res.status(201).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

export async function updateTailoredResume(req, res, next) {
  try {
    const doc = await TailoredResume.findOne({ _id: req.params.id, userId: req.user._id }).populate(
      'jobId'
    );
    if (!doc) return next(new AppError('Tailored resume not found.', 404));

    if (req.body.tailoredProfile) doc.tailoredProfile = req.body.tailoredProfile;
    if (req.body.editorBlocks) doc.editorBlocks = req.body.editorBlocks;
    if (req.body.templateId) doc.templateId = req.body.templateId;
    if (req.body.coverLetter !== undefined) doc.coverLetter = req.body.coverLetter;
    if (req.body.recruiterOutreachMsg !== undefined) {
      doc.recruiterOutreachMsg = req.body.recruiterOutreachMsg;
    }

    if (doc.jobId) {
      doc.atsAnalysis = computeAtsScore(doc.tailoredProfile, doc.jobId);
    }

    if (req.body.regeneratePdf) {
      const pdfBuffer = await renderResumePdfBuffer(doc.tailoredProfile, doc.templateId);
      const fileKey = `resumes/${req.user._id}/${doc.jobId?._id || doc.jobId}-${Date.now()}.pdf`;
      const uploaded = await uploadBuffer({
        buffer: pdfBuffer,
        key: fileKey,
        contentType: 'application/pdf',
      });
      doc.storageDriver = uploaded.driver;
      doc.pdfStorageKey = uploaded.key;
      doc.pdfUrl = uploaded.url;
    }

    await doc.save();
    return res.json({ success: true, tailoredResume: doc });
  } catch (err) {
    return next(err);
  }
}

export async function generateTailoredInterviewPrep(req, res, next) {
  try {
    const doc = await TailoredResume.findOne({ _id: req.params.id, userId: req.user._id })
      .populate('jobId')
      .populate('masterResumeId');

    if (!doc || !doc.jobId) {
      return next(new AppError('Tailored resume or target job not found.', 404));
    }

    const prep = await generateInterviewPrep({
      user: req.user,
      job: doc.jobId,
      masterResume: doc.masterResumeId,
    });

    doc.interviewPrep = prep;
    await doc.save();

    return res.json({ success: true, interviewPrep: prep });
  } catch (err) {
    return next(err);
  }
}

export async function downloadTailoredPdf(req, res, next) {
  try {
    const doc = await TailoredResume.findOne({ _id: req.params.id, userId: req.user._id });
    if (!doc) return next(new AppError('Tailored resume not found.', 404));

    let pdfBuffer;
    if (doc.pdfStorageKey) {
      pdfBuffer = await downloadBuffer(doc.pdfStorageKey, doc.storageDriver).catch(() => null);
    }
    if (!pdfBuffer) {
      pdfBuffer = await renderResumePdfBuffer(doc.tailoredProfile, doc.templateId);
    }

    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="tailored-resume-${doc._id}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

export async function downloadTailoredDocx(req, res, next) {
  try {
    const doc = await TailoredResume.findOne({ _id: req.params.id, userId: req.user._id });
    if (!doc) return next(new AppError('Tailored resume not found.', 404));

    const docxBuffer = await renderResumeDocxBuffer(doc.tailoredProfile);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="tailored-resume-${doc._id}.docx"`);
    return res.send(docxBuffer);
  } catch (err) {
    return next(err);
  }
}
