import mongoose from 'mongoose';

const jobPostingSchema = new mongoose.Schema(
  {
    fingerprintHash: { type: String, required: true, unique: true, index: true },
    platformId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPlatform', default: null },
    externalJobId: { type: String, default: '' },
    sourceName: { type: String, default: 'manual' },
    title: { type: String, required: true, trim: true },
    company: { type: String, required: true, trim: true },
    location: { type: String, default: 'Remote', trim: true },
    workMode: {
      type: String,
      enum: ['remote', 'hybrid', 'onsite', 'unknown'],
      default: 'unknown',
    },
    employmentType: { type: String, default: 'full-time' },
    experienceRange: {
      minYears: { type: Number, default: null },
      maxYears: { type: Number, default: null },
    },
    salary: {
      min: { type: Number, default: null },
      max: { type: Number, default: null },
      currency: { type: String, default: '' },
      rawText: { type: String, default: '' },
    },
    applyUrl: { type: String, default: '' },
    postedAt: { type: Date, default: Date.now },
    rawDescription: { type: String, required: true },
    aiExtracted: {
      isProcessed: { type: Boolean, default: false },
      roleCategory: { type: String, default: '' },
      mustHaveSkills: { type: [String], default: [] },
      niceToHaveSkills: { type: [String], default: [] },
      responsibilities: { type: [String], default: [] },
      atsKeywords: { type: [String], default: [] },
      contacts: {
        hrName: { type: String, default: '' },
        emails: { type: [String], default: [] },
        phones: { type: [String], default: [] },
        linkedinUrls: { type: [String], default: [] },
      },
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

jobPostingSchema.index({ title: 'text', company: 'text', location: 'text' });

const JobPosting = mongoose.model('JobPosting', jobPostingSchema);
export default JobPosting;
