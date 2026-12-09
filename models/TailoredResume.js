import mongoose from 'mongoose';

const diffHighlightSchema = new mongoose.Schema(
  {
    section: { type: String, default: '' },
    original: { type: String, default: '' },
    tailored: { type: String, default: '' },
    reason: { type: String, default: '' },
  },
  { _id: false }
);

const tailoredResumeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPosting', required: true },
    masterResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterResume', required: true },
    templateId: {
      type: String,
      enum: ['ats_classic', 'modern_minimal', 'executive'],
      default: 'ats_classic',
    },
    tailoredProfile: { type: mongoose.Schema.Types.Mixed, required: true },
    editorBlocks: { type: [mongoose.Schema.Types.Mixed], default: [] },
    diffHighlights: { type: [diffHighlightSchema], default: [] },
    guardrailCheck: {
      passed: { type: Boolean, default: true },
      warnings: { type: [String], default: [] },
    },
    atsAnalysis: {
      score: { type: Number, default: 0 },
      coveredKeywords: { type: [String], default: [] },
      missingKeywords: { type: [String], default: [] },
      tips: { type: [String], default: [] },
    },
    interviewPrep: { type: mongoose.Schema.Types.Mixed, default: null },
    coverLetter: { type: String, default: '' },
    recruiterOutreachMsg: { type: String, default: '' },
    storageDriver: { type: String, default: 'local' },
    pdfStorageKey: { type: String, default: '' },
    pdfUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

tailoredResumeSchema.index({ userId: 1, jobId: 1 });

const TailoredResume = mongoose.model('TailoredResume', tailoredResumeSchema);
export default TailoredResume;
