import mongoose from 'mongoose';

const jobPlatformSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, trim: true, lowercase: true },
    providerType: {
      type: String,
      required: true,
      enum: [
        'greenhouse',
        'lever',
        'ashby',
        'remotive',
        'arbeitnow',
        'adzuna',
        'rss',
        'apify',
        'serpapi',
        'jsearch',
        'remoteok',
        'hackernews',
        'custom_http',
      ],
    },
    description: { type: String, default: '' },
    baseUrl: { type: String, default: '' },
    authType: {
      type: String,
      enum: ['none', 'api_key', 'bearer'],
      default: 'none',
    },
    encryptedApiKey: { type: String, default: '' },
    config: {
      boardToken: { type: String, default: '' },
      actorId: { type: String, default: '' },
      appId: { type: String, default: '' },
      country: { type: String, default: 'in' },
      method: { type: String, enum: ['GET', 'POST'], default: 'GET' },
      headers: { type: mongoose.Schema.Types.Mixed, default: {} },
      queryParamMap: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    responseMapping: {
      itemsPath: { type: String, default: '' },
      id: { type: String, default: 'id' },
      title: { type: String, default: 'title' },
      company: { type: String, default: 'company' },
      location: { type: String, default: 'location' },
      url: { type: String, default: 'url' },
      description: { type: String, default: 'description' },
      postedAt: { type: String, default: 'postedAt' },
      salary: { type: String, default: 'salary' },
    },
    isEnabled: { type: Boolean, default: true },
    rateLimitPerHour: { type: Number, default: 30, min: 1 },
    lastRunAt: { type: Date, default: null },
    lastStatus: { type: String, enum: ['idle', 'ok', 'error'], default: 'idle' },
    lastError: { type: String, default: '' },
  },
  { timestamps: true }
);

jobPlatformSchema.index({ ownerId: 1, slug: 1 }, { unique: true });

const JobPlatform = mongoose.model('JobPlatform', jobPlatformSchema);
export default JobPlatform;
