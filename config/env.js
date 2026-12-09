import dotenv from 'dotenv';

dotenv.config();

const parseBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
};

function parseCloudinaryUrl(url = '') {
  const match = String(url).match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/?#]+)/i);
  if (!match) return { apiKey: '', apiSecret: '', cloudName: '' };
  return { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
}

const parsedCloudinary = parseCloudinaryUrl(process.env.CLOUDINARY_URL);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5000),
  appName: process.env.APP_NAME || 'candex-saas',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  publicApiUrl: process.env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || '',

  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/job_hunter_db',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',

  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev_job_hunter_access_secret_key_change_in_prod',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_job_hunter_refresh_secret_key_change_in_prod',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1d',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  encryptionMasterKey:
    process.env.ENCRYPTION_MASTER_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',

  geminiApiKey: process.env.GEMINI_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  defaultAiProvider: process.env.DEFAULT_AI_PROVIDER || 'gemini',

  storageDriver: process.env.STORAGE_DRIVER || 'local',
  localUploadDir: process.env.LOCAL_UPLOAD_DIR || './uploads',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || parsedCloudinary.cloudName || '',
    apiKey: process.env.CLOUDINARY_API_KEY || parsedCloudinary.apiKey || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || parsedCloudinary.apiSecret || '',
  },
  s3: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    region: process.env.AWS_REGION || 'ap-south-1',
    bucket: process.env.AWS_S3_BUCKET || '',
    endpoint: process.env.AWS_S3_ENDPOINT || '',
  },

  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramPolling: parseBool(process.env.TELEGRAM_POLLING, process.env.NODE_ENV !== 'production'),
  brevoApiKey: process.env.BREVO_API_KEY || '',
  emailLogoUrl: process.env.EMAIL_LOGO_URL || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Candex <noreply@example.com>',
  },

  runWorkersInProcess: parseBool(process.env.RUN_WORKERS_IN_PROCESS, true),
  enableCronScheduler: parseBool(process.env.ENABLE_CRON_SCHEDULER, true),
};

export default env;
