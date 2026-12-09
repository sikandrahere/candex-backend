import mongoose from 'mongoose';

const experienceItemSchema = new mongoose.Schema(
  {
    company: { type: String, default: '' },
    title: { type: String, default: '' },
    location: { type: String, default: '' },
    startDate: { type: String, default: '' },
    endDate: { type: String, default: '' },
    bullets: { type: [String], default: [] },
  },
  { _id: false }
);

const projectItemSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    techStack: { type: [String], default: [] },
    url: { type: String, default: '' },
    bullets: { type: [String], default: [] },
  },
  { _id: false }
);

const educationItemSchema = new mongoose.Schema(
  {
    institution: { type: String, default: '' },
    degree: { type: String, default: '' },
    year: { type: String, default: '' },
    score: { type: String, default: '' },
  },
  { _id: false }
);

const parsedProfileSchema = new mongoose.Schema(
  {
    fullName: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    location: { type: String, default: '' },
    links: { type: [String], default: [] },
    headline: { type: String, default: '' },
    summary: { type: String, default: '' },
    totalYearsExperience: { type: Number, default: 0 },
    skills: { type: [String], default: [] },
    experience: { type: [experienceItemSchema], default: [] },
    projects: { type: [projectItemSchema], default: [] },
    education: { type: [educationItemSchema], default: [] },
    certifications: { type: [String], default: [] },
  },
  { _id: false }
);

const masterResumeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    isDefault: { type: Boolean, default: false },
    originalFileName: { type: String, default: '' },
    storageDriver: { type: String, default: 'local' },
    originalFileKey: { type: String, default: '' },
    originalFileUrl: { type: String, default: '' },
    rawText: { type: String, default: '' },
    parsedProfile: { type: parsedProfileSchema, default: () => ({}) },
  },
  { timestamps: true }
);

const MasterResume = mongoose.model('MasterResume', masterResumeSchema);
export default MasterResume;
