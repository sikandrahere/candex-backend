import mongoose from 'mongoose';

const userJobMatchSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPosting', required: true },
    searchProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'SearchProfile', default: null },
    masterResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterResume', default: null },
    stage1Score: { type: Number, default: 0, min: 0, max: 100 },
    matchScore: { type: Number, default: 0, min: 0, max: 100 },
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    fitSummary: { type: String, default: '' },
    trackerStatus: {
      type: String,
      enum: ['new', 'saved', 'tailored', 'applied', 'interview', 'offer', 'rejected'],
      default: 'new',
      index: true,
    },
    tailoredResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TailoredResume', default: null },
    appliedAt: { type: Date, default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

userJobMatchSchema.index({ userId: 1, jobId: 1 }, { unique: true });
userJobMatchSchema.index({ userId: 1, matchScore: -1, createdAt: -1 });

const UserJobMatch = mongoose.model('UserJobMatch', userJobMatchSchema);
export default UserJobMatch;
