import mongoose from 'mongoose';

const searchProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    isActive: { type: Boolean, default: true },
    roles: { type: [String], default: [] },
    experience: {
      minYears: { type: Number, default: 0, min: 0 },
      maxYears: { type: Number, default: 15, min: 0 },
      levels: {
        type: [String],
        enum: ['intern', 'junior', 'mid', 'senior', 'lead'],
        default: ['mid', 'senior'],
      },
    },
    locations: { type: [String], default: ['Remote'] },
    workModes: {
      type: [String],
      enum: ['remote', 'hybrid', 'onsite'],
      default: ['remote', 'hybrid', 'onsite'],
    },
    skillsInclude: { type: [String], default: [] },
    skillsExclude: { type: [String], default: [] },
    salaryMin: {
      amount: { type: Number, default: 0 },
      currency: { type: String, default: 'INR' },
    },
    platformIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'JobPlatform' }],
    masterResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterResume', default: null },
    scheduleCron: { type: String, default: '0 */6 * * *' },
    autoTailorMinScore: { type: Number, default: 82, min: 0, max: 100 },
    lastTriggeredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const SearchProfile = mongoose.model('SearchProfile', searchProfileSchema);
export default SearchProfile;
